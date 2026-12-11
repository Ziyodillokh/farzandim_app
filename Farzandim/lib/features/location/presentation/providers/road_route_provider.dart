// ─────────────────────────────────────────────────────────────────────
// roadRouteProvider — bola yurgan yo'lni KO'CHALAR bo'ylab chiziqqa aylantiradi
// ─────────────────────────────────────────────────────────────────────
//
// Zanjir:
//   1. locationHistoryProvider — xom GPS nuqtalar (backend).
//   2. TrackCleaner — shovqin, turgan joy (uy/maktab) va uzilishlar
//      ajratiladi; faqat HAQIQIY harakat bo'laklari qoladi.
//   3. RoadSnapper — har bo'lak OSRM `/route` orqali ko'cha bo'ylab
//      chiziladi (tafsilot: road_snapper.dart).
//
// Natija tayyor bo'lguncha ekranlar [approximateRouteLines] ni (punktir)
// ko'rsatadi — kutish paytida ham xaritada uzilishlar ulanmaydi.

import 'package:farzandim/features/location/data/models/route_line.dart';
import 'package:farzandim/features/location/data/services/osrm_client.dart';
import 'package:farzandim/features/location/data/services/road_snapper.dart';
import 'package:farzandim/features/location/data/services/track_cleaner.dart';
import 'package:farzandim/features/location/presentation/providers/location_history_provider.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

/// Yagona OSRM mijozi — navbat (1 so'rov/s) va kesh butun ilova uchun
/// umumiy bo'lsin (har ekran o'z navbatini ochsa qoida buziladi).
final osrmClientProvider = Provider<OsrmClient>((ref) => OsrmClient());

/// Berilgan oraliq uchun ko'cha bo'ylab yo'l bo'laklari (vaqt tartibida).
///
/// Bo'sh ro'yxat = chizadigan harakat yo'q (masalan bola kun bo'yi uyda).
final roadRouteProvider = FutureProvider.autoDispose
    .family<List<RouteLine>, LocationHistoryQuery>((ref, query) async {
      var disposed = false;
      ref.onDispose(() => disposed = true);
      final client = ref.watch(osrmClientProvider);
      final raw = await ref.watch(locationHistoryProvider(query).future);
      final moves = TrackCleaner.process(raw).movements;
      if (moves.isEmpty) return const <RouteLine>[];
      return RoadSnapper(client, isCancelled: () => disposed).snap(moves);
    });

/// Ko'cha bo'ylab yo'l hali tayyor bo'lmaganda (yoki xato) ko'rsatiladigan
/// TAXMINIY chiziqlar — faqat harakat bo'laklari, har biri alohida.
///
/// Avval bu holatda BUTUN kun bitta to'g'ri chiziq bilan ulanardi (uy →
/// maktab → do'kon kvartallar ustidan) — aynan shikoyat qilingan manzara.
List<RouteLine> approximateRouteLines(CleanedTrack track) => [
  for (final seg in track.movements)
    if (seg.points.length >= 2)
      RouteLine([
        for (final p in seg.points) LatLng(p.latitude, p.longitude),
      ], isSnapped: false),
];
