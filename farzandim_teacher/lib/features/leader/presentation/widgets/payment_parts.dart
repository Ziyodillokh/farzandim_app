// To'lovlar (D16) qismlari: oy holati kartasi va oila qatori. Summa yo'q — platforma to'lov qabul qilmaydi va qarz
// hisoblamaydi (TZ 4.5): faqat maktab tasdiqlagan eslatma sanalari va ularning soni. Halqa — eslatma sanasi o'tmagan
// oilalar ulushi («muddatida»), «to'ladi» / «qarzdor» emas.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show avatarHue, initialsOf;
import 'package:flutter/material.dart';

/// Oy holati: eslatma jadvalidagi oilalar va holatlar soni, eng yaqin eslatma kuni.
class PaymentSummaryCard extends StatelessWidget {
  const PaymentSummaryCard({required this.summary, super.key});

  final PaymentSummary summary;

  @override
  Widget build(BuildContext context) {
    final nearest = summary.nearestDate;
    final share = onTimeShare(summary);
    return GGlass(
      key: const Key('payments.summary'),
      kind: GGlassKind.feat,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (share == null)
            _FamiliesHeader(families: summary.families)
          else
            _OnTimeHeader(summary: summary, share: share),
          const SizedBox(height: 14),
          _StatGrid(
            columns: usesLargeText(context) ? 1 : 2,
            children: [
              _Stat(
                key: const Key('payments.stat.overdue'),
                count: summary.overdue,
                label: "Sanasi o'tgan",
                hue: GHue.orange,
              ),
              _Stat(
                key: const Key('payments.stat.dueSoon'),
                count: summary.dueSoon,
                label: 'Yaqin ${summary.dueSoonDays} kunda',
                hue: GHue.blue,
              ),
              _Stat(
                key: const Key('payments.stat.prepaid'),
                count: summary.prepaid,
                label: "Oldindan to'lagan",
                hue: GHue.green,
              ),
              _Stat(
                key: const Key('payments.stat.paused'),
                count: summary.paused,
                label: "To'xtatilgan",
                hue: GHue.slate,
              ),
            ],
          ),
          // Halqa yonida eng yaqin eslatma allaqachon yozilgan.
          if (share == null) ...[
            const SizedBox(height: 12),
            Text(
              nearest == null ? "Yaqin kunlarda eslatma yo'q" : 'Eng yaqin eslatma: ${dayMonthText(nearest)}',
              key: const Key('payments.nearest'),
              style: GText.onest(14, weight: FontWeight.w600, color: GColors.textBody),
            ),
          ],
          const SizedBox(height: 12),
          Text(
            "Parvoz to'lov qabul qilmaydi va qarz hisoblamaydi — faqat maktab tasdiqlagan eslatma sanalari.",
            key: const Key('payments.note'),
            style: GText.meta,
          ),
        ],
      ),
    );
  }
}

/// Jadvalda oila yo'q: oilalar soni (halqa ma'nosiz).
class _FamiliesHeader extends StatelessWidget {
  const _FamiliesHeader({required this.families});

  final int families;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      const GTile(icon: GIcons.coins, hue: GHue.gold),
      const SizedBox(width: 12),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                '$families oila',
                key: const Key('payments.families'),
                maxLines: 1,
                softWrap: false,
                style: GText.display(22),
              ),
            ),
            Text("To'lov eslatmasi jadvalida", style: GText.caption),
          ],
        ),
      ),
    ],
  );
}

/// Halqa: eslatma sanasi o'tmagan oilalar ulushi; yonida «531 / 648 oila muddatida» va «117 sanasi o'tgan · eslatma …».
/// Katta shriftda matn halqa ostiga tushadi — bo'linmas «531 / 648 oila» to'liq kenglikda sig'adi.
class _OnTimeHeader extends StatelessWidget {
  const _OnTimeHeader({required this.summary, required this.share});

