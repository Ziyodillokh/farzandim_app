// Chek kartasi (dizayn D16): ota-ona, farzandlar, xabar, chek rasmi, bog'liq eslatma, maktab javobi va (direktorga)
// «Yopish» / «Javob berish». Javob varag'i — matn va ixtiyoriy «eslatmani N oyga surish» (to'lov tasdig'i); yopish —
// tasdiq varag'i. Summa yo'q — server bermaydi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart' show tashkentMoment;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/announce_parts.dart' show AnnounceSwitchRow;
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show avatarHue, initialsOf;
import 'package:flutter/material.dart';

/// Javob matni chegarasi (backend `MESSAGE_BODY_MAX`).
const int verificationAnswerMax = 1000;

/// Kartadagi amal holati: ketmoqda, xato (qayta urinish mumkinmi).
typedef VerificationCardState = ({bool busy, String? error, bool canRetry});

class VerificationCard extends StatelessWidget {
  const VerificationCard({
    required this.verification,
    required this.canManage,
    required this.state,
    required this.onAnswer,
    required this.onClose,
    required this.onRetry,
    required this.onReceipt,
    super.key,
  });

  final PaymentVerification verification;

  /// Javob va yopish — faqat direktor (`payments.manage`); admin faqat ko'radi.
  final bool canManage;
  final VerificationCardState state;
  final VoidCallback onAnswer;
  final VoidCallback onClose;
  final VoidCallback onRetry;
  final VoidCallback onReceipt;

  @override
  Widget build(BuildContext context) {
    final v = verification;
    final now = DateTime.now();
    final large = usesLargeText(context);
    final children = childrenText(v.children);
    final chip = GChip(label: verificationStatusLabel(v.status), kind: verificationChipKind(v.status));
    return GGlass(
      key: Key('verification.${v.id}'),
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              MediaQuery.withNoTextScaling(
                child: GAvatar(
                  initials: _initials(v.guardianName),
                  hue: avatarHue(v.guardianName),
                  size: 40,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Egasi qoidasi: ism bitta qatorda (katta shriftda — ikki), so'z o'rtasidan uzilmaydi.
                    WordSafeText(guardianTitle(v.guardianName), style: GText.itemTitle, maxLines: large ? 2 : 1),
                    if (children.isNotEmpty)
                      Text(children, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
                  ],
                ),
              ),
              if (!large) ...[const SizedBox(width: 8), chip],
            ],
          ),
          if (large) ...[const SizedBox(height: 8), Align(alignment: Alignment.centerLeft, child: chip)],
          if (v.message.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(v.message, key: Key('verification.${v.id}.message'), style: GText.body),
          ],
          const SizedBox(height: 6),
          Text('Yuborildi: ${tashkentMoment(v.createdAt, now)}', style: GText.meta),
          if (v.hasReceipt) ...[
            const SizedBox(height: 12),
            _ReceiptTile(key: Key('verification.${v.id}.receipt'), onTap: onReceipt),
          ],
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 2),
                child: GIcon(GIcons.calendarDots, size: 16, color: GColors.textMuted),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  reminderLine(nextDate: v.nextDate, prepaidMonths: v.prepaidMonths, paused: v.paused),
                  style: GText.caption,
                ),
              ),
            ],
          ),
          if (v.answer case final answer?) ...[
            const SizedBox(height: 12),
            _AnswerBlock(key: Key('verification.${v.id}.answer'), text: answer, by: answeredByLine(v, now)),
          ],
          if (state.error case final error?) ...[
            const SizedBox(height: 12),
            GNote(
              key: Key('verification.${v.id}.error'),
              kind: GNoteKind.warn,
              text: error,
              action: state.canRetry && !state.busy
                  ? Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: GLink(
                        key: Key('verification.${v.id}.retry'),
                        label: 'Qayta urinish',
                        icon: GIcons.arrowCounterClockwise,
                        onPressed: onRetry,
                      ),
                    )
                  : null,
            ),
          ],
          if (canManage && v.canAnswer) ...[
            const SizedBox(height: 14),
            _Actions(id: v.id, busy: state.busy, large: large, onAnswer: onAnswer, onClose: onClose),
          ],
        ],
      ),
    );
  }

  static String _initials(String name) {
    final initials = initialsOf(name);
    return initials.isEmpty ? '•' : initials;
  }
}

