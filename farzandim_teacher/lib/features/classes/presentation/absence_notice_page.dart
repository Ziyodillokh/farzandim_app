// «Sababli» arizasi (E24, TZ U35) — `/classes/absence-notices/:noticeId` (push bosilganda ham): o'quvchi va yuborgan
// vasiy, sabab va kunlar, ota-ona izohi («Faqat sinf rahbari ko'radi» — server izohni faqat shu sinf rahbariga beradi,
// boshqalarga `null`), «Ma'lumotnoma ko'rildi» (qog'oz — faqat belgi, rasm yo'q; bir marta yoqiladi, rad etilganga
// server `409`). Kutilayotgan ariza: «Tasdiqlash» — bir bosish, «Rad etish» — sabab bilan (varaq). Boshqa joyda
// (panelda) ko'rib chiqilgan bo'lsa (409) — sahifa joriy holatni ko'rsatadi va xabar beradi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notice_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notices_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/absence_reject_sheet.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/request_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class AbsenceNoticePage extends ConsumerStatefulWidget {
  const AbsenceNoticePage({required this.noticeId, super.key});

  final String noticeId;

  @override
  ConsumerState<AbsenceNoticePage> createState() => _AbsenceNoticePageState();
}

class _AbsenceNoticePageState extends ConsumerState<AbsenceNoticePage> {
  AbsenceNoticesController get _controller => ref.read(absenceNoticesControllerProvider.notifier);

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.absenceNotices);

  Future<void> _approve() async {
    final messenger = ScaffoldMessenger.of(context);
    final result = await _controller.decide(widget.noticeId, const AbsenceNoticeDecision.approve());
    _report(messenger, result, done: noticeConfirmedText);
  }

  Future<void> _reject(AbsenceNotice notice) async {
    final messenger = ScaffoldMessenger.of(context);
    final result = await showAbsenceRejectSheet(
      context,
      name: notice.studentName,
      submit: (reason) => _controller.decide(notice.id, AbsenceNoticeDecision.reject(reason)),
    );
    if (result != null) _report(messenger, result, done: noticeRejectedText);
  }

  Future<void> _markCertificate() async {
    final messenger = ScaffoldMessenger.of(context);
    final result = await _controller.markCertificateSeen(widget.noticeId);
    if (result case ActionStale(:final current) when current?.status == AbsenceNoticeStatus.rejected) {
      showClassMessage(messenger, noticeRejectedCertificateText);
      return;
    }
    _report(messenger, result);
  }

  static void _report(ScaffoldMessengerState messenger, ActionResult<AbsenceNotice> result, {String? done}) {
    final text = switch (result) {
      ActionDone() => done,
      ActionStale() => noticeStaleText,
      ActionFailed(:final failure) => failureText(failure),
      ActionOutsideWindow() => "Bu arizani telefonda ko'rib bo'lmaydi — Maktab panelida ko'ring.",
      ActionCancelled() || ActionSkipped() => null,
    };
    if (text != null) showClassMessage(messenger, text);
  }

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(absenceNoticesControllerProvider);
    final loaded = list.valueOrNull;
    final notice = loaded?.items.where((item) => item.id == widget.noticeId).firstOrNull;
    final busy = loaded?.isBusy(widget.noticeId) ?? false;
    final today = tashkentDayKey(ref.watch(attendanceClockProvider)());
    final large = usesLargeText(context);
    Future<void> refresh() => refreshAbsenceNotices(context, ref);

    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: refresh,
        top: GTopBar(
          title: 'Sababli arizasi',
          leading: GTopBar.back(label: 'Orqaga', onPressed: _close),
          actions: [
            if (notice != null && !large)
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 130),
                child: GChip(
                  key: const Key('notice.submitted'),
                  label: noticeSubmittedText(notice, today),
                  icon: GIcons.clock,
                ),
              ),
          ],
        ),
        dock: notice != null && notice.isPending
            ? ButtonPair(
                secondary: GButton(
                  key: const Key('notice.reject'),
                  label: 'Rad etish',
                  kind: GButtonKind.ghost,
                  onPressed: busy ? null : () => _reject(notice),
                ),
                primary: GButton(
                  key: const Key('notice.approve'),
                  label: 'Tasdiqlash',
                  icon: GIcons.checkCircle,
                  loading: busy,
                  onPressed: _approve,
                ),
              )
            : null,
        children: switch (list) {
          AsyncData() when notice != null => _content(notice, today: today, busy: busy, large: large),
          AsyncData() => const [GNote(key: Key('notice.missing'), kind: GNoteKind.warn, text: noticeMissingText)],
          AsyncError(:final error) when !list.isLoading => loadFailedChildren(
            'notice',
            error,
            fallback: "Arizani yuklab bo'lmadi. Qayta urinib ko'ring.",
            onRetry: refresh,
          ),
          _ => const [ClassLoading()],
        },
      ),
    );
  }

  List<Widget> _content(AbsenceNotice notice, {required String today, required bool busy, required bool large}) {
    final note = notice.note;
    final facts = [
      _FactTile(
        icon: notice.reason.icon,
        hue: notice.reason.hue,
        title: notice.reason.label,
        caption: 'Sabab',
      ),
      _FactTile(
        icon: GIcons.calendarBlank,
        hue: GHue.sky,
        title: noticeDaysTitle(notice, today),
        caption: noticeDaysCount(notice),
      ),
    ];
    return [
      _Ident(
        notice: notice,
        detail: large ? '${noticeSenderLine(notice)} · ${noticeSubmittedText(notice, today)}' : null,
      ),
      if (!notice.isPending)
        GNote(
          key: const Key('notice.decision'),
          kind: notice.status == AbsenceNoticeStatus.confirmed ? GNoteKind.ok : GNoteKind.sos,
          icon: notice.status.icon,
          text: noticeDecisionText(notice),
        ),
      if (large)
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [facts.first, const SizedBox(height: 10), facts.last],
        )
      else
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: facts.first),
            const SizedBox(width: 10),
            Expanded(child: facts.last),
          ],
        ),
      if (note != null && note.isNotEmpty) _NoteCard(note: note),
      _CertificateRow(
        notice: notice,
        onMark: !busy && !notice.certificateSeen && notice.status != AbsenceNoticeStatus.rejected
            ? _markCertificate
            : null,
      ),
      if (notice.isActive)
        Padding(
          key: const Key('notice.paused'),
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Row(
            children: [
              const GIcon(GIcons.bellSlash, size: 15, color: GColors.textFaint),
              const SizedBox(width: 6),
              Expanded(child: Text("«Kelmadi» xabari to'xtatilgan", style: GText.caption)),
            ],
          ),
        ),
    ];
  }
}

