// ─────────────────────────────────────────────────────────────────────
// RoadSnapper — harakat bo'laklarini KO'CHA bo'ylab chiziqqa aylantiradi
// ─────────────────────────────────────────────────────────────────────
//
// MUAMMO: "yurgan ko'chalarni ko'rsatmasdan to'g'ri chiziq tortib yuboryapti".
// Sabab: eski kod OSRM `/match`ga 100 nuqtagacha yuborardi, ochiq server esa
// 10 tadan ortig'ini rad etadi → yopishtirish ishlamay, GPS nuqtalar
// to'g'ridan ulanardi (siyrak nuqtada kvartallar ustidan kesib o'tadi).
//
// YECHIM:
//   1. Har harakat bo'lagidan nuqtalar masofa bo'yicha olinadi (piyoda
//      ~40 m, mashina ~120 m) — GPS shovqini yo'l tanlovini buzmasin.
//   2. OSRM `/route` har ikki qo'shni nuqta orasini ko'cha bo'ylab beradi.
//      Bir necha bo'lak BITTA so'rovga jamlanadi (≤100 nuqta) — server
//      qoidasi (1 so'rov/s) buzilmaydi, kun 1–3 so'rovda chiziladi.
//   3. Har oraliq (leg) tekshiriladi: ko'cha yo'li to'g'ri masofadan
//      haddan uzun bo'lsa (noto'g'ri ko'chaga yopishgan) — o'sha oraliq
//      taxminiy (punktir) qoladi, qolgani ko'cha bo'ylab.
//   4. Yon ko'chaga kirib-chiqqan qisqa "tikan"lar kesiladi.
//   5. Internet/server bo'lmasa — taxminiy chiziq (punktir), ilova qotmaydi.
//
// Turgan joylar (uy, maktab) bu yerga KELMAYDI — TrackCleaner ularni
// ajratib bo'lgan; uy ichidagi GPS sochilishi ko'chaga yopishmaydi.

import 'package:farzandim/features/location/data/models/child_location.dart';
import 'package:farzandim/features/location/data/models/route_line.dart';
import 'package:farzandim/features/location/data/services/osrm_client.dart';
import 'package:farzandim/features/location/data/services/route_geometry.dart';
import 'package:farzandim/features/location/data/services/track_cleaner.dart';
import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

class RoadSnapper {
  /// [isCancelled] — ekran yopilganda `true` qaytaradi: qolgan so'rovlar
  /// yuborilmaydi (umumiy 1 so'rov/s navbatni keyingi ekranga bo'shatadi).
  RoadSnapper(this._client, {bool Function()? isCancelled})
    : _isCancelled = isCancelled;

  final OsrmClient _client;
  final bool Function()? _isCancelled;

  /// Shundan tez (m/s, ~14 km/soat) — transport profili.
  static const double kCarSpeedMps = 4;

  /// Nuqtalar orasidagi minimal masofa: piyoda / mashina (metr).
  static const double kFootSpacingM = 40;
  static const double kCarSpacingM = 120;

  /// Bitta so'rovdagi nuqtalar chegarasi (server 100+ ni qabul qiladi).
  static const int kMaxWaypointsPerRequest = 100;

  /// Bitta bo'lak uchun eng ko'p nuqta — uzun safarda so'rovlar soni
  /// cheklansin (oraliq kattalashtiriladi).
  static const int kMaxWaypointsPerSegment = 300;

  /// Bir chizishdagi eng ko'p so'rov (≈1 s dan) — ekran uzoq kutmasin.
  static const int kMaxRequests = 12;

  /// Boshlang'ich nuqtadan shuncha uzoqlashmagan bo'lak yopishtirilmaydi —
  /// bu bino ichidagi sochilish, ko'chada yurish emas.
  static const double kMinExtentM = 100;

  /// Leg ko'cha bo'ylab `to'g'ri × ratio + slack` dan uzun bo'lsa —
  /// noto'g'ri ko'chaga yopishgan (aylanma) deb hisoblanadi.
  static const double kDetourRatio = 1.6;
  static const double kDetourSlackM = 80;

  /// Bitta so'rov uchun urinishlar (yo'nalishsiz / nuqta tashlab qayta).
  static const int _kMaxAttempts = 4;

  int _requests = 0;
  bool _offline = false;

  /// Boshqa so'rov yuborilmaydi: server yo'q, chegara tugadi yoki ekran
  /// yopildi. Qolgan bo'laklar taxminiy (punktir) chiziladi.
  bool get _halted =>
      _offline || _requests >= kMaxRequests || (_isCancelled?.call() ?? false);