class _ReceiptTile extends StatelessWidget {
  const _ReceiptTile({required this.onTap, super.key});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    semanticLabel: "Chek rasmini ko'rish",
    child: Container(
      constraints: const BoxConstraints(minHeight: 60),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0x09FFFFFF),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0x14FFFFFF)),
      ),
      child: Row(
        children: [
          GIcon(GIcons.imageSquare, size: 26, color: GHue.slate.icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Chek rasmi', style: GText.onest(14, weight: FontWeight.w600)),
                Text("Ko'rish uchun bosing", style: GText.meta),
              ],
            ),
          ),
          const GIcon(GIcons.caretRight, size: 18, color: GColors.chevron, secondaryOpacity: 0),
        ],
      ),
    ),
  );
}

class _AnswerBlock extends StatelessWidget {
  const _AnswerBlock({required this.text, required this.by, super.key});

  final String text;
  final String by;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
    decoration: BoxDecoration(
      color: const Color(0x144F86FF),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0x2E96B9FF)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('MAKTAB JAVOBI', style: GText.label.copyWith(color: GColors.link)),
        const SizedBox(height: 4),
        Text(text, style: GText.body),
        if (by.isNotEmpty) ...[const SizedBox(height: 4), Text(by, style: GText.meta)],
      ],
    ),
  );
}

class _Actions extends StatelessWidget {
  const _Actions({
    required this.id,
    required this.busy,
    required this.large,
    required this.onAnswer,
    required this.onClose,
  });

  final String id;
  final bool busy;
  final bool large;
  final VoidCallback onAnswer;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final close = GButton(
      key: Key('verification.$id.close'),
      label: 'Yopish',
      kind: GButtonKind.ghost,
      size: GButtonSize.md,
      onPressed: busy ? null : onClose,
    );
    final answer = GButton(
      key: Key('verification.$id.answerButton'),
      label: 'Javob berish',
      icon: GIcons.checkCircle,
      size: GButtonSize.md,
      loading: busy,
      onPressed: busy ? null : onAnswer,
    );
    if (large) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [answer, const SizedBox(height: 10), close],
      );
    }
    return Row(
      children: [
        Expanded(child: close),
        const SizedBox(width: 10),
        Expanded(flex: 7, child: answer),
      ],
    );
  }
}

// ─── Javob varag'i ───────────────────────────────────────────────────

/// Eslatma necha oyga suriladi (to'lov tasdig'i bilan).
const int _maxShiftMonths = 12;

/// `YYYY-MM-DD` ga [months] oy qo'shadi (oy oxiri — o'sha oyning oxirgi kuni).
String addMonthsToDay(String dayKey, int months) {
  final parts = dayKey.split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((part) => part == null)) return dayKey;
  final monthIndex = parts[1]! - 1 + months;
  final year = parts[0]! + monthIndex ~/ 12;
  final month = monthIndex % 12 + 1;
  final lastDay = DateTime.utc(year, month + 1, 0).day;
  final day = parts[2]! > lastDay ? lastDay : parts[2]!;
  String two(int value) => value.toString().padLeft(2, '0');
  return '${year.toString().padLeft(4, '0')}-${two(month)}-${two(day)}';
}

/// Direktor javobi: matn (ota-onaga boradi) va ixtiyoriy «eslatmani N oyga surish». Natija — [VerificationAnswer].
class VerificationAnswerSheet extends StatefulWidget {
  const VerificationAnswerSheet({required this.verification, super.key, this.initial});

  final PaymentVerification verification;

  /// Avvalgi (yuborilmagan) javob — qayta ochilganda forma o'shani ko'rsatadi.
  final VerificationAnswer? initial;

  @override
  State<VerificationAnswerSheet> createState() => _VerificationAnswerSheetState();
}

class _VerificationAnswerSheetState extends State<VerificationAnswerSheet> {
  late final TextEditingController _text = TextEditingController(text: widget.initial?.text ?? '');
  late bool _shift = widget.initial?.newDate != null;
  late int _months = _initialMonths();
  bool _showErrors = false;

