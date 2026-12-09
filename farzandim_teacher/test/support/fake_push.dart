// Soxta push kanali (FCM o'rnida): token, oldingi plandagi xabarlar, bosilgan bildirishnomalar va ilovani yopiq
// holatdan ochgan bildirishnoma — test boshqaradi.

import 'dart:async';

import 'package:farzandim_teacher/core/push/push_transport.dart';

class FakeTransport implements PushTransport {
  FakeTransport({this.initial});

  String? current = 'fcm-1';
  final refreshes = StreamController<String>.broadcast();
  final messages = StreamController<Map<String, Object?>>.broadcast();
  final opened = StreamController<Map<String, Object?>>.broadcast();

  /// Ilovani yopiq holatdan ochgan bildirishnoma (bir marta beriladi).
  Map<String, Object?>? initial;

  @override
  Future<String?> token() async => current;

  @override
  Stream<String> get onTokenRefresh => refreshes.stream;

  @override
  Stream<Map<String, Object?>> get onMessage => messages.stream;

  @override
  Stream<Map<String, Object?>> get onOpened => opened.stream;

  @override
  Future<Map<String, Object?>?> initialOpened() async {
    final data = initial;
    initial = null;
    return data;
  }
}
