import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

/// Xaritada chiziladigan yo'l bo'lagi.
///
/// [isSnapped] `true` — chiziq KO'CHA bo'ylab (yo'l tarmog'iga
/// yopishtirilgan). `false` — taxminiy: yo'lga yopishtirib bo'lmadi
/// (internet yo'q, server rad etdi, juda kichik harakat) va nuqtalar
/// to'g'ridan ulangan. Taxminiy bo'lak xaritada punktir bilan chiziladi —
/// ota-ona uni "aniq yurilgan ko'cha" deb o'ylamasin.
@immutable
class RouteLine {
  const RouteLine(this.points, {required this.isSnapped});

  final List<LatLng> points;
  final bool isSnapped;

  @override
  String toString() =>
      'RouteLine(${points.length} pts, ${isSnapped ? 'snapped' : 'approx'})';
}
