// ─────────────────────────────────────────────────────────────────────
// SchoolContactScreen — maktab xodimi sahifasi
// ─────────────────────────────────────────────────────────────────────
//
// Xodim kartasi (rol, lavozim, nima bo'yicha yozish mumkin), psixolog
// uchun maxfiylik eslatmasi, mavjud yozishma va rolga mos shablonlar.
// Shablon bosilsa — tayyor matn bilan yozish varag'i; "O'zim yozaman" —
// bo'sh matn.

import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim/core/routing/app_routes.dart';
import 'package:farzandim/features/school/data/models/school_connect.dart';
import 'package:farzandim/features/school/data/school_failure.dart';
import 'package:farzandim/features/school/presentation/providers/school_connect_providers.dart';
import 'package:farzandim/features/school/presentation/widgets/compose_sheet.dart';
import 'package:farzandim/features/school/presentation/widgets/connect_style.dart';
import 'package:farzandim/features/school/presentation/widgets/school_kit.dart';
import 'package:farzandim/features/school/presentation/widgets/school_sheet.dart';
import 'package:farzandim/features/school/presentation/widgets/school_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:solar_icons/solar_icons.dart';

class SchoolContactScreen extends ConsumerWidget {
  const SchoolContactScreen({
    required this.staffId,
    required this.studentId,
    super.key,
  });

  final String staffId;
  final String studentId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contacts = ref.watch(schoolContactsProvider(studentId));
    final body = contacts.when(
      loading: () => const SchoolLoadingView(),
      error: (error, _) => SchoolErrorView(
        error: SchoolFailure.fromError(error),
        onRetry: () => ref.invalidate(schoolContactsProvider(studentId)),
      ),
      data: (data) {
        final contact = data.contacts
            .where((c) => c.staffId == staffId)
            .firstOrNull;
        if (contact == null) {
          return SchoolMessageView(
            icon: SolarIconsBold.userCross,
            title: 'school.connect.unavailable'.tr(),
            message: 'school.errors.contactUnavailable'.tr(),
          );
        }
        return _ContactBody(contact: contact, student: data.student);
      },
    );
    return SchoolScaffold(title: 'school.connect.title'.tr(), body: body);
  }
}

class _ContactBody extends StatelessWidget {
  const _ContactBody({required this.contact, required this.student});

  final SchoolContact contact;
  final ConnectStudent student;

  @override
  Widget build(BuildContext context) {
    final color = roleColor(contact.role);
    final threadId = contact.threadId;
    final topics = topicsFor(contact.role);
    void compose(ContactTopic topic, {String? prefill}) => unawaited(
      showComposeSheet(
        context,
        contact: contact,
        student: student,
        topic: topic,
        prefill: prefill,
      ),
    );

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 6, 14, 32),
      children: [
        _Hero(contact: contact, student: student, color: color),
        if (contact.isConfidential) ...[
          const SizedBox(height: 12),
          SchoolNote(
            icon: SolarIconsBold.lockKeyhole,
            text: 'school.connect.confidential'.tr(),
          ),
        ],
        if (threadId != null) ...[
          const SizedBox(height: 12),
          SkCard(
            onTap: () =>
                unawaited(context.push(AppRoutes.schoolThreadPath(threadId))),
            accent: contact.unread > 0 ? SK.blue : null,
            padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
            child: Row(
              children: [
                const SkIconBubble(
                  icon: SolarIconsBold.chatRoundDots,
                  size: 40,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'school.connect.openChat'.tr(),
                    style: skText(14.5, w: FontWeight.w600),
                  ),
                ),
                if (contact.unread > 0)
                  SkTag(label: 'school.connect.newReply'.tr(), color: SK.blue)
                else
                  const Icon(
                    SolarIconsOutline.altArrowRight,
                    size: 20,
                    color: SK.faint,
                  ),
              ],
            ),
          ),
        ],
        SkSectionLabel('school.connect.chooseTopic'.tr()),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: 1.62,
          children: [
            for (final topic in topics)
              _TopicTile(topic: topic, onTap: () => compose(topic)),
          ],
        ),
        const SizedBox(height: 10),
        SkCard(
          onTap: () => compose(ContactTopic.other),
          padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
          child: Row(
            children: [
              SkIconBubble(
                icon: topicIcon(ContactTopic.other),
                color: SK.dim,
                size: 40,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ContactTopic.other.titleKey.tr(),
                      style: skText(14.5, w: FontWeight.w600, height: 1.3),
                    ),
                    Text(
                      'school.connect.writeOwnHint'.tr(),
                      style: skText(12.5, c: SK.dim, height: 1.4),
                    ),
                  ],
                ),
              ),
              const Icon(
                SolarIconsOutline.altArrowRight,
                size: 20,
                color: SK.faint,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({
    required this.contact,
    required this.student,
    required this.color,
  });

  final SchoolContact contact;
  final ConnectStudent student;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return SkCard(
      tint: color,
      padding: const EdgeInsets.fromLTRB(18, 20, 18, 18),
      child: Column(
        children: [
          SkAvatar(name: contact.fullName, color: color, size: 76),
          const SizedBox(height: 14),
          Text(
            contact.fullName,
            textAlign: TextAlign.center,
            style: skDisplay(19, w: FontWeight.w500),
          ),
          const SizedBox(height: 8),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: [
              SkTag(
                label: contact.role.labelKey.tr(),
                color: color,
                icon: roleIcon(contact.role),
              ),
              if (contact.position.isNotEmpty &&
                  contact.position != contact.role.labelKey.tr())
                SkTag(label: contact.position, color: SK.dim),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            'school.connect.roleHint.${contact.role.name}'.tr(),
            textAlign: TextAlign.center,
            style: skText(13, c: SK.dim, height: 1.45),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.04),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: SK.hairline),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(SolarIconsBold.userRounded, size: 15, color: SK.dim),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    'school.connect.aboutStudent'.tr(
                      namedArgs: {
                        'name': student.name,
                        'className': student.className,
                      },
                    ),
                    style: skText(12.5, c: SK.dim, height: 1.3),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TopicTile extends StatelessWidget {
  const _TopicTile({required this.topic, required this.onTap});

  final ContactTopic topic;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = topicColor(topic);
    return SkCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SkIconBubble(icon: topicIcon(topic), color: color, size: 40),
          const Spacer(),
          Text(
            topic.titleKey.tr(),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: skText(14, w: FontWeight.w600, height: 1.3),
          ),
        ],
      ),
    );
  }
}
