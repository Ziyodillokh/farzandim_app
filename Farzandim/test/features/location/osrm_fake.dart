// Soxta OSRM serveri — RoadSnapper/OsrmClient testlari uchun.
//
// Har ikki qo'shni nuqta orasidagi "ko'cha" — L shaklida (avval shimol/
// janub, keyin sharq/g'arb): to'g'ri chiziq EMAS. Shuning uchun natijada
// burchak nuqtasi bo'lsa — chiziq ko'cha bo'ylab chizilgan.

import 'dart:math' as math;

import 'package:farzandim/features/location/data/models/child_location.dart';
import 'package:farzandim/features/location/data/services/osrm_client.dart';
import 'package:farzandim/features/location/data/services/route_geometry.dart';
import 'package:latlong2/latlong.dart';

const baseLat = 41.311081;
const baseLng = 69.240562;

/// Bazadan [eastM] sharq, [northM] shimol metr siljigan nuqta.
LatLng metersToLatLng(double eastM, double northM) => LatLng(
  baseLat + northM / 111320,
  baseLng + eastM / (111320 * math.cos(baseLat * math.pi / 180)),
);

/// Test uchun GPS nuqta.
ChildLocation fix(
  double eastM,
  double northM,
  DateTime at, {
  double accuracy = 10,
}) {
  final p = metersToLatLng(eastM, northM);
  return ChildLocation(
    latitude: p.latitude,
    longitude: p.longitude,
    accuracy: accuracy,
    updatedAt: at,
  );
}

/// L shaklli ko'chaning burchagi (a dan shimol/janubga, keyin b ga).
LatLng streetCorner(LatLng a, LatLng b) => LatLng(b.latitude, a.longitude);

/// Google encoded polyline, aniqlik 1e6.
String encodePolyline6(List<LatLng> pts) {
  final sb = StringBuffer();
  var prevLat = 0;
  var prevLng = 0;
  for (final p in pts) {
    final lat = (p.latitude * 1e6).round();
    final lng = (p.longitude * 1e6).round();
    _encodeValue(lat - prevLat, sb);
    _encodeValue(lng - prevLng, sb);
    prevLat = lat;
    prevLng = lng;
  }
  return sb.toString();
}

void _encodeValue(int value, StringBuffer sb) {
  var v = value < 0 ? ~(value << 1) : value << 1;
  while (v >= 0x20) {
    sb.writeCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  sb.writeCharCode(v + 63);
}

/// URI yo'lidagi koordinatalar (`lon,lat;lon,lat`).
List<LatLng> coordsOf(Uri uri) => [
  for (final pair in uri.pathSegments.last.split(';'))
    LatLng(double.parse(pair.split(',')[1]), double.parse(pair.split(',')[0])),
];

/// Muvaffaqiyatli `/route` javobi: har leg L shaklli ko'cha.
///
/// [legDistance] — leg masofasini almashtirish (aylanma sinovi uchun).
Map<String, dynamic> okRoute(
  List<LatLng> coords, {
  double? Function(int leg)? legDistance,
}) => {
  'code': 'Ok',
  'routes': [
    {
      'legs': [
        for (var i = 0; i < coords.length - 1; i++)
          _leg(coords[i], coords[i + 1], legDistance?.call(i)),
      ],
    },
  ],
};

Map<String, dynamic> _leg(LatLng a, LatLng b, double? distance) {
  final corner = streetCorner(a, b);
  return {
    'distance': distance ?? metersBetween(a, corner) + metersBetween(corner, b),
    'steps': [
      {
        'geometry': encodePolyline6([a, corner, b]),
      },
      {
        'geometry': encodePolyline6([b, b]), // "arrive" qadami
      },
    ],
  };
}

/// So'rovlarni yozib boruvchi soxta server.
class FakeOsrm {
  FakeOsrm([this.handler]);

  /// `null` qaytarsa — standart [okRoute].
  final Object? Function(Uri uri, int call)? handler;
  final List<Uri> requests = [];

  OsrmClient client() => OsrmClient(fetch: fetch, minInterval: Duration.zero);

  Future<({int status, Object? body})> fetch(Uri uri) async {
    requests.add(uri);
    final custom = handler?.call(uri, requests.length - 1);
    if (custom is Exception) throw custom;
    if (custom is ({int status, Object? body})) return custom;
    final body = custom ?? okRoute(coordsOf(uri));
    final code = (body as Map)['code'];
    return (status: code == 'Ok' ? 200 : 400, body: body);
  }
}