  /// Harakat bo'laklarini chiziqlarga aylantiradi (vaqt tartibida).
  Future<List<RouteLine>> snap(List<TrackSegment> movements) async {
    final jobs = <_Job>[];
    for (final seg in movements) {
      final raw = [for (final p in seg.points) LatLng(p.latitude, p.longitude)];
      if (raw.length < 2) continue;
      if (!shouldSnap(seg)) {
        jobs.add(_Job.raw(raw));
        continue;
      }
      final profile = profileFor(seg);
      final wps = waypointsFor(seg.points, profile);
      for (final chunk in _chunks(wps)) {
        jobs.add(_Job.run(profile, chunk));
      }
    }

    for (final pack in _pack(jobs)) {
      if (_halted) break;
      await _execute(pack);
    }
    if (_requests >= kMaxRequests) {
      debugPrint(
        "RoadSnapper: so'rov chegarasi ($kMaxRequests) — qolgani "
        'taxminiy chiziladi',
      );
    }
    return [for (final j in jobs) ...j.lines];
  }

  /// Bo'lakni ko'chaga yopishtirish kerakmi?
  @visibleForTesting
  static bool shouldSnap(TrackSegment seg) {
    if (seg.isStay || seg.points.length < 2) return false;
    final first = _ll(seg.points.first);
    var extent = 0.0;
    for (final p in seg.points) {
      final d = metersBetween(first, _ll(p));
      if (d > extent) extent = d;
    }
    return extent >= kMinExtentM;
  }

  /// Tezlikka qarab profil.
  @visibleForTesting
  static RoutingProfile profileFor(TrackSegment seg) =>
      seg.medianSpeedMps >= kCarSpeedMps
      ? RoutingProfile.car
      : RoutingProfile.foot;

  /// So'rov nuqtalari: masofa bo'yicha siyraklashtirilgan, har biri o'z
  /// aniqligiga mos radius bilan; mashinada — harakat yo'nalishi bilan.
  @visibleForTesting
  static List<OsrmWaypoint> waypointsFor(
    List<ChildLocation> points,
    RoutingProfile profile,
  ) {
    final base = profile == RoutingProfile.car ? kCarSpacingM : kFootSpacingM;
    var sampled = sampleBySpacing(points, base);
    if (sampled.length > kMaxWaypointsPerSegment) {
      final scaled = base * sampled.length / kMaxWaypointsPerSegment;
      sampled = sampleBySpacing(points, scaled);
    }
    return [
      for (var i = 0; i < sampled.length; i++)
        OsrmWaypoint(
          _ll(sampled[i]),
          radiusM: _radiusFor(sampled[i].accuracy, profile),
          bearing: profile == RoutingProfile.car
              ? _bearingAt(sampled, i)
              : null,
        ),
    ];
  }

  /// Masofa bo'yicha siyraklashtirish (boshi va oxiri doim qoladi).
  @visibleForTesting
  static List<ChildLocation> sampleBySpacing(
    List<ChildLocation> points,
    double spacingM,
  ) {
    if (points.length <= 2) return List.of(points);
    final out = <ChildLocation>[points.first];
    for (var i = 1; i < points.length - 1; i++) {
      if (metersBetween(_ll(out.last), _ll(points[i])) >= spacingM) {
        out.add(points[i]);
      }
    }
    final last = points.last;
    // Oxirgi nuqta oldingisiga juda yaqin bo'lsa — uning o'rnini oladi.
    if (out.length > 1 &&
        metersBetween(_ll(out.last), _ll(last)) < spacingM / 2) {
      out[out.length - 1] = last;
    } else {
      out.add(last);
    }
    return out;
  }

  // ── So'rov bajarish ────────────────────────────────────────────────

  /// Bitta so'rovni bajaradi. Muvaffaqiyatsiz bo'lsa — yo'nalishsiz,
  /// yopishmagan nuqtasiz, oxiri har bo'lak alohida qayta uriladi.
  Future<void> _execute(List<_Job> runs) async {
    final profile = runs.first.profile!;
    var useBearings = profile == RoutingProfile.car;
    final flat = <_FlatPoint>[
      for (var r = 0; r < runs.length; r++)
        for (var i = 0; i < runs[r].waypoints.length; i++) (run: r, idx: i),
    ];

    for (var attempt = 0; attempt < _kMaxAttempts; attempt++) {
      if (_halted) return;
      final outcome = await _request(profile, runs, flat, useBearings);
      if (outcome is OsrmRouted) {
        if (outcome.legs.length == flat.length - 1) {
          await _accept(runs, flat, outcome.legs, useBearings: useBearings);
          return;
        }
        break; // kutilmagan javob — alohida urinib ko'ramiz
      }
      if (outcome is OsrmUnavailable) {
        _offline = true; // qolgan so'rovlar ham bo'lmaydi — kutdirmaymiz
        return;
      }
      if (useBearings) {
        useBearings = false; // yo'nalish cheklovi xalaqit berdi
        continue;
      }
      final idx = outcome is OsrmNoSegment ? outcome.index : null;
      if (idx == null || idx < 0 || idx >= flat.length || flat.length <= 2) {
        break;
      }
      flat.removeAt(idx); // yo'lga yopishmaydigan nuqta tashlanadi
    }

    if (runs.length > 1) {
      for (final run in runs) {
        if (_halted) return;
        await _execute([run]);
      }
    }
    // Bitta bo'lak ham bo'lmadi — taxminiy chiziq qoladi (`_Job.lines`).
  }

