// «To'lovlar» (TZ U60, dizayn D16): oy holati (joriy oy; eslatma sanasi o'tmagan oilalar halqasi va ko'rsatkichlar), ota-ona
// yuborgan cheklar va oilalar.
// Ko'rish — direktor va admin; javob va yopish — faqat direktor (server tekshiradi, admin uchun tugmalar yo'q).
// Javob / yopish: varaq → PIN / barmoq izi (TZ U62) → server, `Idempotency-Key` bilan: bitta amal uchun bitta kalit,
// tarmoq xatosidan keyin qayta urinishda o'shasi; server kalit bo'yicha saqlaydigan xatodan (400, 404, 409, 422) keyin —
// yangisi. Summa yo'q — server bermaydi (platforma to'lov qabul qilmaydi).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/leader_manage_providers.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show needsNewSubmissionKey;
import 'package:farzandim_teacher/features/leader/data/leader_payments_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart' show isDirectorRole;
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/receipt_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_segments.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_top_bar.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/payment_parts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/verification_parts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum _PaymentsTab { checks, families }

enum _Action { answer, close }

/// Bitta amal (javob yoki yopish) va uning kaliti — tarmoq xatosidan keyin o'sha kalit bilan qayta yuboriladi.
typedef _Submission = ({_Action action, VerificationAnswer? answer, String key});

class LeaderPaymentsPage extends ConsumerStatefulWidget {
  const LeaderPaymentsPage({super.key});

  @override
  ConsumerState<LeaderPaymentsPage> createState() => _LeaderPaymentsPageState();
}

class _LeaderPaymentsPageState extends ConsumerState<LeaderPaymentsPage> {
  _PaymentsTab _tab = _PaymentsTab.checks;
  VerificationStatus? _status = VerificationStatus.open;
  PaymentFilter _filter = PaymentFilter.all;
  String? _moreError;