/// Avatar, ism va «6-B · Karimova Dilnoza yubordi».
class _Ident extends StatelessWidget {
  const _Ident({required this.notice, this.detail});

  final AbsenceNotice notice;

  /// Katta shriftda — yuborilgan vaqt ham shu qatorda (sarlavha belgisi o'rniga).
  final String? detail;

  @override
  Widget build(BuildContext context) {
    final lines = usesLargeText(context) ? 2 : 1;
    return MergeSemantics(
      child: Row(
        children: [
          ExcludeSemantics(
            child: MediaQuery.withNoTextScaling(
              child: GAvatar(
                initials: initialsOf(notice.studentName),
                hue: avatarHueOf(notice.studentId),
                size: 48,
              ),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                WordSafeText(notice.studentName, key: const Key('notice.name'), style: GText.h3, maxLines: lines),
                const SizedBox(height: 2),
                Text(
                  detail ?? noticeSenderLine(notice),
                  key: const Key('notice.sender'),
                  style: GText.caption,
                  maxLines: lines,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Sabab yoki kunlar kartasi (`.glass` + `.tile sm`).
class _FactTile extends StatelessWidget {
  const _FactTile({required this.icon, required this.hue, required this.title, required this.caption});

  final GIconData icon;
  final GHue hue;
  final String title;
  final String caption;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: GGlass(
      radius: 20,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GTile(icon: icon, hue: hue, size: 36),
          const SizedBox(height: 12),
          WordSafeText(
            title,
            style: GText.onest(15, weight: FontWeight.w600),
            maxLines: usesLargeText(context) ? 2 : 1,
          ),
          const SizedBox(height: 2),
          Text(caption, style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
        ],
      ),
    ),
  );
}

/// Ota-ona izohi — faqat sinf rahbariga.
class _NoteCard extends StatelessWidget {
  const _NoteCard({required this.note});

  final String note;

  @override
  Widget build(BuildContext context) => GGlass(
    key: const Key('notice.note'),
    radius: 20,
    padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const GIcon(GIcons.lockSimple, size: 14, color: GColors.textFaint),
            const SizedBox(width: 6),
            Expanded(child: Text("Faqat sinf rahbari ko'radi", style: GText.caption)),
          ],
        ),
        const SizedBox(height: 6),
        Text(note, style: GText.body.copyWith(height: 1.45)),
      ],
    ),
  );
}

/// «Ma'lumotnoma ko'rildi» — bir marta yoqiladi (qaytarib bo'lmaydi); [onMark] `null` — kalit yopiq. Katta shriftda
/// plitasiz — matnga kenglik qoladi.
class _CertificateRow extends StatelessWidget {
  const _CertificateRow({required this.notice, required this.onMark});

  final AbsenceNotice notice;
  final VoidCallback? onMark;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    return GGlass(
      radius: 20,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      child: MergeSemantics(
        child: Row(
          children: [
            if (!large) ...[
              const GTile(icon: GIcons.sealCheck, hue: GHue.sky, size: 36),
              const SizedBox(width: 12),
            ],
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    WordSafeText("Ma'lumotnoma ko'rildi", style: GText.itemTitle, maxLines: large ? 2 : 1),
                    const SizedBox(height: 2),
                    Text(
                      certificateSubtitle(notice),
                      key: const Key('notice.certificateDetail'),
                      style: GText.caption,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 10),
            GSwitch(
              key: const Key('notice.certificate'),
              value: notice.certificateSeen,
              onChanged: onMark == null ? null : (_) => onMark!(),
            ),
          ],
        ),
      ),
    );
  }
}
