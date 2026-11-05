// B01 «Bugungi vazifa» kartasi: halqa (bajarilgan fanlar), fanlar qatori va
// navbatdagi fanni boshlash tugmasi. Holatlar: profil yo'q (birinchi kirish),
// yuklanmoqda, xato, hammasi bajarilgan.

import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/design/design.dart';
import 'package:farzandim_child/features/learning/domain/learning_models.dart';
import 'package:farzandim_child/features/learning/presentation/providers/learning_providers.dart';
import 'package:farzandim_child/growth/common/learning_rules.dart';
import 'package:farzandim_child/growth/common/subject_look.dart';
import 'package:farzandim_child/growth/growth_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class MissionCard extends ConsumerWidget {
  const MissionCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(needsLearningSetupProvider)) return const _SetupMission();
    final profile = ref.watch(savedLearningProfileProvider);
    final plan = ref.watch(dailyPlanProvider);
    if (plan.isEmpty) {
      if (profile.hasError) {
        return _ErrorMission(onRetry: () => refreshLearning(ref));
      }
      return const _LoadingMission();
    }
    return _PlanMission(plan: plan);
  }
}

class _PlanMission extends StatelessWidget {
  const _PlanMission({required this.plan});

  final DailyPlan plan;

  @override
  Widget build(BuildContext context) {
    final next = plan.nextItem;
    final remaining = plan.items.where((i) => !i.isDone).toList();
    final don = remaining.fold<int>(
      0,
      (sum, i) => sum + maxDonFor(i.questionCount),
    );
    return GGlass(
      kind: GGlassKind.feat,
      radius: 28,
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _ProgressRing(done: plan.doneCount, total: plan.items.length),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'g5.today.mission.label'.tr().toUpperCase(),
                      style: GText.label.copyWith(color: GColors.link),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      next == null
                          ? 'g5.today.mission.done'.tr()
                          : 'g5.today.mission.remaining'.tr(
                              namedArgs: {'count': '${remaining.length}'},
                            ),
                      style: GText.display(19).copyWith(height: 1.25),
                    ),
                    const SizedBox(height: 6),
                    if (next == null)
                      Text(
                        'g5.today.mission.doneBody'.tr(),
                        style: GText.onest(13, color: GColors.textLabel),
                      )
                    else
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            'g5.today.mission.minutes'.tr(
                              namedArgs: {
                                'count':
                                    '${remaining.length * kMinutesPerSubject}',
                              },
                            ),
                            style: GText.onest(13, color: GColors.textLabel),
                          ),
                          if (don > 0)
                            GChip(
                              label: 'g5.today.mission.donUpTo'.tr(
                                namedArgs: {'count': '$don'},
                              ),
                              kind: GChipKind.warn,
                              icon: GIcons.coin,
                            ),
                        ],
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          for (final item in plan.items) ...[
            _SubjectRow(item: item, isNext: identical(item, next)),
            const SizedBox(height: 4),
          ],
          const SizedBox(height: 10),
          if (next != null)
            GButton(
              label: 'g5.today.mission.startSubject'.tr(
                namedArgs: {'subject': next.subject.label},
              ),
              trailingIcon: GIcons.arrowRight,
              size: GButtonSize.md,
              onPressed: () => GrowthLinks.practice(context, next.subject),
            )
          else
            GButton(
              label: 'g5.today.mission.practiceMore'.tr(),
              kind: GButtonKind.ghost,
              size: GButtonSize.md,
              onPressed: () => GrowthLinks.learnTab(context),
            ),
        ],
      ),
    );
  }
}

class _SubjectRow extends StatelessWidget {
  const _SubjectRow({required this.item, required this.isNext});

  final DailyPlanItem item;
  final bool isNext;

