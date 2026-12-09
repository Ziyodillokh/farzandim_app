// «Bugun» (TZ U10, E06): o'z darslari, qo'ng'iroq bosqichi va qaror kutayotgan ishlar — `GET /school/me/today`.
// Xodim haqida (ism, rol, qobiqlar) — `GET /school/auth/me` (`StaffMe`).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum LessonState { done, now, next, later }

class TodayLesson {
  const TodayLesson({
    required this.classId,
    required this.className,
    required this.subject,
    required this.periodNo,
    required this.start,
    required this.end,
    required this.state,
    this.room,
    this.substitute = false,
  });

  factory TodayLesson.fromJson(Map<String, Object?> json) => TodayLesson(
    classId: _string(json['classId']),
    className: _string(json['className']),
    subject: _string(json['subject']),
    room: json['room'] is String ? json['room']! as String : null,
    periodNo: json['periodNo'] is int ? json['periodNo']! as int : 0,
    start: _string(json['start']),
    end: _string(json['end']),
    state: switch (json['state']) {
      'DONE' => LessonState.done,
      'NOW' => LessonState.now,
      'NEXT' => LessonState.next,
      _ => LessonState.later,
    },
    substitute: json['substitute'] == true,
  );

  final String classId;
  final String className;
  final String subject;
  final String? room;
  final int periodNo;
  final String start;
  final String end;
  final LessonState state;

  /// Bugun boshqa o'qituvchining o'rniga (panelda tayinlangan o'rinbosarlik) — sinf o'ziniki bo'lmasligi mumkin.
  final bool substitute;
}

/// Qaror kutayotgan ishlar; `null` — ruxsat yo'q (bo'lim ko'rsatilmaydi).
class TodayQueue {
  const TodayQueue({this.unreadThreads, this.toReview, this.earlyExitsToDecide});

  factory TodayQueue.fromJson(Map<String, Object?> json) => TodayQueue(
    unreadThreads: _int(json['unreadThreads']),
    toReview: _int(json['toReview']),
    earlyExitsToDecide: _int(json['earlyExitsToDecide']),
  );

  final int? unreadThreads;
  final int? toReview;
  final int? earlyExitsToDecide;
}

class TodayView {
  const TodayView({
    required this.date,
    required this.lessons,
    required this.queue,
    this.dayOffName,
    this.dayOff = false,
  });

  factory TodayView.fromJson(Map<String, Object?> json) {
    final dayOff = json['dayOff'];
    final lessons = json['lessons'];
    final queue = json['queue'];
    return TodayView(
      date: _string(json['date']),
      dayOff: dayOff is Map,
      dayOffName: dayOff is Map && dayOff['name'] is String ? dayOff['name']! as String : null,
      lessons: [
        if (lessons is List)
          for (final item in lessons)
            if (item is Map) TodayLesson.fromJson(item.cast<String, Object?>()),
      ],
      queue: queue is Map ? TodayQueue.fromJson(queue.cast<String, Object?>()) : const TodayQueue(),
    );
  }

  /// Toshkent kuni, `YYYY-MM-DD`.
  final String date;
  final bool dayOff;
  final String? dayOffName;
  final List<TodayLesson> lessons;
  final TodayQueue queue;

  /// Hozirgi dars, bo'lmasa — keyingisi.
  TodayLesson? get focus =>
      lessons.where((l) => l.state == LessonState.now).firstOrNull ??
      lessons.where((l) => l.state == LessonState.next).firstOrNull;
}

class TodayRepository {
  TodayRepository(this._api);

  final ApiClient _api;

  Future<TodayView> today() async {
    final data = await _api.get('/school/me/today');
    if (data is! Map) throw const ProtocolFailure('me/today');
    return TodayView.fromJson(data.cast<String, Object?>());
  }

  Future<StaffMe> me() async {
    final data = await _api.get('/school/auth/me');
    if (data is! Map) throw const ProtocolFailure('auth/me');
    return StaffMe.fromJson(data.cast<String, Object?>());
  }
}

final todayRepositoryProvider = Provider<TodayRepository>((ref) => TodayRepository(ref.watch(parvozCoreProvider).api));

final AutoDisposeFutureProvider<TodayView> todayProvider = FutureProvider.autoDispose<TodayView>(
  (ref) => ref.watch(todayRepositoryProvider).today(),
);

/// Joriy xodim (`/auth/me`): ism, rol, ruxsatlar, qobiqlar (o'qituvchi / rahbar).
final AutoDisposeFutureProvider<StaffMe> staffMeProvider = FutureProvider.autoDispose<StaffMe>(
  (ref) => ref.watch(todayRepositoryProvider).me(),
);

String _string(Object? value) => value is String ? value : '';
int? _int(Object? value) => value is int ? value : null;
