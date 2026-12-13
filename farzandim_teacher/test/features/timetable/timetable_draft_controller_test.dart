// Qoralama poygalari: sekin «yangilash» paytidagi tahrir yo'qolmaydi, yangilash xatosi qaytariladi (eski jadval qoladi),
// saqlash davomida ekran yopilsa ham provayder javobni kutadi.

import 'dart:async';

import 'package:farzandim_teacher/features/timetable/application/timetable_draft_controller.dart';
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'timetable_support.dart';

const _classId = 'c-5a';
const _physics = CellValue(subject: 'physics');

/// Har chaqiruv navbatdagi [Completer]ni kutadi — testning o'zi qachon javob berishni hal qiladi.
class _GatedRepository extends Fake implements TimetableRepository {
  final List<Completer<ClassTimetable>> gets = [];
  final List<Completer<({ClassTimetable timetable, TeachingSync sync})>> puts = [];

  @override
  Future<ClassTimetable> timetable(String classId) {
    final completer = Completer<ClassTimetable>();
    gets.add(completer);
    return completer.future;
  }

  @override
  Future<({ClassTimetable timetable, TeachingSync sync})> replace(String classId, List<Map<String, Object?>> lessons) {
    final completer = Completer<({ClassTimetable timetable, TeachingSync sync})>();
    puts.add(completer);
    return completer.future;
  }
}

ClassTimetable _timetable() => ClassTimetable.fromJson(timetableJson());

void main() {
  late _GatedRepository repository;
  late ProviderContainer container;
  late ProviderSubscription<AsyncValue<TimetableDraft>> subscription;

  TimetableDraftController controller() => container.read(timetableDraftProvider(_classId).notifier);
  TimetableDraft draft() => container.read(timetableDraftProvider(_classId)).requireValue;

  setUp(() async {
    repository = _GatedRepository();
    container = ProviderContainer(overrides: [timetableRepositoryProvider.overrideWithValue(repository)]);
    subscription = container.listen(timetableDraftProvider(_classId), (_, _) {});
    final loaded = container.read(timetableDraftProvider(_classId).future);
    repository.gets.single.complete(_timetable());
    await loaded;
  });

  tearDown(() => container.dispose());

  test('sekin yangilash paytida qilingan tahrir server javobi bilan almashmaydi', () async {
    final refresh = controller().reload();
    controller().editCell(3, 4, _physics);
    repository.gets.last.complete(_timetable());

    expect(await refresh, isNull);
    expect(draft().dirty, isTrue, reason: "tahrir yo'qolmasin");
    expect(draft().grid[cellKey(3, 4)], _physics);
  });

  test("yangilash xatosi qaytariladi, ochiq jadval o'zgarmaydi", () async {
    final before = draft();
    final refresh = controller().reload();
    repository.gets.last.completeError(const NetworkFailure());

    expect(await refresh, isA<NetworkFailure>());
    expect(identical(draft(), before), isTrue);
  });

  test("saqlanmagan o'zgarish bo'lsa — yangilash serverga bormaydi", () async {
    controller().editCell(3, 4, _physics);
    final requests = repository.gets.length;

    expect(await controller().reload(), isNull);
    expect(repository.gets.length, requests);
    expect(draft().grid[cellKey(3, 4)], _physics);
  });

  test("saqlash davomida ekran yopilsa ham provayder javobni kutadi (yo'q qilingan notifier'ga yozilmaydi)", () async {
    controller().editCell(3, 4, _physics);
    final saving = controller().save();
    expect(draft().saving, isTrue);

    // Ekran yopildi: tinglovchi yo'q — autoDispose provayderni yo'q qilishi mumkin edi.
    subscription.close();
    await Future<void>.delayed(Duration.zero);

    repository.puts.single.complete((timetable: _timetable(), sync: (created: 1, ended: 0)));
    final outcome = await saving;

    expect(outcome, isA<SaveDone>());
    expect((outcome as SaveDone).sync, (created: 1, ended: 0));
  });
}
