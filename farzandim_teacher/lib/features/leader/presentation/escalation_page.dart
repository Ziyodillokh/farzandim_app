// Ustoz bildirgan suhbat — direktor (TZ U55, dizayn D07): tepada kim yubordi, yozishma (ota-ona; ustoz xabari — «ustoz»
// yorlig'i bilan, chapda; rahbariyat javobi — o'ngda, ismi bilan), tezkor javoblar va javob maydoni (javob ota-onaga va
// ustozga ko'rinadi), ✓ — «Hal qilindi». Qayta ochish — faqat ustozda. Ustozning suhbat ekrani qismlari bilan quriladi
// (`messages/presentation/thread_parts.dart`).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/application/escalation_controller.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_parts.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderEscalationPage extends ConsumerStatefulWidget {
  const LeaderEscalationPage({required this.threadId, super.key});

  final String threadId;

  @override
  ConsumerState<LeaderEscalationPage> createState() => _LeaderEscalationPageState();
}

class _LeaderEscalationPageState extends ConsumerState<LeaderEscalationPage> {
  final _reply = TextEditingController();
  final _scroll = ScrollController();
  bool _busy = false;
  String _shownSignature = '';

  EscalationController get _controller => ref.read(escalationProvider(widget.threadId).notifier);

  @override
  void dispose() {
    _reply.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Yozishma o'zgarsa (yangi xabar, yuborilgan javob, holat) — pastga, oxiri ko'rinsin.
  void _scrollToEndOnChange(EscalationState state) {
    final messages = state.detail.messages;
    final signature =
        '${messages.length}|${messages.lastOrNull?.id}|${state.outgoing.length}|${state.detail.thread.status.wire}';
    if (signature == _shownSignature) return;
    _shownSignature = signature;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  /// Matn maydondan faqat yuborishga qabul qilingach o'chiriladi (uzun matn — maydonda qoladi).
  Future<void> _send() async {
    final text = _reply.text.trim();
    if (text.isEmpty) return;
    if (text.length > staffReplyMax) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Javob $staffReplyMax belgidan oshmasin.')),
      );
      return;
    }
    _reply.clear();
    await _controller.send(text);
  }

  Future<void> _resolve() async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await _controller.resolve();
      messenger.showSnackBar(const SnackBar(content: Text('Murojaat hal qilindi deb belgilandi')));
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _back() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderMessages);

  @override
  Widget build(BuildContext context) {
    final conversation = ref.watch(escalationProvider(widget.threadId));
    final value = conversation.valueOrNull;
    if (value != null) _scrollToEndOnChange(value);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: switch (conversation) {
        AsyncValue(valueOrNull: final value?) => _conversation(value),
        AsyncError(:final error) when !conversation.isLoading => _failed(error),
        _ => GScreen(
          top: GTopBar(title: 'Suhbat', leading: _backButton()),
          children: const [LeaderLoading()],
        ),
      },
    );
  }

  Widget _backButton() => GIconButton(
    key: const Key('escalation.back'),
    icon: GIcons.arrowLeft,
    label: 'Orqaga',
    onPressed: _back,
  );

  Widget _failed(Object error) {
    final text = switch (error) {
      RequestFailure(statusCode: 403) => escalationsDirectorOnly,
      RequestFailure(statusCode: 404) => "Suhbat topilmadi — u rahbariyatga bildirilmagan yoki o'chirilgan.",
      ApiFailure() => failureText(error),
      _ => "Suhbatni ochib bo'lmadi.",
    };
    final retryable = error is! RequestFailure || (error.statusCode != 403 && error.statusCode != 404);
    return GScreen(
      top: GTopBar(title: 'Suhbat', leading: _backButton()),
      children: [
        GNote(key: const Key('escalation.error'), kind: GNoteKind.warn, text: text),
        if (retryable)
          GButton(
            label: 'Qayta urinish',
            kind: GButtonKind.ghost,
            onPressed: () => ref.invalidate(escalationProvider(widget.threadId)),
          ),
      ],
    );
  }

  Widget _conversation(EscalationState state) {
    final escalation = state.escalation;
    final thread = escalation.thread;
    final messages = state.detail.messages;
    final now = DateTime.now();
    return GScreen.slivers(
      controller: _scroll,
      top: ThreadHeader(
        thread: thread,
        topic: lastParentTopic(messages),
        back: _backButton(),
        actions: [
          if (thread.isOpen)
            GIconButton(
              key: const Key('escalation.resolve'),
              icon: GIcons.checkCircle,
              label: 'Hal qilindi',
              onPressed: _busy ? null : _resolve,
            ),
        ],
      ),
      slivers: [
        SliverList.list(
          children: [
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: GNote(
                key: const Key('escalation.via'),
                icon: GIcons.arrowBendUpRight,
                text:
                    '${escalatedByTitle(escalation.teacherName)} · ${listTimeText(escalation.escalatedAt, now)}. '
                    "Javobingiz ota-onaga va ustozga ko'rinadi.",
              ),
            ),
            for (final (index, message) in messages.indexed) ...[
              if (index == 0 || !isSameLocalDay(messages[index - 1].createdAt, message.createdAt))
                ThreadDayLabel(text: dayText(message.createdAt, now)),
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _bubble(message, escalation.teacherName),
              ),
            ],
            for (final outgoing in state.outgoing)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: OutgoingBubble(message: outgoing, onRetry: () => _controller.retry(outgoing.clientMessageId)),
              ),
            if (!thread.isOpen)
              const Padding(
                padding: EdgeInsets.only(top: 8),
                child: GNote(
                  key: Key('escalation.resolvedNote'),
                  text:
                      "Murojaat hal qilingan. Kerak bo'lsa ustoz uni qayta ochadi; javob yozsangiz ham ota-onaga yetib "
                      'boradi.',
                ),
              ),
          ],
        ),
      ],
      dock: ThreadComposer(controller: _reply, onSend: _send, replies: leaderQuickReplies),
    );
  }

  /// Ota-ona — chapda; ustoz (adresat, `byName` yo'q) — chapda, «ustoz» yorlig'i bilan; rahbariyat (adresatdan boshqa
  /// xodim — `byName` bor) — o'ngda, ismi bilan.
  static Widget _bubble(ThreadMessage message, String teacherName) {
    if (message.author == MessageAuthor.parent) {
      return ThreadMessageBubble(
        message: message,
        mine: false,
        label: 'Ota-ona',
        labelColor: GColors.textMuted,
        semanticLabel: 'Ota-ona',
      );
    }
    final byName = message.byName;
    if (byName != null) {
      return ThreadMessageBubble(message: message, mine: true, label: byName, semanticLabel: byName);
    }
    final teacher = '${shortPersonName(teacherName)} · ustoz';
    return ThreadMessageBubble(
      message: message,
      mine: false,
      label: teacher,
      labelColor: GColors.sky,
      semanticLabel: '$teacherName, ustoz',
    );
  }
}
