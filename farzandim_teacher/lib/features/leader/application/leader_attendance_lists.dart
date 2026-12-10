// «Davomat» (D04) «Kechikdi» va «Kelmadi» bo'limlari: bugun shu holatdagi o'quvchilar butun maktab bo'yicha, sahifalab
// («Yana ko'rsatish»). Har holat — alohida ro'yxat; bo'lim yopilsa xotiradan chiqadi.

import 'package:farzandim_teacher/features/leader/application/leader_paging.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class AttendanceListController extends LeaderPagedController<AttendanceListRow, AttendanceListStatus> {
  @override
  Future<LeaderPage<AttendanceListRow>> fetch(AttendanceListStatus arg, int page) =>
      ref.read(leaderRepositoryProvider).attendanceStudents(arg, page: page);

  @override
  String idOf(AttendanceListRow item) => item.studentId;
}

final AutoDisposeAsyncNotifierProviderFamily<
  AttendanceListController,
  LeaderPage<AttendanceListRow>,
  AttendanceListStatus
>
attendanceListProvider = AsyncNotifierProvider.autoDispose
    .family<AttendanceListController, LeaderPage<AttendanceListRow>, AttendanceListStatus>(
      AttendanceListController.new,
    );
