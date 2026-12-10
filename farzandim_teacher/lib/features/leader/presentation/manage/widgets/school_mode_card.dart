// School Mode kartasi (D10) va favqulodda rejimning qizil tasmasi («Qaytarish», D11). Tasma «Boshqaruv» tepasida va
// «Favqulodda» sahifasida; «Qaytarish» — PIN / barmoq izi bilan (haqiqiy favqulodda holatni bekor qiladi). Xato tasma
// ichida ko'rinadi (sahifa pastida tab menyusi yoki tugma bor — xabar ularning ostida qolmasin).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show WordSafeText;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show countOf, dot;
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Holat: yuklanmoqda, xato (qayta urinish bilan) yoki kartaning o'zi. [onEmergency] — «Favqulodda» tugmasi (ruxsat
/// bo'lmasa — `null`, tugma yo'q); [onExceptions] — «Istisnolar · N» ro'yxati (`null` — faqat son).
class SchoolModeCard extends ConsumerWidget {
  const SchoolModeCard({required this.onEmergency, super.key, this.onExceptions});

  final VoidCallback? onEmergency;
  final VoidCallback? onExceptions;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(schoolModeOverviewProvider);
    final data = value.valueOrNull;
    final error = value.hasError && !value.isLoading ? value.error : null;
    final Widget body;
    if (data != null) {
      body = _ModeSummary(overview: data, onEmergency: onEmergency, onExceptions: onExceptions);
    } else if (error != null) {
      body = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('SCHOOL MODE', style: GText.label.copyWith(color: GColors.link)),
          const SizedBox(height: 10),
          Text(
            error is ApiFailure ? failureText(error) : "Holatni yuklab bo'lmadi.",
            key: const Key('manage.mode.error'),
            style: GText.note,
          ),
          const SizedBox(height: 10),
          GButton(
            key: const Key('manage.mode.retry'),
            label: 'Qayta urinish',
            kind: GButtonKind.ghost,
            size: GButtonSize.md,
            onPressed: () => ref.invalidate(schoolModeOverviewProvider),
          ),
        ],
      );
    } else {
      body = const LeaderLoading();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (data != null && error != null) ...[
          LeaderStaleNote(key: const Key('manage.mode.stale'), error: error, generatedAt: data.now),
          const SizedBox(height: GSpace.gap),
        ],
        GGlass(key: const Key('manage.mode'), kind: GGlassKind.feat, child: body),
      ],
    );
  }
}

class _ModeSummary extends StatelessWidget {
  const _ModeSummary({required this.overview, required this.onEmergency, required this.onExceptions});

  final SchoolModeOverview overview;
  final VoidCallback? onEmergency;
  final VoidCallback? onExceptions;

  @override
  Widget build(BuildContext context) {
    final headline = schoolModeHeadline(overview);
    final exceptions = overview.activeExceptions;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            GTile(icon: GIcons.shieldCheck, hue: overview.emergency.active ? GHue.rose : GHue.blue),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('SCHOOL MODE', style: GText.label.copyWith(color: GColors.link)),
                  const SizedBox(height: 4),
                  WordSafeText(headline.title, key: const Key('manage.mode.title'), style: GText.h3, maxLines: 2),
                  const SizedBox(height: 2),
                  Text(headline.subtitle, key: const Key('manage.mode.subtitle'), style: GText.caption),
                  const SizedBox(height: 8),
                  GChip(
                    key: const Key('manage.mode.badge'),
                    label: headline.badge.label,
                    kind: headline.badge.kind,
                  ),
                ],
              ),
            ),
          ],
        ),
        if (exceptions > 0) ...[
          const SizedBox(height: 12),
          if (onExceptions case final open?)
            GButton(
              key: const Key('manage.mode.exceptions'),
              label: 'Istisnolar$dot$exceptions',
              icon: GIcons.shieldCheck,
              kind: GButtonKind.ghost,
              size: GButtonSize.md,
              onPressed: open,
            )
          else
            Text(
              "Faol istisnolar$dot${countOf(exceptions, 'ta')}",
              key: const Key('manage.mode.exceptions'),
              style: GText.caption,
            ),
        ],
        if (onEmergency != null && !overview.emergency.active) ...[
          const SizedBox(height: 14),
          GButton(
            key: const Key('manage.emergency'),
            label: 'Favqulodda',
            icon: GIcons.siren,
            kind: GButtonKind.sos,
            size: GButtonSize.md,
            onPressed: onEmergency,
          ),
        ],
      ],
    );
  }
}

/// Qizil tasma: favqulodda rejim yoqilgan — qayerda, nima sababdan, qachondan; «Qaytarish» (ruxsat bo'lsa).
class EmergencyBand extends ConsumerStatefulWidget {
  const EmergencyBand({required this.emergency, required this.canRestore, super.key});

  final EmergencyState emergency;
  final bool canRestore;

  @override
  ConsumerState<EmergencyBand> createState() => _EmergencyBandState();
}

class _EmergencyBandState extends ConsumerState<EmergencyBand> {
  bool _sending = false;
  String? _error;

  Future<void> _restore() async {
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref.read(schoolModeRepositoryProvider).turnOff();
      _refresh();
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi.
    } on ApiFailure catch (failure) {
      // Allaqachon o'chirilgan (409) — holat yangilanadi.
      if (failure case RequestFailure(statusCode: 409)) _refresh();
      if (mounted) setState(() => _error = emergencyFailureText(failure, turningOn: false));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _refresh() => ref
    ..invalidate(schoolModeOverviewProvider)
    ..invalidate(leaderHomeProvider);

  @override
  Widget build(BuildContext context) {
    final error = _error;
    return Container(
      key: const Key('emergency.band'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(GRadius.card),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0x66F43F5E), Color(0x33E11D48)],
        ),
        border: Border.all(color: const Color(0x99FF8CA0)),
      ),
      child: Semantics(
        liveRegion: true,
        container: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const GIcon(GIcons.siren, size: 22, color: GColors.white, secondaryOpacity: .3),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      WordSafeText('Favqulodda rejim yoqilgan', style: GText.itemTitle, maxLines: 2),
                      const SizedBox(height: 2),
                      Text(emergencyBandText(widget.emergency), style: GText.caption.copyWith(color: GColors.text)),
                      const SizedBox(height: 2),
                      Text(
                        emergencyUntilText(widget.emergency),
                        key: const Key('emergency.until'),
                        style: GText.caption.copyWith(color: GColors.textBody),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (error != null) ...[
              const SizedBox(height: 10),
              GNote(key: const Key('emergency.restore.error'), kind: GNoteKind.warn, text: error),
            ],
            if (widget.canRestore) ...[
              const SizedBox(height: 12),
              GButton(
                key: const Key('emergency.restore'),
                label: 'Qaytarish',
                icon: GIcons.arrowCounterClockwise,
                kind: GButtonKind.ghost,
                size: GButtonSize.md,
                loading: _sending,
                onPressed: _sending ? null : _restore,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
