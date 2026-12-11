// RoadSnapper — "yurgan ko'chalar o'rniga to'g'ri chiziq" shikoyatini pinlaydi.
//
// Soxta server har ikki nuqta orasini L shaklli ko'cha bilan qaytaradi;
// natijada burchak nuqtalari bo'lsa — chiziq ko'cha bo'ylab chizilgan.

import 'package:farzandim/features/location/data/models/child_location.dart';
import 'package:farzandim/features/location/data/models/route_line.dart';
import 'package:farzandim/features/location/data/services/osrm_client.dart';
import 'package:farzandim/features/location/data/services/road_snapper.dart';
import 'package:farzandim/features/location/data/services/route_geometry.dart';
import 'package:farzandim/features/location/data/services/track_cleaner.dart';
import 'package:farzandim/features/location/presentation/providers/road_route_provider.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

import 'osrm_fake.dart';

final _t0 = DateTime(2026, 12, 11, 8);

/// Harakat bo'lagi: (sharq, shimol) metrda; har [stepSec] da bitta nuqta.
TrackSegment _move(
  List<(double, double)> pts, {
  int stepSec = 60,
  DateTime? start,
  double accuracy = 10,
}) {
  final s = start ?? _t0;
  return TrackSegment(
    points: [
      for (var i = 0; i < pts.length; i++)
        fix(
          pts[i].$1,
          pts[i].$2,
          s.add(Duration(seconds: stepSec * i)),
          accuracy: accuracy,
        ),
    ],
    isStay: false,
  );
}

/// Diagonal piyoda yurish: har 60 s da ~70 m (1.2 m/s).
TrackSegment _walk({double east0 = 0, DateTime? start}) => _move([
  for (var i = 0; i < 5; i++) (east0 + 50.0 * i, 50.0 * i),
], start: start);

bool _near(LatLng a, LatLng b) => metersBetween(a, b) < 0.5;

bool _hasPoint(RouteLine line, LatLng p) => line.points.any((q) => _near(q, p));

