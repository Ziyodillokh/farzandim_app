// Audit jurnali (D18) qatori: bo'lim belgisi, nima qilingani, kim · qachon va qayerdan (telefon / panel / tizim).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show tashkentClock;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:flutter/material.dart';

class AuditRow extends StatelessWidget {
  const AuditRow({required this.entry, super.key, this.myName});

  final AuditEntry entry;

  /// Joriy xodim ismi — o'z yozuvlari «Siz» bo'lib ko'rinadi.
  final String? myName;

  @override
  Widget build(BuildContext context) {
    final look = auditModuleLook(entry.module);
    final channel = channelName(entry.channel);
    final who = '${auditActorText(entry, myName: myName)} · ${tashkentClock(entry.at)}';
    return MergeSemantics(
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              GTile(icon: look.icon, hue: look.hue, size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(entry.summary.isEmpty ? 'Amal' : entry.summary, style: GText.itemTitle),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        if (entry.channel != AuditChannel.unknown) ...[
                          Semantics(
                            label: channel,
                            child: GIcon(channelIcon(entry.channel), size: 14, color: GColors.textFaint),
                          ),
                          const SizedBox(width: 5),
                        ],
                        Expanded(child: Text(who, style: GText.caption)),
                      ],
                    ),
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
