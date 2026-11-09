// ─────────────────────────────────────────────────────────────────────
// VerificationSheet — "To'laganman, tekshiring" (to'lov tekshiruvi so'rovi)
// ─────────────────────────────────────────────────────────────────────
//
// Tuzilgan shakl: to'lov usuli (Click, Payme, ...), qaysi oy(lar) uchun,
// chek / tranzaksiya raqami va ixtiyoriy izoh. Maktabga boradigan matn
// shulardan yig'iladi va oldindan ko'rsatiladi (≤ 500 belgi). Maktab
// tekshirib javob beradi (push `SCHOOL_VERIFICATION_ANSWERED`). Bitta
// eslatmada bitta ochiq so'rov — 409 bo'lsa xato varaq ichida.

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim/features/school/data/models/school_payment.dart';
import 'package:farzandim/features/school/presentation/payment_view_models.dart';
import 'package:farzandim/features/school/presentation/providers/school_payment_providers.dart';
import 'package:farzandim/features/school/presentation/school_form_rules.dart';
import 'package:farzandim/features/school/presentation/school_format.dart';
import 'package:farzandim/features/school/presentation/widgets/school_form_fields.dart';
import 'package:farzandim/features/school/presentation/widgets/school_kit.dart';
import 'package:farzandim/features/school/presentation/widgets/school_sheet.dart';
import 'package:farzandim/shared/widgets/app_toast.dart';
import 'package:farzandim/shared/widgets/parvoz_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:solar_icons/solar_icons.dart';

/// To'lov usullari (`school.payments.methods.<key>`).
const List<String> kPaymentMethods = [
  'click',
  'payme',
  'uzum',
  'card',
  'cash',
  'transfer',
];

/// Varaqni ochadi. `true` — so'rov maktabga yuborildi.
Future<bool> showVerificationSheet(
  BuildContext context, {
  required SchoolPaymentReminder reminder,
}) async {
  final sent = await showSchoolSheet<bool>(
    context,
    builder: (_) => _VerificationSheet(reminder: reminder),
  );
  return sent ?? false;
}

class _VerificationSheet extends ConsumerStatefulWidget {
  const _VerificationSheet({required this.reminder});

  final SchoolPaymentReminder reminder;

  @override
  ConsumerState<_VerificationSheet> createState() => _VerificationSheetState();
}

class _VerificationSheetState extends ConsumerState<_VerificationSheet> {
  final _receipt = TextEditingController();
  final _note = TextEditingController();
  String? _method;
  final Set<int> _months = {};
  bool _sending = false;
  String? _error;

  /// Tanlov uchun oylar: oldingi, joriy va keyingi (to'lov sanasi oyi).
  late final List<DateTime> _monthOptions = () {
    final base = widget.reminder.nextDay ?? DateTime.now();
    return [
      for (final shift in [-1, 0, 1]) DateTime(base.year, base.month + shift),
    ];
  }();

  @override
  void initState() {
    super.initState();
    final base = widget.reminder.nextDay ?? DateTime.now();
    _months.add(DateTime(base.year, base.month).millisecondsSinceEpoch);
  }

  @override
  void dispose() {
    _receipt.dispose();
    _note.dispose();
    super.dispose();
  }

  String _monthName(DateTime m) => 'leaderboard.months.${m.month}'.tr();

  String get _message {
    final months = [
      for (final m in _monthOptions)
        if (_months.contains(m.millisecondsSinceEpoch)) _monthName(m),
    ];
    final method = _method;
    return composeVerificationMessage(
      labels: (
        method: 'school.payments.composed.method'.tr(),
        months: 'school.payments.composed.months'.tr(),
        receipt: 'school.payments.composed.receipt'.tr(),
      ),
      method: method == null ? null : 'school.payments.methods.$method'.tr(),
      months: months,
      receipt: _receipt.text,
      note: _note.text,
    );
  }

