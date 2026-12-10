// Suhbat ekranining umumiy qismlari (dizayn E10, D07): sarlavha, kun ajratgichi, xabar pufaklari, yuborilayotgan javob
// va javob maydoni. Ustozning suhbati (`thread_page.dart`) ham, rahbarga bildirilgan suhbat (rahbar qobig'i) ham shu
// qismlardan quriladi — kim «men» ekanini va yorliqni ekran o'zi beradi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/messages/application/conversation_controller.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:farzandim_teacher/features/messages/presentation/messages_page.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';

/// Ota-onaning oxirgi murojaati mavzusi (sarlavhada).
ParentTopic? lastParentTopic(List<ThreadMessage> messages) =>
    messages.reversed.where((m) => m.author == MessageAuthor.parent && m.topic != null).firstOrNull?.topic;

bool isSameLocalDay(DateTime a, DateTime b) {
  final x = a.toLocal();
  final y = b.toLocal();
  return x.year == y.year && x.month == y.month && x.day == y.day;
}

/// Ota-ona, o'quvchi va sinf, oxirgi mavzu; o'ngda — amallar.
class ThreadHeader extends StatelessWidget {
  const ThreadHeader({required this.thread, required this.back, required this.actions, super.key, this.topic});

  final ParentThread thread;
  final ParentTopic? topic;
  final Widget back;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final topic = this.topic;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: Row(
        children: [
          back,
          const SizedBox(width: 10),
          GAvatar(initials: initialsOf(thread.guardianName), hue: avatarHue(thread.guardianName), size: 36),
          const SizedBox(width: 10),
          Expanded(
            child: Semantics(
              header: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    thread.guardianName,
                    key: const Key('thread.title'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GText.onest(15, weight: FontWeight.w600),
                  ),
                  const SizedBox(height: 2),
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          '${studentLine(thread)} · ${relationLabel(thread.relation)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: GText.caption,
                        ),
                      ),
                      if (topic != null) ...[const SizedBox(width: 8), Flexible(child: TopicTag(topic: topic))],
                    ],
                  ),
                ],
              ),
            ),
          ),
          for (final action in actions) ...[const SizedBox(width: 6), action],
        ],
      ),
    );
  }
}

/// Yozishmadagi kun ajratgichi («Bugun», «Kecha», sana).
class ThreadDayLabel extends StatelessWidget {
  const ThreadDayLabel({required this.text, super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8, bottom: 12),
    child: Center(child: Text(text, style: GText.meta)),
  );
}

/// Serverdagi xabar. [mine] — o'ngda (ekran egasi tomoni) va «yuborildi / o'qildi» belgisi bilan; [label] — matn ustida
/// kim yozgani (rangi [labelColor]); [semanticLabel] — ekran o'quvchiga kim yozgani (ko'zda — chap / o'ng va rang).
class ThreadMessageBubble extends StatelessWidget {
  const ThreadMessageBubble({
    required this.message,
    required this.mine,
    required this.semanticLabel,
    super.key,
    this.label,
    this.labelColor = GColors.link,
  });

  final ThreadMessage message;
  final bool mine;
  final String semanticLabel;
  final String? label;
  final Color labelColor;

  @override
  Widget build(BuildContext context) {
    final label = this.label;
    return Semantics(
      label: semanticLabel,
      child: GBubble(
        key: Key('thread.message.${message.id}'),
        mine: mine,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (label != null) ...[
              Text(
                label,
                style: GText.onest(12, weight: FontWeight.w600, color: labelColor),
              ),
              const SizedBox(height: 2),
            ],
            Text(message.body),
            const SizedBox(height: 4),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(clockText(message.createdAt), style: GText.meta),
                if (mine) ...[
                  const SizedBox(width: 4),
                  Semantics(
                    label: message.seen ? "O'qildi" : 'Yuborildi',
                    child: GIcon(
                      message.seen ? GIcons.checks : GIcons.check,
                      size: 15,
                      color: message.seen ? GColors.sky : GColors.textMuted,
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Hali serverda yo'q javob: «Yuborilmoqda…» yoki «Yuborilmadi · qayta urinish uchun bosing» (bosilsa — [onRetry]).
class OutgoingBubble extends StatelessWidget {
  const OutgoingBubble({required this.message, required this.onRetry, super.key});

  final OutgoingMessage message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final failed = message.state == OutgoingState.failed;
    final failure = message.failure;
    final bubble = GBubble(
      key: Key('thread.outgoing.${message.clientMessageId}'),
      mine: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message.body),
          const SizedBox(height: 4),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              GIcon(
                failed ? GIcons.warningCircle : GIcons.clock,
                size: 15,
                color: failed ? GColors.errorText : GColors.textMuted,
              ),
              const SizedBox(width: 4),
              Flexible(
                child: Text(
                  failed ? 'Yuborilmadi · qayta urinish uchun bosing' : 'Yuborilmoqda…',
                  style: failed ? GText.error : GText.meta,
                ),
              ),
            ],
          ),
          if (failed && failure != null) ...[
            const SizedBox(height: 2),
            Text(failureText(failure), style: GText.meta),
          ],
        ],
      ),
    );
    if (!failed) return bubble;
    // Nom — pufakchadagi matnning o'zi («Yuborilmadi · qayta urinish uchun bosing» bilan).
    return GPressable(
      key: Key('thread.retry.${message.clientMessageId}'),
      onTap: onRetry,
      child: bubble,
    );
  }
}

/// Tezkor javoblar (bosilganda maydonga qo'yiladi — tahrir qilib yuboriladi) va javob maydoni.
class ThreadComposer extends StatelessWidget {
  const ThreadComposer({required this.controller, required this.onSend, super.key, this.replies = quickReplies});

  final TextEditingController controller;
  final VoidCallback onSend;
  final List<String> replies;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      SizedBox(
        height: GSpace.minTap,
        child: ListView.separated(
          key: const Key('thread.quick'),
          scrollDirection: Axis.horizontal,
          itemCount: replies.length,
          separatorBuilder: (_, _) => const SizedBox(width: 8),
          itemBuilder: (context, index) => GPressable(
            key: Key('thread.quick.$index'),
            semanticLabel: replies[index],
            onTap: () => controller
              ..text = replies[index]
              ..selection = TextSelection.collapsed(offset: replies[index].length),
            child: Center(child: GChip(label: replies[index])),
          ),
        ),
      ),
      const SizedBox(height: 12),
      Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: GTextField(
              key: const Key('thread.reply'),
              label: 'Javob',
              hint: 'Javobingizni yozing…',
              controller: controller,
              multiline: true,
              maxLength: staffReplyMax,
              textCapitalization: TextCapitalization.sentences,
            ),
          ),
          const SizedBox(width: 10),
          GIconButton(
            key: const Key('thread.send'),
            icon: GIcons.paperPlaneRight,
            label: 'Yuborish',
            onPressed: onSend,
          ),
        ],
      ),
    ],
  );
}
