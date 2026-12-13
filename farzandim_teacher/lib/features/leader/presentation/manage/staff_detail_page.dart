// Xodim (TZ U58, U06, dizayn D13): holat, vakolatlar (sinf rahbarligi, darslar), ilova — ulanish kodi (QR), ilovadan
// chiqarish; direktor — «Vaqtincha to'xtatish» (sabab bilan, auditda) va qayta faollashtirish. Har bir amal — PIN /
// barmoq izi bilan (server `@StepUp`); oyna yopilsa so'rov ketmaydi. Xato va natija sahifaning o'zida.
//
// «Ustoz kafolati» (egasi qoidasi): dizayndagi «Haftalik faollik» (yo'qlama, uy ishi, javob vaqti) ko'rsatilmaydi —
// bitta o'qituvchining faollik soni rahbar telefonida yo'q.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart' show shortPersonName;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot, leaderDayMonth;
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/invite_code_panel.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/widgets/staff_sheets.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show initialsOf;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum StaffAction { code, revoke, suspend, resume }

class StaffDetailPage extends ConsumerStatefulWidget {
  const StaffDetailPage({required this.staffId, super.key});

  final String staffId;

  @override
  ConsumerState<StaffDetailPage> createState() => _StaffDetailPageState();
}

class _StaffDetailPageState extends ConsumerState<StaffDetailPage> {
  final _codeKey = ActionKey<String>();
  StaffAction? _busy;
  String? _error;
  String? _done;
  InviteCode? _code;

  Future<void> _reload() async {
    _invalidate();
    try {
      await ref.read(leaderStaffCardProvider(widget.staffId).future);
    } on ApiFailure {
      return;
    }
  }

  void _invalidate() => ref
    ..invalidate(leaderStaffCardProvider(widget.staffId))
    ..invalidate(leaderStaffListProvider);

