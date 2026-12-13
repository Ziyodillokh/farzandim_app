// «Maktab» (TZ U53, dizayn D03): rahbar bosh sahifasi — maktabda hozir (kelganlar foizi va hisoblagichlar), «Diqqat»
// (eng muhim 3 ta ish, ustuvorlik tartibida) va «Tez amallar» (E'lon, Favqulodda, Karta, Qidirish — ruxsatga qarab;
// «Karta» va «Qidirish» — o'quvchi qidiruvi, «Karta» kartani bloklash izohi bilan). «Diqqat» bo'sh — «Hammasi joyida».
// Internet bo'lmasa — oxirgi ma'lumot va uning vaqti. Avatar — ikki vakolatli xodimga rejim varag'i (D02), qolganlarga
// profil; qo'ng'iroqcha — bildirishnomalar.
//
// «Ustoz kafolati»: bandlarda o'qituvchi ismi va vaqt yo'q; kechikkan yo'qlama — faqat sinf darajasida.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/text/person_name.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode_sheet.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show initialsOf;
import 'package:farzandim_teacher/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SchoolPage extends ConsumerWidget {
  const SchoolPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final home = ref.watch(leaderHomeProvider);
    // Sinf nomlari «Diqqat» izohlari uchun; o'qilmasa — faqat son (ekran xatoga tushmaydi).
    final classNames = ref.watch(leaderAttendanceProvider).valueOrNull?.classNames ?? const <String, String>{};

    Future<void> refresh() async {
      ref
        ..invalidate(staffMeProvider)
        ..invalidate(leaderHomeProvider)
        ..invalidate(leaderAttendanceProvider)
        ..invalidate(notificationsProvider);
      try {
        await ref.read(leaderHomeProvider.future);
      } on ApiFailure {
        return;
      }
    }

    return GScreen(
      onRefresh: refresh,
      top: const _Header(),
      children: leaderStateChildren(
        value: home,
        keyPrefix: 'school',
        generatedAt: (data) => data.generatedAt,
        onRetry: refresh,
        content: (data) => [
          if (!data.schoolDay)
            const GNote(
              key: Key('school.dayOff'),
              kind: GNoteKind.plain,
              icon: GIcons.calendarBlank,
              text: "Bugun o'quv kuni emas — davomat yuritilmaydi.",
            )
          else if (data.attendance case final now?)
            _NowCard(now: now, today: data.date)
          else
            // Server davomatni faqat `attendance.view` vakolati bo'lsa beradi.
            const GNote(
              key: Key('school.noAttendance'),
              kind: GNoteKind.plain,
              icon: GIcons.lockSimple,
              text: "Davomat ko'rinmaydi — bu bo'lim vakolatingizga kirmaydi.",
            ),
          _Attention(items: data.attention, classNames: classNames),
          const _QuickActions(),
        ],
      ),
    );
  }
}