  Future<OsrmOutcome> _request(
    RoutingProfile profile,
    List<_Job> runs,
    List<_FlatPoint> flat,
    bool useBearings,
  ) {
    _requests++;
    return _client.route(profile, [
      for (final f in flat)
        _withoutBearing(runs[f.run].waypoints[f.idx], keep: useBearings),
    ]);
  }

  /// Javobni qabul qiladi. Aylanma oraliqlar bo'lsa — ularga sabab
  /// bo'lgan (noto'g'ri ko'chaga yopishgan) nuqtalarni tashlab BIR marta
  /// qayta so'raydi va yaxshirog'ini oladi.
  Future<void> _accept(
    List<_Job> runs,
    List<_FlatPoint> flat,
    List<OsrmLeg> legs, {
    required bool useBearings,
  }) async {
    var bestFlat = flat;
    var bestLegs = legs;
    final bad = _badMeters(runs, flat, legs);
    final suspects = bad > 0 ? _suspects(runs, flat, legs) : const <int>{};
    if (suspects.isNotEmpty && !_halted) {
      final flat2 = [
        for (var i = 0; i < flat.length; i++)
          if (!suspects.contains(i)) flat[i],
      ];
      final profile = runs.first.profile!;
      final retry = await _request(profile, runs, flat2, useBearings);
      if (retry is OsrmRouted &&
          retry.legs.length == flat2.length - 1 &&
          _badMeters(runs, flat2, retry.legs) < bad) {
        bestFlat = flat2;
        bestLegs = retry.legs;
      }
    }
    _distribute(runs, bestFlat, bestLegs);
  }

  /// Leg aylanma (noto'g'ri ko'chaga yopishgan) emasmi?
  bool _isGoodLeg(List<_Job> runs, _FlatPoint a, _FlatPoint b, OsrmLeg leg) {
    final straight = metersBetween(
      runs[a.run].waypoints[a.idx].point,
      runs[b.run].waypoints[b.idx].point,
    );
    return leg.geometry.length >= 2 &&
        leg.distanceM <= straight * kDetourRatio + kDetourSlackM;
  }

  /// Aylanma deb topilgan oraliqlarning to'g'ri masofasi yig'indisi.
  double _badMeters(
    List<_Job> runs,
    List<_FlatPoint> flat,
    List<OsrmLeg> legs,
  ) {
    var sum = 0.0;
    for (var j = 0; j < legs.length; j++) {
      final a = flat[j];
      final b = flat[j + 1];
      if (a.run != b.run || _isGoodLeg(runs, a, b, legs[j])) continue;
      sum += metersBetween(
        runs[a.run].waypoints[a.idx].point,
        runs[b.run].waypoints[b.idx].point,
      );
    }
    return sum;
  }

  /// Aylanmaga sabab bo'lgan nuqtalar: odatda oraliq OXIRIDAGI nuqta
  /// (u boshqa ko'chaga tushgan). Bo'lak boshi/oxiri hech qachon
  /// tashlanmaydi — chiziq qisqarmasin.
  Set<int> _suspects(
    List<_Job> runs,
    List<_FlatPoint> flat,
    List<OsrmLeg> legs,
  ) {
    bool isEnd(int i) =>
        i == 0 ||
        i == flat.length - 1 ||
        flat[i - 1].run != flat[i].run ||
        flat[i + 1].run != flat[i].run;
    final out = <int>{};
    for (var j = 0; j < legs.length; j++) {
      final a = flat[j];
      final b = flat[j + 1];
      if (a.run != b.run || _isGoodLeg(runs, a, b, legs[j])) continue;
      if (!isEnd(j + 1)) {
        out.add(j + 1);
      } else if (!isEnd(j)) {
        out.add(j);
      }
    }
    return out;
  }