  /// Amal: PIN oynasi yopilsa — jim; server xatosi — sahifada; holat o'zgargan (404, 409) — varaq yangilanadi.
  Future<void> _run(StaffAction action, Future<String?> Function() body) async {
    setState(() {
      _busy = action;
      _error = null;
      _done = null;
    });
    try {
      final done = await body();
      _invalidate();
      if (mounted) setState(() => _done = done);
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi.
    } on ApiFailure catch (failure) {
      if (action == StaffAction.code) _codeKey.settle(failure);
      if (failure case RequestFailure(statusCode: 404 || 409)) _invalidate();
      if (mounted) setState(() => _error = staffFailureText(failure));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _issueCode(StaffCard card) async {
    // Ulangan xodimga yangi kod — server hozirgi telefonni ilovadan chiqaradi (tiklash kodi, 24 soat).
    if (card.appConnected &&
        !await showStaffConfirmSheet(
          context,
          keyName: 'code',
          title: 'Yangi ulanish kodi',
          text: '${shortPersonName(card.fullName)} hozirgi telefoni ilovadan chiqadi. Yangi kod 24 soat amal qiladi.',
          confirmLabel: 'Kod yaratish',
          icon: GIcons.qrCode,
          danger: false,
        )) {
      return;
    }
    await _run(StaffAction.code, () async {
      final code = await ref
          .read(leaderStaffRepositoryProvider)
          .issueCode(card.id, submissionKey: _codeKey.keyFor(card.id));
      _codeKey.clear();
      if (mounted) setState(() => _code = code);
      return null;
    });
  }

  Future<void> _revoke(StaffCard card) async {
    final confirmed = await showStaffConfirmSheet(
      context,
      keyName: 'revoke',
      title: 'Ilovadan chiqarish',
      text:
          "${shortPersonName(card.fullName)} telefoni ilovadan chiqadi, undagi ma'lumot tozalanadi. Qayta ulash — yangi "
          'kod bilan.',
      confirmLabel: 'Chiqarish',
      icon: GIcons.signOut,
    );
    if (!confirmed) return;
    await _run(StaffAction.revoke, () async {
      final revoked = await ref.read(leaderStaffRepositoryProvider).revokeMobile(card.id);
      if (mounted) setState(() => _code = null);
      return revoked > 0 ? 'Ilovadan chiqarildi.' : "Ochiq ilova sessiyasi yo'q edi.";
    });
  }

  Future<void> _suspend(StaffCard card) async {
    final reason = await showSuspendSheet(context, name: shortPersonName(card.fullName));
    if (reason == null) return;
    await _run(StaffAction.suspend, () async {
      await ref.read(leaderStaffRepositoryProvider).suspend(card.id, reason);
      if (mounted) setState(() => _code = null);
      return "To'xtatildi — ilovadan chiqarildi.";
    });
  }

  Future<void> _resume(StaffCard card) async {
    final confirmed = await showStaffConfirmSheet(
      context,
      keyName: 'resume',
      title: 'Qayta faollashtirish',
      text: '${shortPersonName(card.fullName)} yana ishlay oladi. Ilovaga — yangi ulanish kodi bilan.',
      confirmLabel: 'Faollashtirish',
      icon: GIcons.userCheck,
      danger: false,
    );
    if (!confirmed) return;
    await _run(StaffAction.resume, () async {
      await ref.read(leaderStaffRepositoryProvider).resume(card.id);
      return 'Faollashtirildi.';
    });
  }

  @override
  Widget build(BuildContext context) => ManageScaffold(
    title: 'Xodim',
    fallback: AppRoutes.leaderStaff,
    onRefresh: _reload,
    children: leaderStateChildren(
      value: ref.watch(leaderStaffCardProvider(widget.staffId)),
      keyPrefix: 'staffCard',
      onRetry: _reload,
      content: (card) => _content(card, ref.watch(staffMeProvider).valueOrNull),
    ),
  );

  List<Widget> _content(StaffCard card, StaffMe? me) {
    final self = me?.staffId == card.id;
    // Direktorga faqat direktorning o'zi kod beradi / uni chiqaradi (administrator va zavuchga — server 403).
    final overDirector = card.role == StaffRole.director && me?.role != StaffRole.director;
    final appAccess = leaderCan(me, LeaderPermission.staffAppAccess) && !self && !overDirector;
    final manage = leaderCan(me, LeaderPermission.staffManage) && !self && StaffRole.suspendable.contains(card.role);
    final busy = _busy != null;
    final done = _done;
    final error = _error;
    final code = _code;
    final rights = [
      for (final c in card.homeroomClasses) (title: homeroomTitle(c.name), subtitle: homeroomRights),
      for (final line in card.teaching) (title: teachingTitle(line), subtitle: teachingRights),
    ];
    return [
      _Header(card: card),
      if (card.suspension case final suspension?)
        GNote(
          key: const Key('staffCard.suspended'),
          kind: GNoteKind.sos,
          icon: GIcons.prohibit,
          text: [
            "To'xtatilgan$dot${leaderDayMonth(suspension.at)}",
            if (suspension.reason case final reason? when reason.trim().isNotEmpty) reason.trim(),
          ].join(dot),
        ),
      GSection(
        title: rights.isEmpty ? 'Vakolatlar' : 'Vakolatlar$dot${rights.length}',
        child: rights.isEmpty
            ? const GNote(
                key: Key('staffCard.noRights'),
                kind: GNoteKind.plain,
                text: "Sinf va dars yuklamasi yo'q — Maktab panelida beriladi.",
              )
            : GList(
                key: const Key('staffCard.rights'),
                children: [
                  for (final right in rights)
                    GListItem(
                      leading: const GTile(icon: GIcons.bookOpenText, size: 40),
                      title: right.title,
                      subtitle: right.subtitle,
                    ),
                ],
              ),
      ),
      GSection(
        title: 'Ilova',
        child: GList(
          children: [
            GListItem(
              key: const Key('staffCard.app'),
              leading: GTile(
                icon: GIcons.deviceMobile,
                hue: card.appConnected ? GHue.green : GHue.gold,
                size: 40,
              ),
              title: card.appConnected ? 'Telefon ulangan' : 'Ulanmagan',
              subtitle: card.appConnected ? 'Ilovaga kirgan' : 'Ulanish kodi bilan ulanadi',
            ),
          ],
        ),
      ),
      if (code != null) InviteCodePanel(code: code),
      if (done != null) GNote(key: const Key('staffCard.done'), kind: GNoteKind.ok, text: done),
      if (error != null) GNote(key: const Key('staffCard.error'), kind: GNoteKind.warn, text: error),
      if (appAccess && card.canLinkApp)
        GButton(
          key: const Key('staffCard.code'),
          label: card.appConnected || code != null ? 'Yangi ulanish kodi' : 'Ulanish kodi',
          icon: GIcons.qrCode,
          kind: GButtonKind.ghost,
          loading: _busy == StaffAction.code,
          onPressed: busy ? null : () => _issueCode(card),
        ),
      if (appAccess && card.appConnected)
        GButton(
          key: const Key('staffCard.revoke'),
          label: 'Ilovadan chiqarish',
          icon: GIcons.signOut,
          kind: GButtonKind.ghost,
          loading: _busy == StaffAction.revoke,
          onPressed: busy ? null : () => _revoke(card),
        ),
      if (manage && card.active)
        GButton(
          key: const Key('staffCard.suspend'),
          label: "Vaqtincha to'xtatish",
          icon: GIcons.prohibit,
          kind: GButtonKind.sos,
          loading: _busy == StaffAction.suspend,
          onPressed: busy ? null : () => _suspend(card),
        ),
      if (manage && !card.active)
        GButton(
          key: const Key('staffCard.resume'),
          label: 'Qayta faollashtirish',
          icon: GIcons.userCheck,
          loading: _busy == StaffAction.resume,
          onPressed: busy ? null : () => _resume(card),
        ),
    ];
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.card});

  final StaffCard card;

  @override
  Widget build(BuildContext context) {
    final status = staffStatus(active: card.active, appConnected: card.appConnected);
    final role = roleLabel(card.role);
    final position = card.position.trim();
    final subtitle = position.isEmpty || position.toLowerCase() == role.toLowerCase() ? role : '$role$dot$position';
    final initials = initialsOf(card.fullName);
    return GGlass(
      key: const Key('staffCard.header'),
      kind: GGlassKind.feat,
      child: Row(
        children: [
          ExcludeSemantics(
            child: MediaQuery.withNoTextScaling(
              child: GAvatar(initials: initials.isEmpty ? '•' : initials, size: 52),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Egasi qoidasi: ism bir qatorda, katta shriftda — ikki qatorgacha, so'z o'rtasidan uzilmaydi.
                WordSafeText(
                  card.fullName,
                  key: const Key('staffCard.name'),
                  style: GText.h3,
                  maxLines: usesLargeText(context) ? 2 : 1,
                ),
                const SizedBox(height: 2),
                Text(subtitle, style: GText.caption),
                const SizedBox(height: 8),
                GChip(key: const Key('staffCard.status'), label: status.label, kind: status.kind),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
