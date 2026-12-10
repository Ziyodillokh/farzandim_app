// «Istisnolar · N» (TZ U57, dizayn D10): hozir School Mode cheklovidan ozod o'quvchilar — kim, qaysi sinf, qachongacha,
// nega va kim berdi. «Bekor qilish» — PIN / barmoq izi bilan (TZ U62): o'quvchi telefoni darhol cheklovga qaytadi.
// Har istisno uchun o'z `Idempotency-Key`i (javobi yo'qolsa — o'sha kalit bilan qayta). Yangi istisno — Maktab panelida.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/data/school_mode_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel, dot;
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ExceptionsPage extends ConsumerStatefulWidget {
  const ExceptionsPage({super.key});

  @override
  ConsumerState<ExceptionsPage> createState() => _ExceptionsPageState();
}

class _ExceptionsPageState extends ConsumerState<ExceptionsPage> {
  final _key = ActionKey<String>();
  String? _revoking;
  String? _done;
  String? _error;

  Future<void> _reload() async {
    ref.invalidate(modeExceptionsProvider);
    try {
      await ref.read(modeExceptionsProvider.future);
    } on ApiFailure {
      return;
    }
  }

  void _refresh() => ref
    ..invalidate(modeExceptionsProvider)
    ..invalidate(schoolModeOverviewProvider)
    ..invalidate(leaderHomeProvider);

  Future<void> _revoke(ModeException exception) async {
    setState(() {
      _revoking = exception.id;
      _done = null;
      _error = null;
    });
    try {
      await ref
          .read(schoolModeRepositoryProvider)
          .revokeException(exception.id, submissionKey: _key.keyFor(exception.id));
      _key.clear();
      _refresh();
      if (mounted) setState(() => _done = exception.studentName);
    } on StepUpCancelledFailure {
      // PIN oynasi yopildi — so'rov ketmadi, kalit saqlanadi.
    } on ApiFailure catch (failure) {
      _key.settle(failure);
      // Allaqachon tugagan / bekor qilingan yoki topilmadi — ro'yxat yangilanadi.
      if (failure case RequestFailure(statusCode: 404 || 409)) _refresh();
      if (mounted) setState(() => _error = exceptionRevokeFailureText(failure));
    } finally {
      if (mounted) setState(() => _revoking = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final canRevoke = leaderCan(ref.watch(staffMeProvider).valueOrNull, LeaderPermission.schoolModeException);
    return ManageScaffold(
      title: 'Istisnolar',
      subtitle: 'School Mode',
      fallback: AppRoutes.leaderManage,
      onRefresh: _reload,
      children: leaderStateChildren(
        value: ref.watch(modeExceptionsProvider),
        keyPrefix: 'exceptions',
        onRetry: _reload,
        content: (items) => _content(items, canRevoke: canRevoke),
      ),
    );
  }

  List<Widget> _content(List<ModeException> items, {required bool canRevoke}) {
    final done = _done;
    final error = _error;
    return [
      if (done != null)
        GNote(
          key: const Key('exceptions.revoked'),
          kind: GNoteKind.ok,
          icon: GIcons.checkCircle,
          text: exceptionRevokedText(done),
        ),
      if (error != null) GNote(key: const Key('exceptions.actionError'), kind: GNoteKind.warn, text: error),
      if (items.isEmpty)
        const GNote(
          key: Key('exceptions.empty'),
          kind: GNoteKind.plain,
          icon: GIcons.shieldCheck,
          text: "Faol istisno yo'q — hamma telefonlar jadval bo'yicha cheklanadi.",
        )
      else
        for (final exception in items)
          _ExceptionCard(
            exception: exception,
            canRevoke: canRevoke,
            revoking: _revoking == exception.id,
            onRevoke: _revoking == null ? () => _revoke(exception) : null,
          ),
      const GNote(
        key: Key('exceptions.panelOnly'),
        kind: GNoteKind.plain,
        icon: GIcons.laptop,
        text: 'Yangi istisno — Maktab panelida yoki sinf rahbari ilovasida.',
      ),
    ];
  }
}

class _ExceptionCard extends StatelessWidget {
  const _ExceptionCard({
    required this.exception,
    required this.canRevoke,
    required this.revoking,
    required this.onRevoke,
  });

  final ModeException exception;

  /// Ruxsat yo'q — tugma ko'rinmaydi.
  final bool canRevoke;
  final bool revoking;

  /// `null` — boshqa istisno bekor qilinmoqda (tugma vaqtincha o'chiq).
  final VoidCallback? onRevoke;

  @override
  Widget build(BuildContext context) {
    final className = exception.className;
    final place = [
      if (className.isNotEmpty && className != '—') classLabel(className),
      exceptionUntilText(exception.until),
    ].join(dot);
    return GGlass(
      key: Key('exceptions.item.${exception.id}'),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Egasi qoidasi: ism bir qatorda, katta shriftda — ikki qatorgacha.
          WordSafeText(exception.studentName, style: GText.itemTitle, maxLines: usesLargeText(context) ? 2 : 1),
          const SizedBox(height: 2),
          Text(place, style: GText.caption),
          if (exception.reason.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(exception.reason, style: GText.body),
          ],
          if (exception.byName.isNotEmpty && exception.byName != '—') ...[
            const SizedBox(height: 4),
            Text(exceptionByText(exception.byName), style: GText.caption),
          ],
          if (canRevoke) ...[
            const SizedBox(height: 12),
            GButton(
              key: Key('exceptions.revoke.${exception.id}'),
              label: 'Bekor qilish',
              icon: GIcons.prohibit,
              kind: GButtonKind.ghost,
              size: GButtonSize.md,
              loading: revoking,
              onPressed: onRevoke,
            ),
          ],
        ],
      ),
    );
  }
}
