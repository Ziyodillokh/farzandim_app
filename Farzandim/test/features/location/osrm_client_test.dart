// OsrmClient — so'rov manzili, javob tahlili, kesh va navbatni pinlaydi.

import 'package:farzandim/features/location/data/services/osrm_client.dart';
import 'package:flutter_test/flutter_test.dart';

import 'osrm_fake.dart';

void main() {
  final a = metersToLatLng(0, 0);
  final b = metersToLatLng(100, 80);
  final c = metersToLatLng(200, 80);

  group('buildRouteUri', () {
    test('piyoda: lon,lat tartibi, radiuslar, yo`nalishsiz', () {
      final uri = buildRouteUri(kPublicOsrmBaseUrl, RoutingProfile.foot, [
        OsrmWaypoint(a, radiusM: 20),
        OsrmWaypoint(b, radiusM: 35.4),
      ]);
      final s = uri.toString();
      expect(s, startsWith('https://routing.openstreetmap.de/routed-foot/'));
      expect(s, contains('/route/v1/foot/'));
      expect(
        uri.pathSegments.last,
        '${a.longitude.toStringAsFixed(6)},${a.latitude.toStringAsFixed(6)};'
        '${b.longitude.toStringAsFixed(6)},${b.latitude.toStringAsFixed(6)}',
      );
      expect(s, contains('radiuses=20;35'));
      expect(s, contains('steps=true'));
      expect(s, contains('geometries=polyline6'));
      expect(s, contains('continue_straight=false'));
      expect(s, isNot(contains('bearings')));
    });

    test(
      'mashina: driving profili va yo`nalish (bo`sh ham bo`lishi mumkin)',
      () {
        final uri = buildRouteUri(kPublicOsrmBaseUrl, RoutingProfile.car, [
          OsrmWaypoint(a, radiusM: 20, bearing: 45),
          OsrmWaypoint(b, radiusM: 20),
        ]);
        final s = uri.toString();
        expect(s, contains('/routed-car/route/v1/driving/'));
        expect(s, contains('bearings=45,$kOsrmBearingRange;'));
      },
    );
  });

  group('parseRouteResponse', () {
    test('Ok — har leg o`z chizig`i va masofasi bilan', () {
      final out = parseRouteResponse(200, okRoute([a, b, c]));
      expect(out, isA<OsrmRouted>());
      final legs = (out as OsrmRouted).legs;
      expect(legs, hasLength(2));
      // L shakl: a → burchak → b (arrive takrori olib tashlangan).
      expect(legs.first.geometry, hasLength(3));
      expect(legs.first.distanceM, greaterThan(100));
    });

    test('NoSegment — qaysi nuqta ekani o`qiladi', () {
      final out = parseRouteResponse(400, {
        'code': 'NoSegment',
        'message': 'Could not find a matching segment for coordinate 29',
      });
      expect((out as OsrmNoSegment).index, 29);
    });

    test('NoRoute — rad etildi', () {
      final out = parseRouteResponse(400, {'code': 'NoRoute'});
      expect((out as OsrmRejected).code, 'NoRoute');
    });

    test('429 va JSON bo`lmagan javob — vaqtinchalik xato', () {
      expect(parseRouteResponse(429, null), isA<OsrmUnavailable>());
      expect(parseRouteResponse(502, '<html>'), isA<OsrmUnavailable>());
    });

    test('satr ko`rinishidagi JSON ham o`qiladi', () {
      final out = parseRouteResponse(400, '{"code":"NoRoute"}');
      expect(out, isA<OsrmRejected>());
    });

    test('buzuq tuzilma — throw emas, BadResponse', () {
      final out = parseRouteResponse(200, {
        'code': 'Ok',
        'routes': [
          {
            'legs': [
              {'distance': 'x'},
            ],
          },
        ],
      });
      expect((out as OsrmRejected).code, 'BadResponse');
    });

    test('routes ichida obyekt emas — throw emas, BadResponse', () {
      final out = parseRouteResponse(200, {
        'code': 'Ok',
        'routes': ['x'],
      });
      expect((out as OsrmRejected).code, 'BadResponse');
    });
  });

  group('OsrmClient', () {
    final wps = [OsrmWaypoint(a, radiusM: 20), OsrmWaypoint(b, radiusM: 20)];

    test('bir xil so`rov keshdan — server qayta chaqirilmaydi', () async {
      final fake = FakeOsrm();
      final client = fake.client();
      final first = await client.route(RoutingProfile.foot, wps);
      final second = await client.route(RoutingProfile.foot, wps);
      expect(first, isA<OsrmRouted>());
      expect(identical(first, second), isTrue);
      expect(fake.requests, hasLength(1));
    });

    test('tarmoq xatosi keshlanmaydi — keyingi safar qayta uriladi', () async {
      final fake = FakeOsrm(
        (_, call) => call == 0 ? Exception('offline') : null,
      );
      final client = fake.client();
      expect(
        await client.route(RoutingProfile.foot, wps),
        isA<OsrmUnavailable>(),
      );
      expect(await client.route(RoutingProfile.foot, wps), isA<OsrmRouted>());
      expect(fake.requests, hasLength(2));
    });

    test('1 nuqta — so`rovsiz rad etiladi', () async {
      final fake = FakeOsrm();
      final out = await fake.client().route(
        RoutingProfile.foot,
        wps.sublist(1),
      );
      expect(out, isA<OsrmRejected>());
      expect(fake.requests, isEmpty);
    });

    test('navbat: so`rovlar orasida minimal interval saqlanadi', () async {
      final fake = FakeOsrm();
      final client = OsrmClient(
        fetch: fake.fetch,
        minInterval: const Duration(milliseconds: 120),
      );
      final sw = Stopwatch()..start();
      await Future.wait([
        client.route(RoutingProfile.foot, wps),
        client.route(RoutingProfile.foot, [
          OsrmWaypoint(b, radiusM: 20),
          OsrmWaypoint(c, radiusM: 20),
        ]),
      ]);
      expect(fake.requests, hasLength(2));
      expect(sw.elapsedMilliseconds, greaterThanOrEqualTo(110));
    });
  });
}
