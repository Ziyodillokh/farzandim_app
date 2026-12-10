// «Xabarlar» qatorlari (dizayn D06): suhbat (ota-ona, o'quvchi va sinf, mavzu, oxirgi xabar; ustoz bildirgan bo'lsa —
// kim yubordi) va e'lon (sarlavha, matn, kimga, qachon, qamrov). Ism — bitta qatorda (katta shriftda ikkita), so'z
// o'rtasidan uzilmaydi; mavzu va belgilar sig'masa — pastki qatorga tushadi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, studentNameStyle, usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel;
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:farzandim_teacher/features/messages/presentation/messages_page.dart' show TopicTag;
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart';
import 'package:flutter/material.dart';

/// «Aziza · 6-B» — sinf nomi bo'linmaydi.
String leaderStudentLine(ParentThread thread) =>
    thread.className.isEmpty ? thread.studentName : '${thread.studentName} · ${classLabel(thread.className)}';

class LeaderThreadRow extends StatelessWidget {
  const LeaderThreadRow({
    required this.thread,
    required this.staffPrefix,
    required this.onTap,
    super.key,
    this.via,
    this.showUnread = false,
  });

  final ParentThread thread;

  /// Oxirgi xabar xodimniki bo'lsa — oldidan («Siz: », «Javob: »).
  final String staffPrefix;
  final VoidCallback onTap;

  /// Ustoz bildirgan suhbat: «Tosheva M. yubordi · 09:40».
  final String? via;

  /// O'qilmagan belgisi (faqat rahbarning o'z suhbatlarida — bildirilganlarda server hisob bermaydi).
  final bool showUnread;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    final lines = large ? 2 : 1;
    final unread = showUnread && thread.unread > 0;
    final preview = thread.preview;
    final topic = preview?.topic;
    final previewText = preview == null
        ? ''
        : preview.author == MessageAuthor.staff
        ? '$staffPrefix${preview.text}'
        : preview.text;
    final via = this.via;
    final time = Text(listTimeText(thread.lastMessageAt, DateTime.now()), style: GText.meta);
    return MergeSemantics(
      child: GPressable(
        onTap: onTap,
        pressedScale: .985,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GAvatar(initials: initialsOf(thread.guardianName), hue: avatarHue(thread.guardianName)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: WordSafeText(
                            thread.guardianName,
                            maxLines: lines,
                            style: studentNameStyle.copyWith(
                              color: unread || via != null ? GColors.text : GColors.textLabel,
                            ),
                          ),
                        ),
                        // Katta shriftda vaqt pastki qatorga — ism butun kenglikni oladi.
                        if (!large) ...[const SizedBox(width: 8), time],
                      ],
                    ),
                    const SizedBox(height: 3),
                    Wrap(
                      spacing: 8,
                      runSpacing: 2,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        WordSafeText(leaderStudentLine(thread), maxLines: lines, style: GText.caption),
                        if (topic != null) TopicTag(topic: topic),
                        if (large) time,
                      ],
                    ),
                    if (previewText.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              previewText,
                              maxLines: lines,
                              overflow: TextOverflow.ellipsis,
                              style: GText.onest(14, color: GColors.textBody),
                            ),
                          ),
                          if (unread) ...[
                            const SizedBox(width: 8),
                            Semantics(
                              label: "${thread.unread} ta o'qilmagan",
                              child: Container(
                                key: Key('messages.unread.${thread.id}'),
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(color: GColors.primary, shape: BoxShape.circle),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                    if (via != null) ...[
                      const SizedBox(height: 5),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Padding(
                            padding: EdgeInsets.only(top: 2),
                            child: GIcon(GIcons.arrowBendUpRight, size: 13, color: GColors.link),
                          ),
                          const SizedBox(width: 5),
                          Expanded(
                            child: Text(
                              via,
                              maxLines: lines,
                              overflow: TextOverflow.ellipsis,
                              style: GText.onest(13, color: GColors.link),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// E'lon: bosilsa — to'liq matn (alohida sahifa yo'q: server e'lonni bittalab bermaydi).
class AnnouncementRow extends StatefulWidget {
  const AnnouncementRow({required this.announcement, super.key});

  final Announcement announcement;

  @override
  State<AnnouncementRow> createState() => _AnnouncementRowState();
}

class _AnnouncementRowState extends State<AnnouncementRow> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final item = widget.announcement;
    final now = DateTime.now();
    final reach = announcementReach(item);
    final author = item.authorName;
    return MergeSemantics(
      child: GPressable(
        onTap: () => setState(() => _expanded = !_expanded),
        pressedScale: .985,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (item.urgent || item.isScheduled) ...[
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    if (item.urgent) const GChip(label: 'Shoshilinch', kind: GChipKind.sos, icon: GIcons.siren),
                    if (item.isScheduled)
                      const GChip(label: 'Tanaffusni kutmoqda', kind: GChipKind.warn, icon: GIcons.clock),
                  ],
                ),
                const SizedBox(height: 8),
              ],
              if (item.title.isNotEmpty)
                Text(
                  item.title,
                  maxLines: _expanded ? null : 2,
                  overflow: _expanded ? null : TextOverflow.ellipsis,
                  style: GText.itemTitle,
                ),
              if (item.body.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  item.body,
                  maxLines: _expanded ? null : 3,
                  overflow: _expanded ? null : TextOverflow.ellipsis,
                  style: GText.onest(14, color: GColors.textBody),
                ),
              ],
              const SizedBox(height: 8),
              Wrap(
                spacing: 14,
                runSpacing: 4,
                children: [
                  _Meta(
                    icon: item.target.toGuardians ? GIcons.users : GIcons.usersThree,
                    text: audienceText(item.target, item.audienceNames, includeStudents: item.includeStudents),
                  ),
                  _Meta(icon: GIcons.clock, text: announcementWhen(item, now)),
                  if (reach != null) _Meta(icon: GIcons.checks, text: reach),
                  if (author != null) _Meta(icon: GIcons.user, text: shortPersonName(author)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta({required this.icon, required this.text});

  final GIconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.only(top: 2),
        child: GIcon(icon, size: 14, color: GColors.textMuted),
      ),
      const SizedBox(width: 5),
      Flexible(child: Text(text, style: GText.caption)),
    ],
  );
}
