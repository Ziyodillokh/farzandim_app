// Suhbat (TZ U13–U16): xabarlar, javob (yuborilayotgan / yuborilmagan holati bilan), o'qildi, «Hal qilindi» va
// «Rahbariyatga bildirish». Javob takror yuborilsa ham ikkinchi xabar yaratilmaydi — bir xil `clientMessageId`.

import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:farzandim_teacher/features/messages/data/messages_repository.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum OutgoingState { sending, failed }

/// Hali serverda yo'q javob: pufakcha «yuborilmoqda» yoki «yuborilmadi · qayta urinish».
@immutable
final class OutgoingMessage {
  const OutgoingMessage({required this.clientMessageId, required this.body, required this.state, this.failure});

  final String clientMessageId;
  final String body;
  final OutgoingState state;
  final ApiFailure? failure;

  OutgoingMessage sending() =>
      OutgoingMessage(clientMessageId: clientMessageId, body: body, state: OutgoingState.sending);

  OutgoingMessage failed(ApiFailure failure) =>
      OutgoingMessage(clientMessageId: clientMessageId, body: body, state: OutgoingState.failed, failure: failure);
}

@immutable
final class ConversationState {
  const ConversationState({required this.detail, this.outgoing = const []});

  final ThreadDetail detail;
  final List<OutgoingMessage> outgoing;

  ConversationState withDetail(ThreadDetail next) => ConversationState(detail: next, outgoing: outgoing);

  ConversationState withOutgoing(List<OutgoingMessage> next) =>
      ConversationState(detail: detail, outgoing: List.unmodifiable(next));

  ConversationState replacing(String clientMessageId, OutgoingMessage? next) => withOutgoing([
    for (final message in outgoing)
      if (message.clientMessageId != clientMessageId) message else ?next,
  ]);
}

class ConversationController extends AutoDisposeFamilyAsyncNotifier<ConversationState, String> {
  MessagesRepository get _repository => ref.read(messagesRepositoryProvider);

  /// Yuborilayotgan yoki yuborilmagan javob bor ekan suhbat xotirada qoladi — ekran yopilsa ham javob yo'qolmaydi.
  KeepAliveLink? _outgoingHold;
  bool _disposed = false;

  /// Ekran yopilgan (provayder yo'q) yoki qayta yuklanayotgan bo'lsa `null` — kech kelgan javob e'tiborsiz qoladi.
  ConversationState? get _live => _disposed ? null : state.valueOrNull;

  @override
  Future<ConversationState> build(String arg) async {
    ref.onDispose(() {
      _disposed = true;
      _outgoingHold = null;
    });
    _disposed = false;
    final detail = await ref.watch(messagesRepositoryProvider).thread(arg);
    // Qayta yuklansa ham yuborilayotgan / yuborilmagan pufakchalar qoladi (qayta qurishda ushlab turish ham tushadi).
    final outgoing = state.valueOrNull?.outgoing ?? const <OutgoingMessage>[];
    if (outgoing.isNotEmpty) _outgoingHold = ref.keepAlive();
    return ConversationState(detail: detail, outgoing: outgoing);
  }

  /// Ekran ochilganda: o'qilmagan bo'lsa — o'qildi (ota-ona «ko'rildi»ni ko'radi, sokin soatda — keyinroq).
  Future<void> markRead() async {
    if ((_live?.detail.thread.unread ?? 0) == 0) return;
    await _repository.markRead(arg);
    final current = _live;
    if (current == null) return;
    state = AsyncData(current.withDetail(current.detail.markedRead()));
    _refreshLists();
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
      final detail = await _repository.reply(arg, message.body, clientMessageId: message.clientMessageId);
      final current = _live;
      if (current == null) return;
      _setOutgoing(current.replacing(message.clientMessageId, null).withDetail(_newest(detail, current.detail)));
      _refreshLists();
    } on ApiFailure catch (failure) {
      final current = _live;
      if (current == null) return;
      _setOutgoing(current.replacing(message.clientMessageId, message.failed(failure)));
    }
  }

  /// «Hal qilindi» / qayta ochish.
  Future<void> setStatus(ThreadStatus status) => _replace(() => _repository.setStatus(arg, status));

  /// «Rahbariyatga bildirish» — ekran avval tasdiq so'raydi. Direktorning o'z suhbati — 409.
  Future<void> escalate() => _replace(() => _repository.escalate(arg));

  Future<void> _replace(Future<ThreadDetail> Function() action) async {
    final detail = await action();
    final current = _live;
    if (current == null) return;
    state = AsyncData(current.withDetail(_newest(detail, current.detail)));
    _refreshLists();
  }

  /// Holat va pufakchalar; javob kutilayotgan yoki yuborilmagan bo'lsa — suhbat xotirada ushlab turiladi.
  void _setOutgoing(ConversationState next) {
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
  static ThreadDetail _newest(ThreadDetail incoming, ThreadDetail current) {
    final incomingLast = incoming.messages.lastOrNull?.createdAt;
    final currentLast = current.messages.lastOrNull?.createdAt;
    if (incomingLast == null || currentLast == null || !incomingLast.isBefore(currentLast)) return incoming;
    return ThreadDetail(thread: incoming.thread, messages: current.messages, parentReadAt: incoming.parentReadAt);
  }

  void _refreshLists() {
    if (_disposed) return;
    ref
      ..invalidate(threadListProvider)
      ..invalidate(threadSummaryProvider);
  }
}

final AutoDisposeAsyncNotifierProviderFamily<ConversationController, ConversationState, String> conversationProvider =
    AsyncNotifierProvider.autoDispose.family<ConversationController, ConversationState, String>(
      ConversationController.new,
    );