  /// Usul yoki izoh bo'lishi shart (faqat oy — maktabga yetarli emas).
  bool get _canSubmit =>
      (_method != null || _note.text.trim().isNotEmpty) &&
      canSubmitVerification(_message);

  void _edited([String _ = '']) => setState(() => _error = null);

  Future<void> _submit() async {
    if (_sending || !_canSubmit) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _sending = true;
      _error = null;
    });
    final result = await ref
        .read(paymentActionsProvider.notifier)
        .requestVerification(
          paymentReminderId: widget.reminder.id,
          message: _message,
        );
    if (!mounted) return;
    if (result.isSuccess) {
      AppToast.success(context, 'school.payments.verifySent'.tr());
      Navigator.of(context).pop(true);
      return;
    }
    setState(() {
      _sending = false;
      _error = result.error ?? 'errors.generic'.tr();
    });
  }

  @override
  Widget build(BuildContext context) {
    final reminder = widget.reminder;
    final error = _error;
    final message = _message;
    final subtitle = [
      if (reminder.schoolName.isNotEmpty) reminder.schoolName,
      if (reminder.nextDate.isNotEmpty)
        'school.payments.dateLine'.tr(
          namedArgs: {'date': formatSchoolDay(reminder.nextDate)},
        ),
    ].join(' · ');
    return SchoolSheetFrame(
      title: 'school.payments.verifyTitle'.tr(),
      subtitle: subtitle,
      children: [
        SchoolFieldLabel('school.payments.method'.tr()),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final key in kPaymentMethods)
              SkChip(
                label: 'school.payments.methods.$key'.tr(),
                selected: _method == key,
                onTap: _sending
                    ? () {}
                    : () => setState(() {
                        _method = _method == key ? null : key;
                        _error = null;
                      }),
              ),
          ],
        ),
        const SizedBox(height: 18),
        SchoolFieldLabel('school.payments.months'.tr()),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final m in _monthOptions)
              SkChip(
                label: _monthName(m),
                selected: _months.contains(m.millisecondsSinceEpoch),
                onTap: _sending
                    ? () {}
                    : () => setState(() {
                        final key = m.millisecondsSinceEpoch;
                        if (!_months.remove(key)) _months.add(key);
                      }),
              ),
          ],
        ),
        const SizedBox(height: 18),
        SchoolTextArea(
          label: 'school.payments.receipt'.tr(),
          hint: 'school.payments.receiptHint'.tr(),
          controller: _receipt,
          maxLength: 40,
          enabled: !_sending,
          onChanged: _edited,
        ),
        const SizedBox(height: 14),
        SchoolTextArea(
          label: 'school.payments.extra'.tr(),
          hint: 'school.payments.extraHint'.tr(),
          controller: _note,
          maxLength: 300,
          maxLines: 3,
          enabled: !_sending,
          onChanged: _edited,
        ),
        const SizedBox(height: 16),
        SchoolFieldLabel('school.payments.preview'.tr()),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: SK.blue.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: SK.blue.withValues(alpha: 0.25)),
          ),
          child: Text(
            message.isEmpty ? 'school.payments.verifyNeed'.tr() : message,
            style: skText(13.5, c: message.isEmpty ? SK.dim : SK.text),
          ),
        ),
        const SizedBox(height: 12),
        SchoolNote(
          icon: SolarIconsBold.infoCircle,
          text: 'school.payments.verifyNote'.tr(),
        ),
        if (error != null) ...[
          const SizedBox(height: 14),
          SchoolInlineError(message: error),
        ],
        const SizedBox(height: 20),
        ParvozPrimaryButton(
          label: 'school.payments.verifySubmit'.tr(),
          onPressed: _submit,
          enabled: _canSubmit,
          loading: _sending,
          showArrow: false,
        ),
        const SizedBox(height: 4),
        SchoolTextButton(
          label: 'common.cancel'.tr(),
          onTap: _sending ? null : () => Navigator.of(context).pop(false),
        ),
      ],
    );
  }
}