  final PaymentSummary summary;
  final int share;

  static const double _ring = 64;
  static const _colors = [Color(0xFF10B981), Color(0xFF34D399)];

  @override
  Widget build(BuildContext context) {
    final ring = Semantics(
      label: '$share foiz oila muddatida',
      child: ExcludeSemantics(
        child: SizedBox.square(
          dimension: _ring,
          child: CustomPaint(
            painter: GProgressRingPainter(share / 100, stroke: 6, colors: _colors),
            child: Padding(
              padding: const EdgeInsets.all(15),
              // Foiz halqa ichida: shrift kattalashsa — kichrayadi, qatorga bo'linmaydi.
              child: FittedBox(
                child: Text('$share%', key: const Key('payments.ring.rate'), style: GText.display(16)),
              ),
            ),
          ),
        ),
      ),
    );
    final lines = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(onTimeLine(summary), key: const Key('payments.onTime'), style: GText.itemTitle),
        const SizedBox(height: 3),
        Text(overdueLine(summary), key: const Key('payments.overdueLine'), style: GText.caption),
      ],
    );
    return MergeSemantics(
      child: usesLargeText(context)
          ? Column(
              key: const Key('payments.ring'),
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [ring, const SizedBox(height: 12), lines],
            )
          : Row(
              key: const Key('payments.ring'),
              children: [
                ring,
                const SizedBox(width: 16),
                Expanded(child: lines),
              ],
            ),
    );
  }
}

/// Holat kataklari kenglik bo'yicha teng ustunlarda (katta shriftda — bitta ustun): o'ngda bo'sh joy qolmaydi.
class _StatGrid extends StatelessWidget {
  const _StatGrid({required this.columns, required this.children});

  static const double _gap = 8;

  final int columns;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = (constraints.maxWidth - _gap * (columns - 1)) / columns;
      return Wrap(
        spacing: _gap,
        runSpacing: _gap,
        children: [for (final child in children) SizedBox(width: width, child: child)],
      );
    },
  );
}

class _Stat extends StatelessWidget {
  const _Stat({required this.count, required this.label, required this.hue, super.key});

  final int count;
  final String label;
  final GHue hue;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    decoration: BoxDecoration(
      color: const Color(0x0AFFFFFF),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0x14FFFFFF)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('$count', maxLines: 1, softWrap: false, style: GText.display(18).copyWith(color: hue.icon)),
        Text(label, style: GText.meta),
      ],
    ),
  );
}

/// Oila qatori: ota-ona (bir qator), farzandlar, keyingi eslatma; o'ngda (katta shriftda — ostida) holat belgisi.
class PaymentFamilyRow extends StatelessWidget {
  const PaymentFamilyRow({required this.family, super.key});

  final PaymentFamily family;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final status = familyStatus(family);
    final chip = GChip(label: status.label, kind: status.kind);
    final children = childrenText(family.children);
    final initials = initialsOf(family.guardianName);
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            MediaQuery.withNoTextScaling(
              child: GAvatar(
                initials: initials.isEmpty ? '•' : initials,
                hue: avatarHue(family.guardianName),
                size: 40,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  WordSafeText(guardianTitle(family.guardianName), style: GText.itemTitle, maxLines: large ? 2 : 1),
                  if (children.isNotEmpty)
                    Text(children, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
                  Text(
                    family.paused ? "Eslatma to'xtatilgan" : 'Keyingi eslatma: ${dayMonthText(family.nextDate)}',
                    style: GText.meta,
                  ),
                  if (family.openVerifications > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        'Javob kutayotgan chek bor',
                        style: GText.onest(13, weight: FontWeight.w600, color: GColors.warning),
                      ),
                    ),
                  if (large) ...[const SizedBox(height: 6), chip],
                ],
              ),
            ),
            if (!large) ...[const SizedBox(width: 8), chip],
          ],
        ),
      ),
    );
  }
}