class _Header extends ConsumerWidget {
  const _Header();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(staffMeProvider).valueOrNull;
    final hasUnread = ref.watch(hasUnreadNotificationsProvider);
    final canSwitch = ref.watch(shellModeProvider.select((mode) => mode.canSwitch));
    final now = DateTime.now();
    final first = givenName(me?.fullName ?? '');
    final initials = initialsOf(me?.fullName ?? '');
    final greeting = leaderGreeting(now);
    final large = usesLargeText(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(0, 4, 0, 4),
      child: Row(
        children: [
          GPressable(
            key: const Key('school.avatar'),
            semanticLabel: canSwitch ? 'Rejim va profil' : 'Profil',
            onTap: () =>
                canSwitch ? showShellModeSheet(context, current: AppShell.leader) : context.push(AppRoutes.profile),
            child: MediaQuery.withNoTextScaling(
              child: GAvatar(initials: initials.isEmpty ? '•' : initials, size: 48),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(leaderDateLine(now), style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
                // Egasi qoidasi: ism kesilmaydi va so'z o'rtasidan uzilmaydi — katta shriftda ikki qatorgacha.
                WordSafeText(
                  first.isEmpty ? greeting : '$greeting, $first',
                  key: const Key('school.greeting'),
                  style: large ? GText.h3 : GText.h2,
                  maxLines: 2,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          GIconButton(
            key: const Key('school.notifications'),
            icon: GIcons.bell,
            label: hasUnread ? "Bildirishnomalar, o'qilmagani bor" : 'Bildirishnomalar',
            badge: hasUnread,
            onPressed: () => context.push(AppRoutes.notifications),
          ),
        ],
      ),
    );
  }
}

/// «Maktabda hozir» (D03): kelganlar halqasi, «618 / 648 o'quvchi», hisoblagichlar va oldingi o'quv kunining shu soatiga
/// nisbatan o'zgarish («+1,2%»; taqqoslab bo'lmasa — belgisiz).
class _NowCard extends StatelessWidget {
  const _NowCard({required this.now, required this.today});

  final SchoolAttendanceNow now;

  /// Toshkent kuni, `YYYY-MM-DD` — «kechaga» yoki «oldingi o'quv kuniga» deyish uchun.
  final String today;

  @override
  Widget build(BuildContext context) {
    final counts = now.counts;
    final rate = now.rate;
    final summary = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text("${ofTotal(counts.came, counts.total)} o'quvchi", key: const Key('school.now.came'), style: GText.h3),
        const SizedBox(height: 10),
        CountsLegend(parts: schoolLegend(counts)),
      ],
    );
    return GGlass(
      key: const Key('school.now'),
      kind: GGlassKind.feat,
      glowHue: GHue.green,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text('MAKTABDA HOZIR', style: GText.label.copyWith(color: GColors.link)),
              ),
              if (now.trend case final trend?) ...[
                const SizedBox(width: 8),
                Semantics(
                  label: trendSemantics(trend, today),
                  child: ExcludeSemantics(
                    child: GChip(
                      key: const Key('school.now.trend'),
                      label: trendText(trend),
                      kind: trendKind(trend),
                      icon: trendKind(trend) == GChipKind.ok ? GIcons.chartLineUp : null,
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 14),
          // Katta shriftda halqa tepada — «1256 / 1626» butun kenglikda, raqam o'rtasidan uzilmaydi.
          if (usesLargeText(context)) ...[
            Center(child: _RateRing(rate: rate)),
            const SizedBox(height: 14),
            summary,
          ] else
            Row(
              children: [
                _RateRing(rate: rate),
                const SizedBox(width: 16),
                Expanded(child: summary),
              ],
            ),
          if (rate == null) ...[
            const SizedBox(height: 12),
            Text('Bugun hali hech kim belgilanmagan.', style: GText.caption),
          ],
        ],
      ),
    );
  }
}

/// Kelganlar foizi halqasi: «95% keldi»; hech kim belgilanmagan — «—».
class _RateRing extends StatelessWidget {
  const _RateRing({required this.rate});

  final int? rate;

  static const _size = 108.0;
  static const _colors = [Color(0xFF10B981), Color(0xFF34D399)];

