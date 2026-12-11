// route_geometry — yo'l chizig'i yordamchilarini pinlaydi.

import 'package:farzandim/features/location/data/services/route_geometry.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

// Toshkent markazi — bazadan metrda siljish.
const _lat0 = 41.311081;
const _lng0 = 69.240562;
LatLng _m(double eastM, double northM) => LatLng(
  _lat0 + northM / 111320,
  _lng0 + eastM / (111320 * 0.7510), // cos(41.31°) ≈ 0.7510
);

void main() {
  group('decodePolyline6', () {
    test('OSRM hujjatidagi namuna to`g`ri o`qiladi', () {
      final pts = decodePolyline6('_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI');
      expect(pts, hasLength(3));
      expect(pts[0].latitude, closeTo(38.5, 1e-6));
      expect(pts[0].longitude, closeTo(-120.2, 1e-6));
      expect(pts[1].latitude, closeTo(40.7, 1e-6));
      expect(pts[1].longitude, closeTo(-120.95, 1e-6));
      expect(pts[2].latitude, closeTo(43.252, 1e-6));
      expect(pts[2].longitude, closeTo(-126.453, 1e-6));
    });

    test('Toshkent koordinatalari (musbat uzunlik) o`qiladi', () {
      final pts = decodePolyline6('qulxmAcnbacCmx@kZ');
      expect(pts, hasLength(2));
      expect(pts[0].latitude, closeTo(41.311081, 1e-6));
      expect(pts[0].longitude, closeTo(69.240562, 1e-6));
      expect(pts[1].latitude, closeTo(41.312, 1e-6));
      expect(pts[1].longitude, closeTo(69.241, 1e-6));
    });

    test('bo`sh yoki buzuq satr — exception emas', () {
      expect(decodePolyline6(''), isEmpty);
      expect(decodePolyline6('_izlhA'), isEmpty); // faqat kenglik
      expect(() => decodePolyline6(' !!'), returnsNormally);
    });
  });

  group('removeSpurs', () {
    test('yon ko`chaga 30 m kirib-chiqish (tikan) kesiladi', () {
      final a = _m(0, 0);
      final b = _m(50, 0); // chorraha
      final tip = _m(50, 30); // yon ko'chadagi GPS nuqta
      final c = _m(100, 0);
      final out = removeSpurs([a, b, tip, b, c]);
      expect(out, [a, b, c]);
    });

    test('ko`p nuqtali tikan ham to`liq kesiladi', () {
      final a = _m(0, 0);
      final b = _m(50, 0);
      final s1 = _m(50, 15);
      final s2 = _m(50, 30);
      final c = _m(100, 0);
      final out = removeSpurs([a, b, s1, s2, s1, b, c]);
      expect(out, [a, b, c]);
    });

    test('uzun borib-qaytish (200 m) — haqiqiy harakat, saqlanadi', () {
      final a = _m(0, 0);
      final b = _m(50, 0);
      final far = _m(50, 200);
      final c = _m(100, 0);
      final line = [a, b, far, b, c];
      expect(removeSpurs(line), line);
    });

    test('takror nuqta tikanni yashira olmaydi (leg tutashuvi)', () {
      final a = _m(0, 0);
      final b = _m(50, 0);
      final tip = _m(50, 20);
      final c = _m(100, 0);
      final out = removeSpurs([a, b, tip, tip, b, c]);
      expect(out, [a, b, c]);
    });

    test('tekis chiziq o`zgarmaydi', () {
      final line = [_m(0, 0), _m(40, 0), _m(80, 10), _m(120, 40)];
      expect(removeSpurs(line), line);
    });
  });

  test('dedupeConsecutive ketma-ket takrorni olib tashlaydi', () {
    final a = _m(0, 0);
    final b = _m(30, 0);
    expect(dedupeConsecutive([a, a, b, b, b]), [a, b]);
  });

  test('bearingDegrees: shimol 0°, sharq 90°, janub 180°', () {
    final o = _m(0, 0);
    expect(bearingDegrees(o, _m(0, 100)), closeTo(0, 0.5));
    expect(bearingDegrees(o, _m(100, 0)), closeTo(90, 0.5));
    expect(bearingDegrees(o, _m(0, -100)), closeTo(180, 0.5));
  });

  test('metersBetween va lineMeters metrda to`g`ri', () {
    expect(metersBetween(_m(0, 0), _m(0, 100)), closeTo(100, 0.5));
    expect(lineMeters([_m(0, 0), _m(0, 100), _m(100, 100)]), closeTo(200, 1));
  });
}