  int _initialMonths() {
    final initial = widget.initial?.newDate;
    if (initial == null) return 1;
    for (var months = 1; months <= _maxShiftMonths; months++) {
      if (addMonthsToDay(widget.verification.nextDate, months) == initial) return months;
    }
    return 1;
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  String get _newDate => addMonthsToDay(widget.verification.nextDate, _months);

  void _submit() {
    final text = _text.text.trim();
    if (text.isEmpty) {
      setState(() => _showErrors = true);
      return;
    }
    Navigator.of(context).pop(VerificationAnswer(text: text, newDate: _shift ? _newDate : null));
  }

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('verification.answerSheet'),
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Ota-onaga javob', style: GText.h2),
      const SizedBox(height: 4),
      Text(guardianTitle(widget.verification.guardianName), style: GText.caption, maxLines: 2),
      const SizedBox(height: 16),
      GTextField(
        key: const Key('verification.answerText'),
        label: 'Javob matni',
        hint: "Masalan: Tekshirdik, to'lovingiz tasdiqlandi.",
        controller: _text,
        multiline: true,
        maxLength: verificationAnswerMax,
        error: _showErrors && _text.text.trim().isEmpty ? 'Javob matnini yozing' : null,
        textCapitalization: TextCapitalization.sentences,
        onChanged: (_) => setState(() {}),
      ),
      const SizedBox(height: 6),
      Text('Javob ota-onaga Parvoz Parents ilovasi orqali boradi.', style: GText.meta),
      const SizedBox(height: 8),
      AnnounceSwitchRow(
        key: const Key('verification.shift'),
        icon: GIcons.calendarCheck,
        hue: GHue.green,
        title: "Eslatma sanasini ham o'zgartirish",
        subtitle: "To'lov tasdiqlansa — keyingi eslatma suriladi",
        value: _shift,
        onChanged: (value) => setState(() => _shift = value),
      ),
      if (_shift) ...[
        const SizedBox(height: 8),
        Wrap(
          spacing: 12,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            GStepper(
              key: const Key('verification.months'),
              value: _months,
              min: 1,
              max: _maxShiftMonths,
              unit: 'oy',
              decreaseLabel: 'Bir oy kam',
              increaseLabel: "Bir oy ko'p",
              onChanged: (value) => setState(() => _months = value),
            ),
            Text(
              'Yangi sana: ${dayMonthText(_newDate)}',
              key: const Key('verification.newDate'),
              style: GText.onest(14, weight: FontWeight.w600, color: GColors.textBody),
            ),
          ],
        ),
      ],
      const SizedBox(height: 18),
      GButton(
        key: const Key('verification.send'),
        label: 'Javobni yuborish',
        icon: GIcons.paperPlaneRight,
        onPressed: _submit,
      ),
      const SizedBox(height: 10),
      GButton(
        key: const Key('verification.cancel'),
        label: 'Bekor qilish',
        kind: GButtonKind.ghost,
        size: GButtonSize.second,
        onPressed: () => Navigator.of(context).pop(),
      ),
    ],
  );
}

/// Yopishni tasdiqlash: yopilgan chekka javob berib bo'lmaydi.
class VerificationCloseSheet extends StatelessWidget {
  const VerificationCloseSheet({required this.guardianName, super.key});

  final String guardianName;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('verification.closeSheet'),
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Chekni yopasizmi?', style: GText.h2),
      const SizedBox(height: 8),
      Text(
        "${guardianTitle(guardianName)} yuborgan chek yopiladi. Yopilgan chekka javob berib bo'lmaydi.",
        style: GText.caption,
      ),
      const SizedBox(height: 20),
      GButton(
        key: const Key('verification.closeConfirm'),
        label: 'Yopish',
        icon: GIcons.check,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 10),
      GButton(
        key: const Key('verification.closeCancel'),
        label: 'Bekor qilish',
        kind: GButtonKind.ghost,
        size: GButtonSize.second,
        onPressed: () => Navigator.of(context).pop(false),
      ),
    ],
  );
}
