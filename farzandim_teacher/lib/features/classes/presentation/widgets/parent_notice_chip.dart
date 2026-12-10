// «Darsda yo'q» ziddiyatida ota-onaga xabargacha qolgan vaqt belgisi (E23·c, Q03): «Ota-onaga 12 daq» — o'zi yangilanib
// turadi (varaq yoki ro'yxat bir necha daqiqa ochiq qolsa ham eskirmaydi); vaqti o'tgach — «Ota-onaga xabar ketdi».
// Boshqa turdagi ziddiyatda ota-onaga bunday xabar yo'q — hech narsa chizilmaydi.

import 'dart:async';

import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflict_texts.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Daqiqa sanog'i shu oraliqda qayta hisoblanadi.
const Duration _tick = Duration(seconds: 15);

class ParentNoticeChip extends ConsumerStatefulWidget {
  const ParentNoticeChip({required this.conflict, super.key, this.compact = false});

  final AttendanceConflict conflict;

  /// Ro'yxat qatori uchun qisqa yozuv («12 daq»).
  final bool compact;

  @override
  ConsumerState<ParentNoticeChip> createState() => _ParentNoticeChipState();
}

class _ParentNoticeChipState extends ConsumerState<ParentNoticeChip> {
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(_tick, (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final left = parentNoticeMinutesLeft(widget.conflict, ref.watch(attendanceClockProvider)());
    // Sanaladigan narsa qolmadi — taymer to'xtaydi.
    if (left == null || left == 0) _ticker?.cancel();
    return left == null ? const SizedBox.shrink() : parentNoticeChip(left, compact: widget.compact);
  }
}