  final Map<String, _Submission> _submissions = {};
  final Map<String, String> _errors = {};
  final Set<String> _busy = {};

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderManage);

  void _refreshAll() {
    ref
      ..invalidate(paymentSummaryProvider)
      ..invalidate(verificationListProvider)
      ..invalidate(familyListProvider);
  }

  Future<void> _refresh() async {
    setState(() => _moreError = null);
    _refreshAll();
    try {
      await ref.read(paymentSummaryProvider.future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _loadMore(Future<void> Function() load) async {
    setState(() => _moreError = null);
    try {
      await load();
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _moreError = failureText(failure));
    }
  }

  /// O'sha amal (va o'sha javob) — o'sha kalit; boshqasi — yangi kalit.
  _Submission _submissionFor(String id, _Action action, VerificationAnswer? answer) {
    final current = _submissions[id];
    if (current != null && current.action == action && current.answer == answer) return current;
    final next = (action: action, answer: answer, key: LeaderPaymentsRepository.newSubmissionKey());
    _submissions[id] = next;
    return next;
  }

  Future<void> _answer(PaymentVerification verification) async {
    final previous = _submissions[verification.id];
    final answer = await showGSheet<VerificationAnswer>(
      context,
      builder: (_) => VerificationAnswerSheet(
        verification: verification,
        initial: previous?.action == _Action.answer ? previous?.answer : null,
      ),
    );
    if (answer == null || !mounted) return;
    await _submit(verification.id, _submissionFor(verification.id, _Action.answer, answer));
  }

  Future<void> _closeVerification(PaymentVerification verification) async {
    final confirmed = await showGSheet<bool>(
      context,
      builder: (_) => VerificationCloseSheet(guardianName: verification.guardianName),
    );
    if (confirmed != true || !mounted) return;
    await _submit(verification.id, _submissionFor(verification.id, _Action.close, null));
  }

  Future<void> _retry(String id) async {
    final submission = _submissions[id];
    if (submission != null) await _submit(id, submission);
  }

  Future<void> _submit(String id, _Submission submission) async {
    if (_busy.contains(id)) return;
    final repository = ref.read(leaderPaymentsRepositoryProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy.add(id);
      _errors.remove(id);
    });
    try {
      final answer = submission.answer;
      if (submission.action == _Action.answer && answer != null) {
        await repository.answer(id, answer, submissionKey: submission.key);
      } else {
        await repository.close(id, submissionKey: submission.key);
      }
      _submissions.remove(id);
      _refreshAll();
      messenger.showSnackBar(
        SnackBar(content: Text(submission.action == _Action.answer ? 'Javob yuborildi.' : 'Chek yopildi.')),
      );
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi; javob va kalit o'z holicha qoladi.
    } on ApiFailure catch (failure) {
      if (needsNewSubmissionKey(failure)) _submissions.remove(id);
      // Holat serverda o'zgargan (yopilgan, topilmadi) yoki natija noma'lum — ro'yxat serverdagi holatga tenglashadi.
      final stale = failure is RequestFailure && const {404, 409}.contains(failure.statusCode);
      if (stale || verificationOutcomeUnknown(failure)) _refreshAll();
      if (mounted) setState(() => _errors[id] = verificationFailureText(failure, failureText));
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final summary = ref.watch(paymentSummaryProvider);
    final open = summary.valueOrNull?.openVerifications ?? 0;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: ManageTopBar(
          title: "To'lovlar",
          onBack: _close,
          action: GChip(
            key: const Key('payments.month'),
            label: monthTitle(DateTime.now()),
            icon: GIcons.calendarBlank,
          ),
        ),
        children: [
          ..._summary(summary),
          LeaderSegments<_PaymentsTab>(
            key: const Key('payments.tabs'),
            options: _PaymentsTab.values,
            selected: _tab,
            onChanged: (tab) => setState(() {
              _tab = tab;
              _moreError = null;
            }),
            labelOf: (tab) => switch (tab) {
              _PaymentsTab.checks => open > 0 ? 'Cheklar · $open' : 'Cheklar',
              _PaymentsTab.families => 'Oilalar',
            },
            keyOf: (tab) => tab.name,
          ),
          ...switch (_tab) {
            _PaymentsTab.checks => _checks(),
            _PaymentsTab.families => _families(summary.valueOrNull),
          },
        ],
      ),
    );
  }

  List<Widget> _summary(AsyncValue<PaymentSummary> summary) {
    final data = summary.valueOrNull;
    if (data != null) return [PaymentSummaryCard(summary: data)];
    final error = summary.hasError && !summary.isLoading ? summary.error : null;
    if (error != null) {
      return [
        GNote(
          key: const Key('payments.summary.error'),
          kind: GNoteKind.warn,
          text: error is ApiFailure ? failureText(error) : "Oy holatini yuklab bo'lmadi.",
          action: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: GLink(
              key: const Key('payments.summary.retry'),
              label: 'Qayta urinish',
              icon: GIcons.arrowCounterClockwise,
              onPressed: () => ref.invalidate(paymentSummaryProvider),
            ),
          ),
        ),
      ];
    }
    return const [LeaderLoading()];
  }

  List<Widget> _checks() {
    final canManage = isDirectorRole(ref.watch(staffMeProvider).valueOrNull?.role);
    final list = ref.watch(verificationListProvider(_status));
    return [
      LeaderFilterChips<VerificationStatus?>(
        key: const Key('payments.status'),
        options: const [VerificationStatus.open, VerificationStatus.answered, VerificationStatus.closed, null],
        selected: _status,
        onChanged: (status) => setState(() {
          _status = status;
          _moreError = null;
        }),
        labelOf: verificationFilterLabel,
        keyOf: (status) => status?.name ?? 'all',
      ),
      if (!canManage)
        const GNote(
          key: Key('payments.directorOnly'),
          kind: GNoteKind.plain,
          icon: GIcons.lockSimple,
          text: "Chekka javob berish va yopish — faqat direktor. Siz ro'yxatni ko'rasiz.",
        ),
      ...leaderListChildren(
        list,
        keyPrefix: 'verifications',
        errorText: "Cheklarni yuklab bo'lmadi.",
        onRetry: () => ref.invalidate(verificationListProvider(_status)),
        content: (page) => [
          if (page.items.isEmpty)
            GNote(
              key: const Key('verifications.empty'),
              kind: GNoteKind.plain,
              icon: GIcons.imageSquare,
              text: _status == VerificationStatus.open
                  ? "Javob kutayotgan chek yo'q. Ota-ona Parvoz Parents'dan «To'ladim, tekshiring» yuborganda shu "
                        "yerda ko'rinadi."
                  : "Bu bo'limda chek yo'q.",
            ),
          for (final item in page.items)
            VerificationCard(
              verification: item,
              canManage: canManage,
              state: (
                busy: _busy.contains(item.id),
                error: _errors[item.id],
                canRetry: _submissions.containsKey(item.id),
              ),
              onAnswer: () => _answer(item),
              onClose: () => _closeVerification(item),
              onRetry: () => _retry(item.id),
              onReceipt: () => openReceipt(context, verificationId: item.id, guardianName: item.guardianName),
            ),
          if (page.hasMore)
            LeaderMoreButton(
              key: const Key('verifications.more'),
              loading: page.isLoadingMore,
              error: _moreError,
              onPressed: () => _loadMore(ref.read(verificationListProvider(_status).notifier).loadMore),
            ),
        ],
      ),
    ];
  }

  List<Widget> _families(PaymentSummary? summary) {
    final list = ref.watch(familyListProvider(_filter));
    return [
      LeaderFilterChips<PaymentFilter>(
        key: const Key('payments.filter'),
        options: PaymentFilter.values,
        selected: _filter,
        onChanged: (filter) => setState(() {
          _filter = filter;
          _moreError = null;
        }),
        labelOf: (filter) =>
            summary == null ? filterLabel(filter) : '${filterLabel(filter)} · ${summary.countOf(filter)}',
        keyOf: (filter) => filter.name,
      ),
      ...leaderListChildren(
        list,
        keyPrefix: 'families',
        errorText: "Oilalar ro'yxatini yuklab bo'lmadi.",
        onRetry: () => ref.invalidate(familyListProvider(_filter)),
        content: (page) => [
          if (page.items.isEmpty)
            GNote(
              key: const Key('families.empty'),
              kind: GNoteKind.plain,
              icon: GIcons.users,
              text: _filter == PaymentFilter.all
                  ? "To'lov eslatmasi hali kiritilmagan — Maktab panelidagi «To'lov eslatmalari» bo'limida qo'shiladi."
                  : "Bu filtr bo'yicha oila yo'q.",
            )
          else
            GList(
              key: const Key('families.list'),
              children: [
                for (final family in page.items) PaymentFamilyRow(key: Key('family.${family.id}'), family: family),
              ],
            ),
          if (page.hasMore)
            LeaderMoreButton(
              key: const Key('families.more'),
              loading: page.isLoadingMore,
              error: _moreError,
              onPressed: () => _loadMore(ref.read(familyListProvider(_filter).notifier).loadMore),
            ),
        ],
      ),
    ];
  }
}
