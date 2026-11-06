// A03 · Akkauntni tiklash va A04 · Tiklash holati. Kanal — tasdiqlangan
// ota-ona yoki maktab xodimi; aynan o'sha akkaunt tiklanadi (yangisi
// ochilmaydi). So'rov chiptasi qurilmada (secure storage) — holat shu bilan
// so'raladi. Server login borligini hech qachon aytmaydi.

import 'dart:convert';

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/core/utils/localized_date.dart';
import 'package:farzandim_child/design/design.dart';
import 'package:farzandim_child/growth/growth_routes.dart';
import 'package:farzandim_child/growth/kirish/data/account_registry.dart';
import 'package:farzandim_child/growth/kirish/data/kirish_models.dart';
import 'package:farzandim_child/growth/kirish/data/kirish_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

const _ticketKey = 'g5_recovery_ticket_v1';

final recoveryTicketStoreProvider = Provider<AccountStore>(
  (_) => const SecureAccountStore(),
);

final recoveryTicketProvider = FutureProvider.autoDispose<RecoveryTicket?>((
  ref,
) async {
  try {
    final raw = await ref.watch(recoveryTicketStoreProvider).read(_ticketKey);
    return raw == null ? null : RecoveryTicket.tryFromJson(jsonDecode(raw));
  } on Object {
    return null;
  }
});

final recoveryStatusProvider = FutureProvider.autoDispose<RecoveryStatus?>((
  ref,
) async {
  final ticket = await ref.watch(recoveryTicketProvider.future);
  if (ticket == null) return null;
  return ref.watch(kirishRepositoryProvider).recoveryStatus(ticket);
});

String _clock(DateTime at) =>
    '${localizedDayMonth(at)}, ${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}';

class KirishRecoveryScreen extends ConsumerStatefulWidget {
  const KirishRecoveryScreen({super.key});

  @override
  ConsumerState<KirishRecoveryScreen> createState() =>
      _KirishRecoveryScreenState();
}

class _KirishRecoveryScreenState extends ConsumerState<KirishRecoveryScreen> {
  final _login = TextEditingController();
  var _channel = RecoveryChannel.parent;
  var _busy = false;
  String? _error;

  @override
  void dispose() {
    _login.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final login = _login.text.trim().toLowerCase();
    if (!kLoginPattern.hasMatch(login)) {
      setState(() => _error = 'g5.kirish.login.invalid'.tr());
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ticket = await ref
          .read(kirishRepositoryProvider)
          .requestRecovery(login: login, channel: _channel);
      await ref
          .read(recoveryTicketStoreProvider)
          .write(_ticketKey, jsonEncode(ticket.toJson()));
      ref.invalidate(recoveryTicketProvider);
      if (mounted) context.pushReplacement(GrowthV5Routes.kirishRecoveryStatus);
    } on KirishException catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = switch (e.error) {
          KirishError.network => 'g5.kirish.recovery.network'.tr(),
          KirishError.locked ||
          KirishError.rateLimited => 'g5.kirish.recovery.tooMany'.tr(),
          _ => 'g5.kirish.login.failed'.tr(),
        };
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        theme: GBgTheme.teal,
        top: GTopBar(
          leading: GTopBar.back(
            label: 'g5.common.back'.tr(),
            onPressed: () => context.pop(),
          ),
          title: 'g5.kirish.recovery.title'.tr(),
        ),
        dock: GButton(
          label: _error != null && !_busy
              ? 'g5.kirish.recovery.retry'.tr()
              : 'g5.kirish.recovery.submit'.tr(),
          loading: _busy,
          onPressed: _busy ? null : _submit,
        ),
        children: [
          GTextField(
            label: 'g5.kirish.recovery.login'.tr(),
            hint: 'g5.kirish.login.loginHint'.tr(),
            controller: _login,
            enabled: !_busy,
            keyboardType: TextInputType.visiblePassword,
            autofillHints: const [AutofillHints.username],
          ),
          GOption(
            label: 'g5.kirish.recovery.parent'.tr(),
            subtitle: 'g5.kirish.recovery.parentBody'.tr(),
            selected: _channel == RecoveryChannel.parent,
            onTap: _busy
                ? null
                : () => setState(() => _channel = RecoveryChannel.parent),
          ),
          GOption(
            label: 'g5.kirish.recovery.school'.tr(),
            subtitle: 'g5.kirish.recovery.schoolBody'.tr(),
            selected: _channel == RecoveryChannel.school,
            onTap: _busy
                ? null
                : () => setState(() => _channel = RecoveryChannel.school),
          ),
          GNote(
            text: 'g5.kirish.recovery.note'.tr(),
            kind: GNoteKind.info,
            icon: GIcons.shieldCheck,
          ),
          if (_error != null)
            GNote(text: _error!, kind: GNoteKind.warn, icon: GIcons.wifiSlash),
        ],
      ),
    );
  }
}