  @override
  Widget build(BuildContext context) {
    final value = rate;
    return Semantics(
      label: value == null ? 'Hali belgilanmagan' : '$value foiz keldi',
      child: ExcludeSemantics(
        child: SizedBox.square(
          dimension: _size,
          child: CustomPaint(
            painter: GProgressRingPainter((value ?? 0) / 100, stroke: 9, colors: _colors),
            child: Padding(
              padding: const EdgeInsets.all(24),
              // Raqam halqa ichida: shrift kattalashsa — kichrayadi, qatorga bo'linmaydi.
              child: FittedBox(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(rateText(value), key: const Key('school.now.rate'), style: GText.display(26)),
                    Text('keldi', style: GText.caption),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// «Diqqat · 3» — ustuvorlik tartibida; bo'sh — «Hammasi joyida».
class _Attention extends StatelessWidget {
  const _Attention({required this.items, required this.classNames});

  final List<AttentionItem> items;
  final Map<String, String> classNames;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return GSection(
        title: 'Diqqat',
        child: GGlass(
          key: const Key('school.allGood'),
          child: Row(
            children: [
              const GTile(icon: GIcons.checkCircle, hue: GHue.green, size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Hammasi joyida', style: GText.itemTitle),
                    const SizedBox(height: 2),
                    Text("Hozir diqqat talab qiladigan ish yo'q.", style: GText.caption),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }
    return GSection(
      title: 'Diqqat · ${items.length}',
      child: GList(
        children: [
          for (final item in items) _AttentionRow(item: item, classNames: classNames),
        ],
      ),
    );
  }
}

class _AttentionRow extends StatelessWidget {
  const _AttentionRow({required this.item, required this.classNames});

  final AttentionItem item;
  final Map<String, String> classNames;

  /// Ochiladigan joy: yo'qlama va ziddiyat — «Davomat» (bitta sinfdagi ziddiyat — o'sha sinf), favqulodda rejim —
  /// «Boshqaruv» → «Favqulodda» (qizil tasma va «Qaytarish»). Erta ketish qarori rahbar telefonida yo'q (sinf rahbari
  /// yoki admin hal qiladi) — band faqat xabar beradi.
  String? get _target => switch (item.kind) {
    AttentionKind.rollcallLate => AppRoutes.leaderAttendance,
    AttentionKind.attendanceConflict when item.classIds.length == 1 => AppRoutes.leaderClass(item.classIds.single),
    AttentionKind.attendanceConflict => AppRoutes.leaderAttendance,
    AttentionKind.emergency => AppRoutes.leaderEmergency,
    AttentionKind.earlyExitPending => null,
  };

  @override
  Widget build(BuildContext context) {
    final target = _target;
    return GListItem(
      key: Key('school.attention.${item.kind.name}'),
      leading: GTile(icon: attentionIcon(item.kind), hue: attentionHue(item.kind), size: 40),
      title: attentionTitle(item.kind),
      subtitle: attentionSubtitle(item, classNames),
      // «Davomat» tabiga o'tadi (sinf varag'i — uning ustida; orqaga — sinflar ro'yxati).
      onTap: target == null ? null : () => context.go(target),
    );
  }
}

/// Bir qatordagi tez amallar chegarasi.
const _maxActions = 4;

/// «Tez amallar» (D03): ruxsat bo'lganlari; boshqa tabdagi ekran — o'sha tab ustida ochiladi.
class _QuickActions extends ConsumerWidget {
  const _QuickActions();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(staffMeProvider).valueOrNull;
    final actions = [
      if (LeaderPermission.canAnnounce(me))
        (key: 'announce', icon: GIcons.megaphoneSimple, hue: GHue.blue, label: "E'lon", to: AppRoutes.leaderAnnounce),
      if (leaderCan(me, LeaderPermission.emergency))
        (key: 'emergency', icon: GIcons.siren, hue: GHue.rose, label: 'Favqulodda', to: AppRoutes.leaderEmergency),
      if (leaderCan(me, LeaderPermission.studentsView) && LeaderPermission.canBlockCards(me))
        (key: 'card', icon: GIcons.scan, hue: GHue.gold, label: 'Karta', to: AppRoutes.leaderCardSearch),
      if (leaderCan(me, LeaderPermission.studentsView))
        (key: 'search', icon: GIcons.magnifyingGlass, hue: GHue.teal, label: 'Qidirish', to: AppRoutes.leaderStudents),
    ];
    // «Jadval» — joy bo'lsa (to'rttadan ko'p tugma qatorga sig'maydi; direktorga — «Boshqaruv» plitkasi yetarli).
    if (actions.length < _maxActions && leaderCan(me, LeaderPermission.timetableManage)) {
      actions.add(
        (key: 'timetable', icon: GIcons.calendarDots, hue: GHue.orange, label: 'Jadval', to: AppRoutes.leaderTimetable),
      );
    }
    if (actions.isEmpty) return const SizedBox.shrink();
    return GSection(
      title: 'Tez amallar',
      child: LayoutBuilder(
        builder: (context, constraints) {
          final tileWidth = (constraints.maxWidth - _gap * (actions.length - 1)) / actions.length;
          // Hamma yozuv bir xil o'lchamda: eng uzuni sig'adigan bitta masshtab («Favqulodda» boshqalardan kichik emas).
          final style = uniformFitStyle(
            GText.itemTitle,
            [for (final a in actions) a.label],
            tileWidth - _labelInset,
            textScaler: MediaQuery.textScalerOf(context),
            textDirection: Directionality.of(context),
          );
          return IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, action) in actions.indexed) ...[
                  if (index > 0) const SizedBox(width: _gap),
                  Expanded(
                    child: GPressable(
                      key: Key('school.quick.${action.key}'),
                      semanticLabel: action.label,
                      onTap: () => context.go(action.to),
                      child: GGlass(
                        padding: const EdgeInsets.symmetric(horizontal: _padX, vertical: 14),
                        child: Column(
                          children: [
                            GTile(icon: action.icon, hue: action.hue, size: 40),
                            const SizedBox(height: 8),
                            // Yozuv bir qatorda, so'z bo'linmaydi; FittedBox — yaxlitlash uchun zaxira.
                            FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                action.label,
                                key: Key('school.quick.${action.key}.label'),
                                maxLines: 1,
                                style: style,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  static const double _gap = 10;
  static const double _padX = 8;

  /// Ikki yon padding va shisha chegarasi uchun zaxira.
  static const double _labelInset = _padX * 2 + 4;
}