  /// Leg'larni bo'laklarga taqsimlaydi va har birini tekshiradi.
  void _distribute(List<_Job> runs, List<_FlatPoint> flat, List<OsrmLeg> legs) {
    final perRun = <int, List<RouteLine>>{};
    var current = <LatLng>[];
    int? currentRun;

    void flush() {
      final run = currentRun;
      if (run != null && current.length >= 2) {
        final line = removeSpurs(current);
        if (line.length >= 2) {
          perRun
              .putIfAbsent(run, () => [])
              .add(RouteLine(line, isSnapped: true));
        }
      }
      current = <LatLng>[];
    }

    for (var j = 0; j < legs.length; j++) {
      final a = flat[j];
      final b = flat[j + 1];
      if (a.run != b.run) {
        // Ikki bo'lak orasidagi "ko'prik" — chizilmaydi (uzilish/turgan joy).
        flush();
        currentRun = null;
        continue;
      }
      currentRun = a.run;
      perRun.putIfAbsent(a.run, () => []);
      final leg = legs[j];
      if (_isGoodLeg(runs, a, b, leg)) {
        current.addAll(leg.geometry);
        continue;
      }
      // Aylanma (noto'g'ri ko'cha) — shu oraliq taxminiy.
      flush();
      final from = leg.geometry.isNotEmpty
          ? leg.geometry.first
          : runs[a.run].waypoints[a.idx].point;
      final to = leg.geometry.isNotEmpty
          ? leg.geometry.last
          : runs[b.run].waypoints[b.idx].point;
      perRun[a.run]!.add(RouteLine([from, to], isSnapped: false));
    }
    flush();

    for (final entry in perRun.entries) {
      runs[entry.key].result = entry.value;
    }
  }

  // ── Yordamchilar ───────────────────────────────────────────────────

  /// Uzun bo'lakni ≤100 nuqtali qismlarga bo'ladi (1 nuqta ustma-ust).
  static Iterable<List<OsrmWaypoint>> _chunks(List<OsrmWaypoint> wps) sync* {
    const step = kMaxWaypointsPerRequest - 1;
    for (var start = 0; start < wps.length - 1; start += step) {
      final end = start + kMaxWaypointsPerRequest;
      yield wps.sublist(start, end < wps.length ? end : wps.length);
    }
  }

  /// Ketma-ket, bir xil profilli bo'laklarni ≤100 nuqtali so'rovlarga
  /// jamlaydi.
  static List<List<_Job>> _pack(List<_Job> jobs) {
    final packs = <List<_Job>>[];
    var current = <_Job>[];
    var count = 0;
    for (final job in jobs) {
      if (job.profile == null) continue; // xom bo'lak — so'rovsiz
      final fits =
          current.isNotEmpty &&
          current.first.profile == job.profile &&
          count + job.waypoints.length <= kMaxWaypointsPerRequest;
      if (current.isNotEmpty && !fits) {
        packs.add(current);
        current = <_Job>[];
        count = 0;
      }
      current.add(job);
      count += job.waypoints.length;
    }
    if (current.isNotEmpty) packs.add(current);
    return packs;
  }

  static OsrmWaypoint _withoutBearing(OsrmWaypoint w, {required bool keep}) =>
      keep || w.bearing == null ? w : OsrmWaypoint(w.point, radiusM: w.radiusM);

  /// Qidiruv radiusi. Piyoda: aniqlik × 2, 20–50 m (juda kichik radiusda
  /// server butun so'rovni "NoSegment" bilan rad etardi). Mashina: doim
  /// 50 m — yo'nalish cheklovi to'g'ri qatnov qismini topishi uchun joy
  /// kerak (ikki tomonlama keng ko'chalar).
  static double _radiusFor(double accuracy, RoutingProfile profile) {
    if (profile == RoutingProfile.car) return 50;
    if (accuracy <= 0) return 35;
    return (accuracy * 2).clamp(20, 50).toDouble();
  }

  /// Qo'shni nuqtalar bo'yicha harakat yo'nalishi (juda yaqin bo'lsa null).
  static int? _bearingAt(List<ChildLocation> pts, int i) {
    final a = _ll(pts[i == 0 ? 0 : i - 1]);
    final b = _ll(pts[i == pts.length - 1 ? i : i + 1]);
    if (metersBetween(a, b) < 15) return null;
    return bearingDegrees(a, b).round() % 360;
  }

  static LatLng _ll(ChildLocation p) => LatLng(p.latitude, p.longitude);
}

/// So'rovdagi nuqta manzili: qaysi ish ([_Job]) va undagi tartib raqami.
typedef _FlatPoint = ({int run, int idx});

/// Bitta ish: yo xom bo'lak (so'rovsiz), yo yopishtiriladigan qism.
class _Job {
  _Job.raw(this.raw) : profile = null, waypoints = const [];
  _Job.run(this.profile, this.waypoints) : raw = null;

  final List<LatLng>? raw;
  final RoutingProfile? profile;
  final List<OsrmWaypoint> waypoints;

  /// So'rov natijasi; `null` — yopishtirib bo'lmadi.
  List<RouteLine>? result;

  /// Chiziladigan natija — yopishtirilmagan bo'lsa taxminiy chiziq.
  List<RouteLine> get lines =>
      result ??
      [
        RouteLine(
          raw ?? [for (final w in waypoints) w.point],
          isSnapped: false,
        ),
      ];
}