class KirishRecoveryStatusScreen extends ConsumerWidget {
  const KirishRecoveryStatusScreen({super.key});

  Future<void> _backToLogin(BuildContext context, WidgetRef ref) async {
    final status = ref.read(recoveryStatusProvider).valueOrNull;
    if (status != null && status.state != RecoveryState.received) {
      // Tiklash tugadi (yoki rad etildi) — chipta endi kerak emas.
      await ref.read(recoveryTicketStoreProvider).write(_ticketKey, null);
    }
    if (context.mounted) context.go(GrowthV5Routes.kirishLogin);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ticket = ref.watch(recoveryTicketProvider).valueOrNull;
    final async = ref.watch(recoveryStatusProvider);
    final status = async.valueOrNull;
    final restored = status?.state == RecoveryState.restored;
    final rejected = status?.state == RecoveryState.rejected;
    final channel = status?.channel ?? ticket?.channel;
    final school = channel == RecoveryChannel.school;
    final waitingSub = switch ((restored, school)) {
      (true, true) => 'g5.kirish.recoveryStatus.reviewedSchool',
      (true, false) => 'g5.kirish.recoveryStatus.reviewedParent',
      (false, true) => 'g5.kirish.recoveryStatus.waitingSchool',
      (false, false) => 'g5.kirish.recoveryStatus.waitingParent',
    }.tr();
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        theme: GBgTheme.teal,
        top: GTopBar(
          leading: GTopBar.close(
            label: 'g5.kirish.recoveryStatus.close'.tr(),
            onPressed: () => _backToLogin(context, ref),
          ),
          title: 'g5.kirish.recoveryStatus.title'.tr(),
        ),
        onRefresh: () async => ref.invalidate(recoveryStatusProvider),
        dock: GButton(
          label: 'g5.kirish.recoveryStatus.back'.tr(),
          kind: restored ? GButtonKind.primary : GButtonKind.ghost,
          onPressed: () => _backToLogin(context, ref),
        ),
        children: [
          if (ticket == null && !async.isLoading)
            GNote(text: 'g5.kirish.login.failed'.tr(), kind: GNoteKind.plain)
          else
            GGlass(
              child: GSteps(
                items: [
                  GStepItem(
                    title: 'g5.kirish.recoveryStatus.received'.tr(),
                    subtitle: ticket == null ? null : _clock(ticket.createdAt),
                    state: GStepState.done,
                    stateLabel: 'g5.kirish.recoveryStatus.done'.tr(),
                  ),
                  if (rejected)
                    GStepItem(
                      title: 'g5.kirish.recoveryStatus.rejected'.tr(),
                      state: GStepState.warn,
                    )
                  else ...[
                    GStepItem(
                      title:
                          (restored
                                  ? 'g5.kirish.recoveryStatus.reviewed'
                                  : 'g5.kirish.recoveryStatus.waiting')
                              .tr(),
                      subtitle: waitingSub,
                      state: restored ? GStepState.done : GStepState.now,
                      stateLabel:
                          (restored
                                  ? 'g5.kirish.recoveryStatus.done'
                                  : 'g5.kirish.recoveryStatus.now')
                              .tr(),
                    ),
                    GStepItem(
                      title: 'g5.kirish.recoveryStatus.restored'.tr(),
                      subtitle: status?.restoredAt == null
                          ? null
                          : _clock(status!.restoredAt!),
                      state: restored ? GStepState.done : GStepState.todo,
                    ),
                    GStepItem(
                      title: 'g5.kirish.recoveryStatus.signedOut'.tr(),
                      subtitle: status?.signedOutAt == null
                          ? null
                          : _clock(status!.signedOutAt!),
                      state: status?.signedOutAt != null
                          ? GStepState.done
                          : GStepState.todo,
                    ),
                  ],
                ],
              ),
            ),
          if (restored)
            GNote(
              text: 'g5.kirish.recoveryStatus.restoredBody'.tr(),
              kind: GNoteKind.ok,
              icon: GIcons.checkCircle,
            ),
          if (async.hasError)
            GNote(
              text: 'g5.kirish.login.network'.tr(),
              kind: GNoteKind.warn,
              icon: GIcons.wifiSlash,
              action: GLink(
                label: 'g5.kirish.recoveryStatus.refresh'.tr(),
                onPressed: () => ref.invalidate(recoveryStatusProvider),
              ),
            ),
        ],
      ),
    );
  }
}
