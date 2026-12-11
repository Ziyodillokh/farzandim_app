// ─────────────────────────────────────────────────────────────────────
// route_geometry — yo'l chizig'i uchun sof (tarmoqsiz) geometriya yordamchilari
// ─────────────────────────────────────────────────────────────────────
//
// Hammasi sof funksiya: test qilish oson, Flutter'ga bog'liq emas.

import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

const double _earthRadiusM = 6371000;

/// Ikki nuqta orasidagi masofa (metr) — haversine.
double metersBetween(LatLng a, LatLng b) {
  final dLat = _rad(b.latitude - a.latitude);
  final dLng = _rad(b.longitude - a.longitude);
  final h =
      math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(_rad(a.latitude)) *
          math.cos(_rad(b.latitude)) *
          math.sin(dLng / 2) *
          math.sin(dLng / 2);
  return 2 * _earthRadiusM * math.asin(math.min(1, math.sqrt(h)));
}

/// Chiziq uzunligi (metr).
double lineMeters(List<LatLng> line) {
  var sum = 0.0;
  for (var i = 1; i < line.length; i++) {
    sum += metersBetween(line[i - 1], line[i]);
  }
  return sum;
}

/// a → b yo'nalishi: 0–360°, shimoldan soat mili bo'yicha.
double bearingDegrees(LatLng a, LatLng b) {
  final lat1 = _rad(a.latitude);
  final lat2 = _rad(b.latitude);
  final dLng = _rad(b.longitude - a.longitude);
  final y = math.sin(dLng) * math.cos(lat2);
  final x =
      math.cos(lat1) * math.sin(lat2) -
      math.sin(lat1) * math.cos(lat2) * math.cos(dLng);
  final deg = math.atan2(y, x) * 180 / math.pi;
  return (deg + 360) % 360;
}

/// OSRM `geometries=polyline6` satrini nuqtalarga aylantiradi.
///
/// Format — Google "encoded polyline", faqat aniqlik 1e6 (1e5 emas).
/// Buzuq satr kelsa (server xatosi) — o'qilgan qismigacha qaytaradi,
/// hech qachon exception tashlamaydi.
List<LatLng> decodePolyline6(String encoded) {
  const precision = 1e6;
  final out = <LatLng>[];
  var index = 0;
  var lat = 0;
  var lng = 0;
  while (index < encoded.length) {
    final dLat = _nextValue(encoded, index);
    if (dLat == null) break;
    index = dLat.next;
    final dLng = _nextValue(encoded, index);
    if (dLng == null) break;
    index = dLng.next;
    lat += dLat.value;
    lng += dLng.value;
    final point = (lat: lat / precision, lng: lng / precision);
    if (point.lat.abs() > 90 || point.lng.abs() > 180) break;
    out.add(LatLng(point.lat, point.lng));
  }
  return out;
}

/// Ketma-ket deyarli bir xil nuqtalarni (< [minGapM]) olib tashlaydi.
///
/// OSRM bo'laklari tutashgan joyda nuqta takrorlanadi; takror qolsa
/// [removeSpurs] "borib-qaytish"ni taniy olmaydi.
List<LatLng> dedupeConsecutive(List<LatLng> line, {double minGapM = 1}) {
  if (line.length < 2) return List.of(line);
  final out = <LatLng>[line.first];
  for (var i = 1; i < line.length; i++) {
    if (metersBetween(out.last, line[i]) >= minGapM) out.add(line[i]);
  }
  return out;
}

/// Qisqa "borib-qaytish" o'simtalarini (spur) olib tashlaydi.
///
/// GPS nuqtasi yon ko'chaga tushib qolsa, marshrut o'sha ko'chaga kirib,
/// xuddi shu yo'l bilan QAYTIB chiqadi — xaritada ko'chadan chiqib turgan
/// "tikan" paydo bo'ladi. Bu yerda chiziq o'zini teskari takrorlagan
/// (… a, b, UCH, b, a …) qism topiladi va [maxSpurM] dan qisqa bo'lsa
/// kesiladi. Uzun borib-qaytish (bola do'konga borib, shu ko'chadan
/// qaytgan) haqiqiy harakat — u saqlanadi.
List<LatLng> removeSpurs(List<LatLng> line, {double maxSpurM = 60}) {
  const sameM = 3.0;
  var pts = dedupeConsecutive(line);
  var changed = true;
  while (changed) {
    changed = false;
    for (var i = 1; i < pts.length - 1; i++) {
      if (metersBetween(pts[i - 1], pts[i + 1]) >= sameM) continue;
      // pts[i] — o'simta uchi. Ko'zgu juftlari qancha davom etadi?
      var k = 1;
      var spurM = metersBetween(pts[i - 1], pts[i]);
      while (i - k - 1 >= 0 &&
          i + k + 1 < pts.length &&
          metersBetween(pts[i - k - 1], pts[i + k + 1]) < sameM) {
        spurM += metersBetween(pts[i - k - 1], pts[i - k]);
        k++;
      }
      if (spurM > maxSpurM) continue;
      // pts[i-k] (o'simta asosi) qoladi, uchi va qaytish yo'li ketadi.
      pts = [...pts.sublist(0, i - k + 1), ...pts.sublist(i + k + 1)];
      changed = true;
      break;
    }
  }
  return pts;
}

({int value, int next})? _nextValue(String s, int start) {
  var result = 0;
  var shift = 0;
  var i = start;
  while (i < s.length) {
    final b = s.codeUnitAt(i) - 63;
    i++;
    if (b < 0) return null;
    result |= (b & 0x1f) << shift;
    shift += 5;
    if (b < 0x20) {
      final value = (result & 1) != 0 ? ~(result >> 1) : result >> 1;
      return (value: value, next: i);
    }
    if (shift > 35) return null; // haddan uzun — buzuq satr
  }
  return null;
}

double _rad(double deg) => deg * math.pi / 180;