void main() {
  test(
    'siyrak piyoda yurish ko`cha bo`ylab chiziladi (to`g`ri emas)',
    () async {
      final fake = FakeOsrm();
      final seg = _walk();
      final lines = await RoadSnapper(fake.client()).snap([seg]);

      expect(fake.requests, hasLength(1));
      expect(fake.requests.single.toString(), contains('/routed-foot/'));
      expect(coordsOf(fake.requests.single), hasLength(5));
      expect(lines, hasLength(1));
      expect(lines.single.isSnapped, isTrue);
      // Har oraliqda ko'cha burchagi bor — kvartal ustidan kesib o'tmaydi.
      final pts = [for (final p in seg.points) LatLng(p.latitude, p.longitude)];
      for (var i = 0; i < pts.length - 1; i++) {
        expect(
          _hasPoint(lines.single, streetCorner(pts[i], pts[i + 1])),
          isTrue,
        );
      }
    },
  );

  test('aylanmaga sabab nuqta tashlab qayta so`raladi va yaxshisi '
      'olinadi', () async {
    // 1-so'rov: 1-oraliq (1→2) aylanma — 2-nuqta boshqa ko'chaga tushgan.
    // 2-so'rov (2-nuqtasiz): hammasi to'g'ri.
    final fake = FakeOsrm(
      (uri, call) => okRoute(
        coordsOf(uri),
        legDistance: (i) => call == 0 && i == 1 ? 5000 : null,
      ),
    );
    final lines = await RoadSnapper(fake.client()).snap([_walk()]);

    expect(fake.requests, hasLength(2));
    expect(coordsOf(fake.requests[1]), hasLength(4));
    expect(lines.single.isSnapped, isTrue);
  });

  test(
    'noto`g`ri ko`chaga yopishgan oraliq (aylanma) taxminiy qoladi',
    () async {
      final fake = FakeOsrm(
        (uri, _) =>
            okRoute(coordsOf(uri), legDistance: (i) => i == 2 ? 5000 : null),
      );
      final lines = await RoadSnapper(fake.client()).snap([_walk()]);

      expect([for (final l in lines) l.isSnapped], [true, false, true]);
      expect(lines[1].points, hasLength(2)); // faqat shu oraliq to'g'ri
    },
  );

  test('yo`lga yopishmaydigan nuqta tashlanib, qayta so`raladi', () async {
    final fake = FakeOsrm(
      (uri, call) => call == 0
          ? {
              'code': 'NoSegment',
              'message': 'Could not find a matching segment for coordinate 2',
            }
          : null,
    );
    final lines = await RoadSnapper(fake.client()).snap([_walk()]);

    expect(fake.requests, hasLength(2));
    expect(coordsOf(fake.requests[1]), hasLength(4));
    expect(lines.single.isSnapped, isTrue);
  });

  test('internet yo`q — taxminiy chiziq, ortiqcha so`rov yo`q', () async {
    final fake = FakeOsrm((_, _) => Exception('offline'));
    final walk = _walk();
    // Mashina: har 50 s da 600 m (12 m/s) — alohida so'rovga tushadi.
    final drive = _move(
      [for (var i = 0; i < 4; i++) (1000.0 + 600 * i, 0.0)],
      stepSec: 50,
      start: _t0.add(const Duration(hours: 1)),
    );
    final lines = await RoadSnapper(fake.client()).snap([walk, drive]);

    expect(fake.requests, hasLength(1)); // birinchi xatodan keyin to'xtaydi
    expect(lines, hasLength(2));
    expect(lines.every((l) => !l.isSnapped), isTrue);
    // Vaqt tartibi saqlanadi.
    expect(
      lines.first.points.first.longitude,
      lessThan(lines.last.points.first.longitude),
    );
  });

  test('bir nechta bo`lak BITTA so`rovda; oralari ulanmaydi', () async {
    final fake = FakeOsrm();
    final a = _walk();
    final b = _walk(east0: 1000, start: _t0.add(const Duration(minutes: 40)));
    final lines = await RoadSnapper(fake.client()).snap([a, b]);

    expect(fake.requests, hasLength(1));
    expect(coordsOf(fake.requests.single), hasLength(10));
    expect(lines, hasLength(2));
    expect(lines.every((l) => l.isSnapped), isTrue);
    final aEnd = LatLng(a.points.last.latitude, a.points.last.longitude);
    final bStart = LatLng(b.points.first.latitude, b.points.first.longitude);
    expect(_near(lines[0].points.last, aEnd), isTrue);
    expect(_near(lines[1].points.first, bStart), isTrue);
    for (final l in lines) {
      expect(_hasPoint(l, aEnd) && _hasPoint(l, bStart), isFalse);
    }
  });

  test('jamlangan so`rov rad etilsa — har bo`lak alohida uriladi', () async {
    final fake = FakeOsrm((_, call) => call == 0 ? {'code': 'NoRoute'} : null);
    final a = _walk();
    final b = _walk(east0: 1000, start: _t0.add(const Duration(minutes: 40)));
    final lines = await RoadSnapper(fake.client()).snap([a, b]);

    expect(fake.requests, hasLength(3));
    expect(lines, hasLength(2));
    expect(lines.every((l) => l.isSnapped), isTrue);
  });

  test('ekran yopilsa — qolgan so`rovlar yuborilmaydi', () async {
    // 1-so'rov rad etiladi (odatda har bo'lak alohida qayta uriladi),
    // lekin shu payt ekran yopilgan — navbat keyingi ekranga bo'shaydi.
    final fake = FakeOsrm((_, call) => call == 0 ? {'code': 'NoRoute'} : null);
    final a = _walk();
    final b = _walk(east0: 1000, start: _t0.add(const Duration(minutes: 40)));
    final lines = await RoadSnapper(
      fake.client(),
      isCancelled: () => fake.requests.isNotEmpty,
    ).snap([a, b]);

    expect(fake.requests, hasLength(1));
    expect(lines, hasLength(2));
    expect(lines.every((l) => !l.isSnapped), isTrue);
  });

  test('mashina: yo`nalish bilan, xalaqit bersa yo`nalishsiz qayta', () async {
    final fake = FakeOsrm(
      (uri, call) => call == 0
          ? {
              'code': 'NoSegment',
              'message': 'Could not find a matching segment for coordinate 1',
            }
          : null,
    );
    final drive = _move([
      for (var i = 0; i < 4; i++) (600.0 * i, 0.0),
    ], stepSec: 50);
    final lines = await RoadSnapper(fake.client()).snap([drive]);

    expect(fake.requests, hasLength(2));
    expect(fake.requests[0].toString(), contains('/routed-car/'));
    expect(fake.requests[0].toString(), contains('bearings='));
    expect(fake.requests[1].toString(), isNot(contains('bearings=')));
    expect(coordsOf(fake.requests[1]), hasLength(4)); // nuqta tashlanmadi
    expect(lines.single.isSnapped, isTrue);
  });

  test('bino ichidagi sochilish (≤100 m) ko`chaga yopishtirilmaydi', () async {
    final fake = FakeOsrm();
    final blob = _move([(0, 0), (40, 10), (10, 45), (50, 50), (20, 5)]);
    final lines = await RoadSnapper(fake.client()).snap([blob]);

    expect(fake.requests, isEmpty);
    expect(lines.single.isSnapped, isFalse);
  });

  test('turgan joy hech qachon yopishtirilmaydi', () {
    final stay = TrackSegment(points: _walk().points, isStay: true);
    expect(RoadSnapper.shouldSnap(stay), isFalse);
    expect(RoadSnapper.shouldSnap(_walk()), isTrue);
  });

  test('profil tezlikka qarab tanlanadi', () {
    expect(RoadSnapper.profileFor(_walk()), RoutingProfile.foot);
    final drive = _move([
      for (var i = 0; i < 4; i++) (600.0 * i, 0.0),
    ], stepSec: 50);
    expect(RoadSnapper.profileFor(drive), RoutingProfile.car);
  });

  test('sampleBySpacing: boshi/oxiri qoladi, oraliq ≥ spacing', () {
    final pts = <ChildLocation>[
      for (var i = 0; i <= 20; i++)
        fix(10.0 * i, 0, _t0.add(Duration(seconds: 8 * i))),
    ];
    final out = RoadSnapper.sampleBySpacing(pts, 40);
    expect(out.first, same(pts.first));
    expect(out.last, same(pts.last));
    expect(out.length, inInclusiveRange(5, 6)); // 200 m / 40 m
    LatLng ll(ChildLocation p) => LatLng(p.latitude, p.longitude);
    for (var i = 1; i < out.length - 1; i++) {
      expect(metersBetween(ll(out[i - 1]), ll(out[i])), greaterThan(39.9));
    }
    // Oxirgisi oldingisiga yarim oraliqdan yaqin bo'lmaydi.
    expect(
      metersBetween(ll(out[out.length - 2]), ll(out.last)),
      greaterThanOrEqualTo(20),
    );
  });

  test('sampleBySpacing: oxiri juda yaqin bo`lsa, oldingisining o`rnini '
      'oladi', () {
    final pts = <ChildLocation>[
      fix(0, 0, _t0),
      fix(50, 0, _t0.add(const Duration(seconds: 40))),
      fix(60, 0, _t0.add(const Duration(seconds: 50))),
    ];
    final out = RoadSnapper.sampleBySpacing([...pts, fix(65, 0, _t0)], 40);
    expect(out, hasLength(2));
    expect(out.first, same(pts.first));
  });

  test('qidiruv radiusi aniqlikka mos: 20–50 m', () {
    final wps = RoadSnapper.waypointsFor([
      fix(0, 0, _t0, accuracy: 5),
      fix(100, 0, _t0.add(const Duration(minutes: 1)), accuracy: 40),
      fix(200, 0, _t0.add(const Duration(minutes: 2)), accuracy: 0),
    ], RoutingProfile.foot);
    expect([for (final w in wps) w.radiusM], [20, 50, 35]);
    expect(wps.every((w) => w.bearing == null), isTrue);
  });

  test('mashina: radius 50 m va harakat yo`nalishi (sharq = 90°)', () {
    final wps = RoadSnapper.waypointsFor([
      for (var i = 0; i < 4; i++)
        fix(600.0 * i, 0, _t0.add(Duration(seconds: 50 * i)), accuracy: 5),
    ], RoutingProfile.car);
    expect(wps.every((w) => w.radiusM == 50), isTrue);
    expect(wps.every((w) => (w.bearing! - 90).abs() <= 1), isTrue);
  });

  test('approximateRouteLines: faqat harakat, turgan joy chizilmaydi', () {
    final stay = TrackSegment(
      points: [fix(0, 0, _t0), fix(5, 5, _t0.add(const Duration(hours: 1)))],
      isStay: true,
    );
    final lines = approximateRouteLines(CleanedTrack([stay, _walk()]));
    expect(lines, hasLength(1));
    expect(lines.single.isSnapped, isFalse);
    expect(lines.single.points, hasLength(5));
  });
}
