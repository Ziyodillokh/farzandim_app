// Maktab tabidagi "Maktab bilan bog'lanish" kartasi (yangi javoblar soni).

import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim/core/routing/app_routes.dart';
import 'package:farzandim/features/school/presentation/providers/school_connect_providers.dart';
import 'package:farzandim/features/school/presentation/widgets/school_kit.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:solar_icons/solar_icons.dart';

class SchoolConnectCard extends ConsumerWidget {
  const SchoolConnectCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(schoolThreadsUnreadProvider);
    return SkCard(
      tint: SK.blue,
      onTap: () => unawaited(context.push(AppRoutes.schoolContacts)),
      semanticsLabel: 'school.connect.cardTitle'.tr(),
      padding: const EdgeInsets.fromLTRB(16, 16, 14, 16),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF3C82FF), SK.blue],
              ),
              boxShadow: [
                BoxShadow(
                  color: SK.blue.withValues(alpha: 0.45),
                  blurRadius: 18,
                  spreadRadius: -4,
                ),
              ],
            ),
            child: const Icon(
              SolarIconsBold.chatRoundDots,
              size: 26,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'school.connect.cardTitle'.tr(),
                  style: skText(15.5, w: FontWeight.w600, height: 1.3),
                ),
                const SizedBox(height: 2),
                Text(
                  unread > 0
                      ? 'school.connect.newReplies'.tr(
                          namedArgs: {'count': '$unread'},
                        )
                      : 'school.connect.cardBody'.tr(),
                  style: skText(
                    12.5,
                    c: unread > 0 ? SK.sky : SK.dim,
                    w: unread > 0 ? FontWeight.w600 : FontWeight.w400,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          const Icon(
            SolarIconsOutline.altArrowRight,
            size: 20,
            color: SK.faint,
          ),
        ],
      ),
    );
  }
}
