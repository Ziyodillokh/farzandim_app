// Sinf kuni ro'yxati (E18, TZ U29–U31): tepada sanoq belgilari, «Kutilmoqda» yuqorida — har o'quvchida 4 tugma (Keldi,
// Kechikdi, Kelmadi, Sababli; ≥ 56 dp), keyin «Keldi», «Kelmadi», «Sababli», «Erta ketdi» guruhlari.
//
// - Belgilash optimistik (`ClassDayController.mark`): qator darhol yangi guruhga o'tadi, «Saqlanmoqda…»; xato — qaytadi.
// - 409 `STATUS_CHANGED` (oraliqda karta tegildi yoki boshqa xodim belgiladi) — ro'yxat server holatini ko'rsatadi va
//   «Yangilandi: …» xabari; o'qituvchi xohlasa qayta belgilaydi.
// - Belgilangan o'quvchini bosish — tuzatish varag'i (sabab majburiy, ≤ 200). Bugun — `mark` (sabab bilan,
//   `expectedStatus` himoyasi saqlanadi); ro'yxat eski kunniki bo'lsa (ilova kechadan ochiq qolgan) — yangi belgi
//   qo'yilmaydi (u BUGUNGA yozilardi), o'sha kunni tuzatish `CorrectionController` bilan, muddatdan tashqari — panelga.
// Ish ekrani: tab menyusi ustida, to'liq ekran (xabarlar shu sahifaning o'z Scaffold'ida).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/correction_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/correction_sheet.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/mark_buttons.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ClassAttendancePage extends ConsumerStatefulWidget {
  const ClassAttendancePage({required this.classId, super.key});

  final String classId;

  @override
  ConsumerState<ClassAttendancePage> createState() => _ClassAttendancePageState();
}

/// Ekrandagi huquqlar va kun holati.
typedef _Mode = ({bool canMark, bool canCorrect, bool stale});

class _ClassAttendancePageState extends ConsumerState<ClassAttendancePage> {
  AutoDisposeFamilyAsyncNotifierProvider<ClassDayController, ClassDayState, String> get _provider =>
      classDayControllerProvider(widget.classId);

