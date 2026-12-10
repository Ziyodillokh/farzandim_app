// Suhbat (TZ U13–U16, dizayn E10): ota-ona bilan yozishma, tezkor javoblar, javob maydoni; «Hal qilindi» / qayta
// ochish va «Rahbariyatga bildirish». Ochilganda o'qildi belgilanadi. Yuborilmagan javob pufakchasi bosilsa — qayta
// yuboriladi (o'sha `clientMessageId` bilan, ikkinchi xabar yaratilmaydi).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/messages/application/conversation_controller.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_parts.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Direktorning o'z suhbati allaqachon rahbariyatda — unga «Bildirish» ko'rsatilmaydi (server ham 409 qaytaradi).
const _directorRole = 'DIRECTOR';

class ThreadPage extends ConsumerStatefulWidget {
  const ThreadPage({required this.threadId, super.key, this.backTo = AppRoutes.messages});

  final String threadId;

  /// Orqada sahifa bo'lmasa (push yoki havola) — shu ro'yxatga (rahbar qobig'ida — rahbar «Xabarlar»i).
  final String backTo;

  @override
  ConsumerState<ThreadPage> createState() => _ThreadPageState();
}

class _ThreadPageState extends ConsumerState<ThreadPage> {
  final _reply = TextEditingController();
  final _scroll = ScrollController();
  bool _markedRead = false;
  bool _busy = false;
  String _shownSignature = '';

  ConversationController get _controller => ref.read(conversationProvider(widget.threadId).notifier);

