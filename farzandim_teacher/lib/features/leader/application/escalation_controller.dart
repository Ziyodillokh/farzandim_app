// Ustoz bildirgan suhbat — direktor tomoni (TZ U55, dizayn D07): xabarlar, javob (yuborilayotgan / yuborilmagan holati
// bilan, ustozning suhbatidagi kabi) va «Hal qilindi» (✓). Javob takror yuborilsa ham ikkinchi xabar yaratilmaydi —
// bir xil `clientMessageId`. O'qildi belgisi yo'q: direktorda o'qilmaganlar hisobi yuritilmaydi.

import 'package:farzandim_teacher/features/leader/application/leader_inbox_badge.dart';
import 'package:farzandim_teacher/features/leader/application/leader_messages_providers.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/messages/application/conversation_controller.dart'
    show OutgoingMessage, OutgoingState;
import 'package:farzandim_teacher/features/messages/data/messages_repository.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class EscalationState {
  const EscalationState({required this.escalation, this.outgoing = const []});

  final EscalationDetail escalation;
  final List<OutgoingMessage> outgoing;

  ThreadDetail get detail => escalation.detail;

  EscalationState withEscalation(EscalationDetail next) => EscalationState(escalation: next, outgoing: outgoing);

  EscalationState withOutgoing(List<OutgoingMessage> next) =>
      EscalationState(escalation: escalation, outgoing: List.unmodifiable(next));

  EscalationState replacing(String clientMessageId, OutgoingMessage? next) => withOutgoing([
    for (final message in outgoing)
      if (message.clientMessageId != clientMessageId) message else ?next,
  ]);
}

class EscalationController extends AutoDisposeFamilyAsyncNotifier<EscalationState, String> {
  LeaderMessagesRepository get _repository => ref.read(leaderMessagesRepositoryProvider);

  /// Yuborilayotgan yoki yuborilmagan javob bor ekan suhbat xotirada qoladi — ekran yopilsa ham javob yo'qolmaydi.
  KeepAliveLink? _outgoingHold;
  bool _disposed = false;

  /// Ekran yopilgan yoki qayta yuklanayotgan bo'lsa `null` — kech kelgan javob e'tiborsiz qoladi.
  EscalationState? get _live => _disposed ? null : state.valueOrNull;

  @override
  Future<EscalationState> build(String arg) async {
    ref.onDispose(() {
      _disposed = true;
      _outgoingHold = null;
    });
    _disposed = false;
    final escalation = await ref.watch(leaderMessagesRepositoryProvider).escalation(arg);
    final outgoing = state.valueOrNull?.outgoing ?? const <OutgoingMessage>[];
    if (outgoing.isNotEmpty) _outgoingHold = ref.keepAlive();
    return EscalationState(escalation: escalation, outgoing: outgoing);
  }

  /// Bo'sh matn yuborilmaydi; [staffReplyMax] dan uzuni — dasturchi xatosi (maydon cheklaydi).
  Future<void> send(String text) async {
    final body = text.trim();
    final current = _live;
    if (body.isEmpty || current == null) return;
    if (body.length > staffReplyMax) throw ArgumentError.value(body.length, 'text', 'max $staffReplyMax');
    final message = OutgoingMessage(
      clientMessageId: MessagesRepository.newClientMessageId(),
      body: body,
      state: OutgoingState.sending,
    );
    _setOutgoing(current.withOutgoing([...current.outgoing, message]));
    await _deliver(message);
  }

  /// Yuborilmagan javobni qayta yuborish — o'sha `clientMessageId` bilan (server takrorni tanib oladi).
  Future<void> retry(String clientMessageId) async {
    final current = _live;
    final message = current?.outgoing.where((m) => m.clientMessageId == clientMessageId).firstOrNull;
    if (current == null || message == null || message.state != OutgoingState.failed) return;
    final sending = message.sending();
    _setOutgoing(current.replacing(clientMessageId, sending));
    await _deliver(sending);
  }

  /// Xato yutilmaydi: pufakcha «yuborilmadi» bo'lib qoladi va [OutgoingMessage.failure] da sababi.
  Future<void> _deliver(OutgoingMessage message) async {
    try {
      final next = await _repository.reply(arg, message.body, clientMessageId: message.clientMessageId);
      final current = _live;
      if (current == null) return;
      _setOutgoing(current.replacing(message.clientMessageId, null).withEscalation(_newest(next, current.escalation)));
      _refreshLists();
    } on ApiFailure catch (failure) {
      final current = _live;
      if (current == null) return;
      _setOutgoing(current.replacing(message.clientMessageId, message.failed(failure)));
    }
  }

  /// «Hal qilindi» (✓). Xato chaqiruvchiga (ekran xabar ko'rsatadi).
  Future<void> resolve() async {
    final next = await _repository.resolve(arg);
    final current = _live;
    if (current == null) return;
    state = AsyncData(current.withEscalation(_newest(next, current.escalation)));
    _refreshLists();
  }

  void _setOutgoing(EscalationState next) {
    state = AsyncData(next);
    if (next.outgoing.isEmpty) {
      _outgoingHold?.close();
      _outgoingHold = null;
    } else {
      _outgoingHold ??= ref.keepAlive();
    }
  }

  /// Bir vaqtda ketgan so'rovlarning eskisi oxirida kelsa, yangiroq xabarlar yo'qolmasin: holat serverdan, xabarlar —
  /// eng oxirgisi yangiroq bo'lgan ro'yxatdan.
  static EscalationDetail _newest(EscalationDetail incoming, EscalationDetail current) {
    final incomingLast = incoming.detail.messages.lastOrNull?.createdAt;
    final currentLast = current.detail.messages.lastOrNull?.createdAt;
    if (incomingLast == null || currentLast == null || !incomingLast.isBefore(currentLast)) return incoming;
    return incoming.withDetail(
      ThreadDetail(
        thread: incoming.thread,
        messages: current.detail.messages,
        parentReadAt: incoming.detail.parentReadAt,
      ),
    );
  }

  void _refreshLists() {
    if (_disposed) return;
    ref
      ..invalidate(escalationListProvider)
      ..invalidate(leaderEscalationsOpenProvider);
  }
}

final AutoDisposeAsyncNotifierProviderFamily<EscalationController, EscalationState, String> escalationProvider =
    AsyncNotifierProvider.autoDispose.family<EscalationController, EscalationState, String>(EscalationController.new);