  ClassDayController get _controller => ref.read(_provider.notifier);

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.classPage(widget.classId));

  /// Pastga tortish va «Yangilash». Ro'yxat bor bo'lsa — xato xabar bilan (eski ro'yxat qoladi); yo'q bo'lsa — ekranda.
  Future<void> _refresh() async {
    final messenger = ScaffoldMessenger.of(context);
    final hadList = ref.read(_provider).hasValue;
    final result = await _controller.refresh();
    if (result case ActionFailed(:final failure) when hadList) showClassMessage(messenger, failureText(failure));
  }

  Future<void> _mark(ClassDayEntry entry, AttendanceStatus status) async {
    final messenger = ScaffoldMessenger.of(context);
    final result = await _controller.mark(entry.student.studentId, status);
    _report(messenger, entry.student.name, result);
  }

  Future<void> _correct(ClassDayEntry entry, ClassDay day, {required bool stale}) async {
    final messenger = ScaffoldMessenger.of(context);
    final student = entry.student;
    final record = student.record;
    final result = await showCorrectionSheet(
      context,
      name: student.name,
      current: entry.status,
      currentDetail: stale ? dayText(day.date) : (record == null ? waitingSubtitle : recordSubtitle(record)),
      submit: (status, reason) => stale
          ? ref
                .read(correctionControllerProvider.notifier)
                .submit(studentId: student.studentId, date: day.date, status: status, reason: reason)
          : _controller.mark(student.studentId, status, reason: reason),
    );
    if (result case ActionDone(:final value) when stale) {
      showClassMessage(messenger, 'Tuzatildi: ${student.name}, ${dayText(day.date)} — «${value.status.label}».');
      await _refresh();
      return;
    }
    if (result != null) _report(messenger, student.name, result);
  }

  static void _report(ScaffoldMessengerState messenger, String name, ActionResult<AttendanceRecord> result) {
    final text = switch (result) {
      ActionStale(:final current) => staleMarkText(name, current),
      ActionFailed(:final failure) => failureText(failure),
      ActionOutsideWindow() => outsideWindowText,
      _ => null,
    };
    if (text != null) showClassMessage(messenger, text);
  }

  @override
  Widget build(BuildContext context) {
    final day = ref.watch(_provider);
    // Tuzatish so'rovi ketayotganda boshqaruvchi yo'qolmasin (autoDispose).
    ref.watch(correctionControllerProvider);
    final classes = ref.watch(teacherClassesProvider).valueOrNull;
    final item = classes?.byId(widget.classId);
    final state = day.valueOrNull;
    final today = tashkentDayKey(ref.watch(attendanceClockProvider)());
    final mode = (
      canMark: item != null && classes!.canMark(item),
      canCorrect: item != null && classes!.canCorrect(item),
      stale: state != null && state.day.date.compareTo(today) < 0,
    );
    final className = item?.name ?? state?.day.className ?? '';

    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: className.isEmpty ? 'Davomat' : '$className · davomat',
          leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
          actions: [
            // Katta shriftda sarlavha joyini olmasin (o'tgan kun sanasi ogohlantirishda ham bor).
            if (state != null && !usesLargeText(context))
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 130),
                child: GChip(label: mode.stale ? dayText(state.day.date) : 'Bugun', icon: GIcons.calendarBlank),
              ),
          ],
        ),
        children: switch (day) {
          AsyncData(:final value) => _content(value, mode),
          AsyncError(:final error) when !day.isLoading => [
            GNote(
              key: const Key('attendance.error'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Ro'yxatni yuklab bo'lmadi. Qayta urinib ko'ring.",
            ),
            GButton(
              key: const Key('attendance.retry'),
              label: 'Qayta urinish',
              kind: GButtonKind.ghost,
              onPressed: _refresh,
            ),
          ],
          _ => const [ClassLoading()],
        },
      ),
    );
  }

  List<Widget> _content(ClassDayState state, _Mode mode) {
    final day = state.day;
    final markNow = mode.canMark && !mode.stale;
    final chips = dayCountChips(state.counts);
    final groups = [
      ('Keldi', state.arrived),
      ('Kelmadi', state.absent),
      ('Sababli', state.excused),
      ('Erta ketdi', state.leftEarly),
    ];
    final hasMarked = groups.any((group) => group.$2.isNotEmpty);
    return [
      if (mode.stale)
        GNote(
          key: const Key('attendance.stale'),
          kind: GNoteKind.warn,
          text:
              "Ro'yxat ${dayText(day.date)} kuni uchun — yangi belgi qo'yilmaydi. Bugungi ro'yxat uchun yangilang."
              "${mode.canCorrect ? " O'sha kunni tuzatish uchun o'quvchini bosing." : ''}",
          action: GLink(label: 'Yangilash', onPressed: _refresh),
        ),
      if (!day.isSchoolDay)
        const GNote(key: Key('attendance.dayOff'), text: 'Dam olish kuni — davomat belgilanmaydi.')
      else ...[
        if (chips.isNotEmpty) Wrap(key: const Key('attendance.counts'), spacing: 6, runSpacing: 6, children: chips),
        if (state.entries.isEmpty) const GNote(kind: GNoteKind.plain, text: "Sinfda hali o'quvchi yo'q."),
        if (state.waiting.isNotEmpty)
          GSection(
            key: const Key('attendance.waiting'),
            title: 'Kutilmoqda · ${state.waiting.length}',
            child: GList(
              children: [
                for (final entry in state.waiting)
                  if (markNow)
                    _WaitingRow(entry: entry, onMark: (status) => _mark(entry, status))
                  else
                    _row(entry, onTap: mode.stale && mode.canCorrect ? () => _correct(entry, day, stale: true) : null),
              ],
            ),
          ),
        for (final (title, entries) in groups)
          if (entries.isNotEmpty)
            GSection(
              key: Key('attendance.group.$title'),
              title: '$title · ${entries.length}',
              child: GList(
                children: [
                  for (final entry in entries)
                    _row(
                      entry,
                      onTap: mode.canCorrect && !entry.isSaving ? () => _correct(entry, day, stale: mode.stale) : null,
                    ),
                ],
              ),
            ),
        if (mode.canCorrect && !mode.stale && hasMarked)
          const GNote(kind: GNoteKind.plain, text: "Holatni o'zgartirish uchun o'quvchini bosing — sabab bilan."),
        if (!mode.canMark)
          const GNote(
            key: Key('attendance.viewOnly'),
            kind: GNoteKind.plain,
            text: "Davomatni sinf rahbari belgilaydi — siz ro'yxatni ko'rasiz.",
          ),
      ],
    ];
  }

  Widget _row(ClassDayEntry entry, {VoidCallback? onTap}) => StudentRow(
    key: Key('attendance.student.${entry.student.studentId}'),
    studentId: entry.student.studentId,
    name: entry.student.name,
    subtitle: entrySubtitle(entry),
    status: statusChip(entry.status),
    onTap: onTap,
    semanticHint: 'Holatni tuzatish',
  );
}

/// Kutilayotgan o'quvchi: ism va izoh, ostida 4 tugma.
class _WaitingRow extends StatelessWidget {
  const _WaitingRow({required this.entry, required this.onMark});

  final ClassDayEntry entry;
  final ValueChanged<AttendanceStatus> onMark;

  @override
  Widget build(BuildContext context) {
    final student = entry.student;
    return Padding(
      key: Key('attendance.student.${student.studentId}'),
      padding: const EdgeInsets.fromLTRB(0, 12, 0, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MergeSemantics(
            child: Row(
              children: [
                StudentAvatar(studentId: student.studentId, name: student.name),
                const SizedBox(width: 12),
                Expanded(
                  child: StudentTexts(name: student.name, subtitle: waitingSubtitle),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          MarkButtons(keyPrefix: 'mark.${student.studentId}', enabled: !entry.isSaving, onSelected: onMark),
        ],
      ),
    );
  }
}