  @override
  void dispose() {
    _reply.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Birinchi yuklangach — bir marta. O'qildi belgisi saqlanmasa, suhbat o'qilmagan bo'lib qoladi va keyingi ochilishda
  /// yana urinadi — xodimga xato ko'rsatilmaydi (xabarlar baribir ko'rinib turibdi).
  void _markReadOnce() {
    if (_markedRead) return;
    _markedRead = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      try {
        await _controller.markRead();
      } on ApiFailure {
        _markedRead = false;
      }
    });
  }

  /// Yozishma o'zgarsa (yangi xabar, yuborilgan javob, holat izohi) — pastga, oxiri ko'rinsin.
  void _scrollToEndOnChange(ConversationState state) {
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

  Future<void> _act(Future<void> Function() action, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await action();
      messenger.showSnackBar(SnackBar(content: Text(done)));
    } on ApiFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _toggleStatus(ParentThread thread) => thread.isOpen
      ? _act(() => _controller.setStatus(ThreadStatus.resolved), 'Murojaat hal qilindi deb belgilandi')
      : _act(() => _controller.setStatus(ThreadStatus.open), 'Murojaat qayta ochildi');

  Future<void> _escalate(ParentThread thread) async {
    final confirmed = await showGSheet<bool>(context, builder: (context) => _EscalateSheet(thread: thread));
    if (confirmed != true || !mounted) return;
    await _act(_controller.escalate, 'Suhbat rahbariyatga bildirildi');
  }

  void _back() => context.canPop() ? context.pop() : context.go(widget.backTo);

  @override
  Widget build(BuildContext context) {
    final conversation = ref.watch(conversationProvider(widget.threadId));
    final role = ref.watch(staffMeProvider).valueOrNull?.role;
    final value = conversation.valueOrNull;
    if (value != null) {
      _markReadOnce();
      _scrollToEndOnChange(value);
    }
    return Scaffold(
      backgroundColor: GColors.bg,
      body: switch (conversation) {
        AsyncValue(valueOrNull: final value?) => _conversation(value, role),
        AsyncError(:final error) when !conversation.isLoading => _failed(error),
        _ => GScreen(
          top: GTopBar(title: 'Suhbat', leading: _backButton()),
          children: const [
            Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
        ),
      },
    );
  }

  Widget _backButton() => GIconButton(
    key: const Key('thread.back'),
    icon: GIcons.arrowLeft,
    label: 'Orqaga',
    onPressed: _back,
  );

  Widget _failed(Object error) => GScreen(
    top: GTopBar(title: 'Suhbat', leading: _backButton()),
    children: [
      GNote(
        key: const Key('thread.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureText(error) : "Suhbatni ochib bo'lmadi.",
      ),
      GButton(
        label: 'Qayta urinish',
        kind: GButtonKind.ghost,
        onPressed: () => ref.invalidate(conversationProvider(widget.threadId)),
      ),
    ],
  );

  Widget _conversation(ConversationState state, String? role) {
    final thread = state.detail.thread;
    final canEscalate = thread.isOpen && !thread.isEscalated && role != null && role != _directorRole;
    final now = DateTime.now();
    return GScreen.slivers(
      controller: _scroll,
      top: ThreadHeader(
        thread: thread,
        topic: lastParentTopic(state.detail.messages),
        back: _backButton(),
        actions: [
          if (canEscalate)
            GIconButton(
              key: const Key('thread.escalate'),
              icon: GIcons.megaphoneSimple,
              label: 'Rahbariyatga bildirish',
              onPressed: _busy ? null : () => _escalate(thread),
            ),
          GIconButton(
            key: const Key('thread.status'),
            icon: thread.isOpen ? GIcons.checkCircle : GIcons.arrowCounterClockwise,
            label: thread.isOpen ? 'Hal qilindi' : 'Qayta ochish',
            onPressed: _busy ? null : () => _toggleStatus(thread),
          ),
        ],
      ),
      slivers: [
        SliverList.list(
          children: [
            if (thread.isEscalated)
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: GNote(
                  key: Key('thread.escalated'),
                  icon: GIcons.megaphoneSimple,
                  text: "Rahbariyatga bildirilgan — direktor bu suhbatni ko'radi va javob yoza oladi.",
                ),
              ),
            for (final (index, message) in state.detail.messages.indexed) ...[
              if (index == 0 || !isSameLocalDay(state.detail.messages[index - 1].createdAt, message.createdAt))
                ThreadDayLabel(text: dayText(message.createdAt, now)),
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _bubble(message),
              ),
            ],
            for (final outgoing in state.outgoing)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: OutgoingBubble(
                  message: outgoing,
                  onRetry: () => _controller.retry(outgoing.clientMessageId),
                ),
              ),
            if (!thread.isOpen)
              const Padding(
                padding: EdgeInsets.only(top: 8),
                child: GNote(
                  key: Key('thread.resolvedNote'),
                  text: 'Murojaat hal qilingan. Javob yozsangiz, ota-onaga baribir yetib boradi.',
                ),
              ),
          ],
        ),
      ],
      dock: ThreadComposer(controller: _reply, onSend: _send),
    );
  }

  /// Ustozning o'z suhbati: xodim xabari — o'ngda; adresatdan boshqa xodim (direktor) yozgan bo'lsa — uning ismi.
  static Widget _bubble(ThreadMessage message) {
    final mine = message.author == MessageAuthor.staff;
    return ThreadMessageBubble(
      message: message,
      mine: mine,
      label: mine ? message.byName : null,
      semanticLabel: mine ? (message.byName ?? 'Siz') : 'Ota-ona',
    );
  }
}

class _EscalateSheet extends StatelessWidget {
  const _EscalateSheet({required this.thread});

  final ParentThread thread;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Suhbatni rahbariyatga bildirasizmi?', style: GText.h2),
      const SizedBox(height: 12),
      Text(
        "Faqat shu bitta suhbat — ${thread.guardianName} bilan yozishma — direktorga ko'rinadi: u xabarlarni o'qiydi, "
        'ota-onaga javob yozishi va murojaatni hal qilingan deb belgilashi mumkin. Boshqa suhbatlaringiz avvalgidek faqat '
        'sizda qoladi.',
        style: GText.body,
      ),
      const SizedBox(height: 12),
      const GNote(kind: GNoteKind.warn, text: 'Bildirish auditga yoziladi va bekor qilinmaydi.'),
      const SizedBox(height: 16),
      GButton(
        key: const Key('thread.escalate.confirm'),
        label: 'Bildirish',
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 8),
      GButton(label: 'Bekor qilish', kind: GButtonKind.ghost, onPressed: () => Navigator.of(context).pop(false)),
    ],
  );
}
