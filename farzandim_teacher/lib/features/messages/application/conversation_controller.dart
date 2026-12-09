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

  ConversationState get _current => state.requireValue;

  @override
  Future<ConversationState> build(String arg) async =>
      ConversationState(detail: await ref.watch(messagesRepositoryProvider).thread(arg));

  /// Ekran ochilganda: o'qilmagan bo'lsa — o'qildi (ota-ona «ko'rildi»ni ko'radi, sokin soatda — keyinroq).
  Future<void> markRead() async {
    if (_current.detail.thread.unread == 0) return;
    await _repository.markRead(arg);
    state = AsyncData(_current.withDetail(_current.detail.markedRead()));
    _refreshLists();
  }

  /// Bo'sh matn yuborilmaydi; [staffReplyMax] dan uzuni — dasturchi xatosi (maydon cheklaydi).
  Future<void> send(String text) async {
    final body = text.trim();
    if (body.isEmpty) return;
    if (body.length > staffReplyMax) throw ArgumentError.value(body.length, 'text', 'max $staffReplyMax');
    final message = OutgoingMessage(
      clientMessageId: MessagesRepository.newClientMessageId(),
      body: body,
      state: OutgoingState.sending,
    );
    state = AsyncData(_current.withOutgoing([..._current.outgoing, message]));
    await _deliver(message);
  }

  /// Yuborilmagan javobni qayta yuborish — o'sha `clientMessageId` bilan (server takrorni tanib oladi).
  Future<void> retry(String clientMessageId) async {
    final message = _current.outgoing.where((m) => m.clientMessageId == clientMessageId).firstOrNull;
    if (message == null || message.state != OutgoingState.failed) return;
    final sending = message.sending();
    state = AsyncData(_current.replacing(clientMessageId, sending));
    await _deliver(sending);
  }

  /// Xato yutilmaydi: pufakcha «yuborilmadi» bo'lib qoladi va [OutgoingMessage.failure] da sababi.
  Future<void> _deliver(OutgoingMessage message) async {
    try {
      final detail = await _repository.reply(arg, message.body, clientMessageId: message.clientMessageId);
      state = AsyncData(_current.replacing(message.clientMessageId, null).withDetail(detail));
      _refreshLists();
    } on ApiFailure catch (failure) {
      state = AsyncData(_current.replacing(message.clientMessageId, message.failed(failure)));
    }
  }

  /// «Hal qilindi» / qayta ochish.
  Future<void> setStatus(ThreadStatus status) => _replace(() => _repository.setStatus(arg, status));

  /// «Rahbariyatga bildirish» — ekran avval tasdiq so'raydi. Direktorning o'z suhbati — 409.
  Future<void> escalate() => _replace(() => _repository.escalate(arg));

  Future<void> _replace(Future<ThreadDetail> Function() action) async {
    final detail = await action();
    state = AsyncData(_current.withDetail(detail));
    _refreshLists();
  }

  void _refreshLists() {
    ref
      ..invalidate(threadListProvider)
      ..invalidate(threadSummaryProvider);
  }
}

final AutoDisposeAsyncNotifierProviderFamily<ConversationController, ConversationState, String> conversationProvider =
    AsyncNotifierProvider.autoDispose.family<ConversationController, ConversationState, String>(
      ConversationController.new,
    );