  @override
  Widget build(BuildContext context) {
    final result = item.result;
    final subtitle = result != null
        ? 'g5.today.mission.rowDone'.tr(
            namedArgs: {
              'correct': '${result.correct}',
              'total': '${result.total}',
            },
          )
        : 'g5.today.mission.rowQuestions'.tr(
            namedArgs: {'count': '${item.questionCount}'},
          );
    final Widget trailing;
    if (result != null) {
      trailing = Semantics(
        label: 'g5.today.mission.rowDoneA11y'.tr(),
        child: const GIcon(
          GIcons.checkCircle,
          size: 22,
          color: Color(0xFF5EE0A8),
        ),
      );
    } else if (isNext) {
      trailing = GChip(
        label: 'g5.today.mission.rowNext'.tr(),
        kind: GChipKind.info,
      );
    } else {
      trailing = Text(
        'g5.today.mission.rowMinutes'.tr(
          namedArgs: {'count': '$kMinutesPerSubject'},
        ),
        style: GText.onest(
          12,
          weight: FontWeight.w600,
          color: GColors.textMuted,
        ),
      );
    }
    return MergeSemantics(
      child: Container(
        constraints: const BoxConstraints(minHeight: 52),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          color: isNext ? const Color(0x1A4F86FF) : null,
          border: Border.all(
            color: isNext ? const Color(0x528CB4FF) : const Color(0x00FFFFFF),
          ),
        ),
        child: Row(
          children: [
            Opacity(
              opacity: result != null ? .75 : 1,
              child: subjectTile(item.subject),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    item.subject.label,
                    style: GText.onest(
                      14.5,
                      weight: FontWeight.w700,
                      color: result != null ? GColors.textLabel : GColors.text,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: GText.onest(
                      12,
                      color: isNext
                          ? const Color(0xFFB8C6E6)
                          : GColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            trailing,
          ],
        ),
      ),
    );
  }
}

/// Bajarilgan fanlar halqasi (84px), markazda «1/3 fan».
class _ProgressRing extends StatelessWidget {
  const _ProgressRing({required this.done, required this.total});

  final int done;
  final int total;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'g5.today.mission.ringA11y'.tr(
        namedArgs: {'done': '$done', 'total': '$total'},
      ),
      child: ExcludeSemantics(
        child: SizedBox.square(
          dimension: 84,
          child: CustomPaint(
            painter: _RingPainter(total == 0 ? 0 : done / total),
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    '$done/$total',
                    style: GText.display(20).copyWith(height: 1.1),
                  ),
                  Text(
                    'g5.today.mission.ringUnit'.tr(),
                    style: GText.onest(
                      11,
                      weight: FontWeight.w600,
                      color: GColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  const _RingPainter(this.progress);

  final double progress;

  static const _stroke = 8.0;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = (Offset.zero & size).deflate(_stroke / 2 + 3);
    canvas.drawArc(
      rect,
      0,
      math.pi * 2,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = _stroke
        ..color = const Color(0x14FFFFFF),
    );
    if (progress <= 0) return;
    canvas.drawArc(
      rect,
      -math.pi / 2,
      math.pi * 2 * progress.clamp(0, 1),
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = _stroke
        ..strokeCap = StrokeCap.round
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [GColors.sky, Color(0xFF3B6BFF)],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.progress != progress;
}

/// Birinchi kirish: fanlar hali tanlanmagan — «Bugungi 15 daqiqa» taklifi.
class _SetupMission extends StatelessWidget {
  const _SetupMission();

  @override
  Widget build(BuildContext context) {
    return GGlass(
      kind: GGlassKind.feat,
      radius: 28,
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const GTile(icon: GIcons.sparkle, hue: GHue.sky, size: 48),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  'g5.today.mission.setupTitle'.tr(),
                  style: GText.display(19),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text('g5.today.mission.setupBody'.tr(), style: GText.body),
          const SizedBox(height: 14),
          GButton(
            label: 'g5.today.mission.setupCta'.tr(),
            trailingIcon: GIcons.arrowRight,
            size: GButtonSize.md,
            onPressed: () => GrowthLinks.learningSetup(context),
          ),
        ],
      ),
    );
  }
}

class _LoadingMission extends StatelessWidget {
  const _LoadingMission();

  @override
  Widget build(BuildContext context) {
    return GGlass(
      kind: GGlassKind.feat,
      radius: 28,
      child: SizedBox(
        height: 120,
        child: Center(
          child: Semantics(
            liveRegion: true,
            child: Text('g5.common.loading'.tr(), style: GText.caption),
          ),
        ),
      ),
    );
  }
}

class _ErrorMission extends StatelessWidget {
  const _ErrorMission({required this.onRetry});

  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return GNote(
      text: 'g5.today.mission.error'.tr(),
      kind: GNoteKind.warn,
      icon: GIcons.wifiSlash,
      action: GLink(label: 'g5.common.retry'.tr(), onPressed: onRetry),
    );
  }
}
