// «Xodimlar» (TZ U58, dizayn D12): kim ilovada, kim ulanmagan. Qidiruv (ism, lavozim, sinf) va saralash (Hammasi,
// Ulanmagan, Rahbariyat, Navbatchi, To'xtatilgan); qator — xodim varag'iga (D13). «Yangi xodim» — faqat direktor
// (`staff.manage`). Tepada «Bugun ilovada · 51 / 54» — bugun ilovani ochganlarning umumiy soni.
//
// «Ustoz kafolati»: ro'yxatda faqat holat (faol / ulanmagan / to'xtatilgan) — faollik sonlari, kim qachon kirgani yo'q.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show StudentRow;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot, nbsp;
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum StaffFilter { all, notConnected, leaders, duty, suspended }

String staffFilterTitle(StaffFilter filter) => switch (filter) {
  StaffFilter.all => 'Hammasi',
  StaffFilter.notConnected => 'Ulanmagan',
  StaffFilter.leaders => 'Rahbariyat',
  StaffFilter.duty => 'Navbatchi',
  StaffFilter.suspended => "To'xtatilgan",
};

bool staffMatches(StaffListItem item, StaffFilter filter) => switch (filter) {
  StaffFilter.all => true,
  StaffFilter.notConnected => item.active && !item.appConnected,
  StaffFilter.leaders => StaffRole.isLeader(item.role),
  StaffFilter.duty => item.role == StaffRole.duty,
  StaffFilter.suspended => !item.active,
};

/// «Bugun ilovada · 51 / 54» — faqat umumiy son.
String staffInAppText(StaffDirectory directory) =>
    'Bugun ilovada$dot${directory.inAppToday}$nbsp/$nbsp${directory.total}';

class StaffPage extends ConsumerStatefulWidget {
  const StaffPage({super.key});

  @override
  ConsumerState<StaffPage> createState() => _StaffPageState();
}

class _StaffPageState extends ConsumerState<StaffPage> {
  final _query = TextEditingController();
  StaffFilter _filter = StaffFilter.all;

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    ref.invalidate(leaderStaffListProvider);
    try {
      await ref.read(leaderStaffListProvider.future);
    } on ApiFailure {
      return;
    }
  }

  bool _found(StaffListItem item) {
    final query = _query.text.trim().toLowerCase();
    if (query.isEmpty) return true;
    return item.fullName.toLowerCase().contains(query) ||
        item.position.toLowerCase().contains(query) ||
        item.classNames.any((name) => name.toLowerCase().contains(query));
  }

  @override
  Widget build(BuildContext context) {
    final canAdd = leaderCan(ref.watch(staffMeProvider).valueOrNull, LeaderPermission.staffManage);
    return ManageScaffold(
      title: 'Xodimlar',
      fallback: AppRoutes.leaderManage,
      onRefresh: _refresh,
      dock: canAdd
          ? GButton(
              key: const Key('staff.add'),
              label: 'Yangi xodim',
              icon: GIcons.userPlus,
              onPressed: () => context.push(AppRoutes.leaderNewStaff),
            )
          : null,
      children: leaderStateChildren(
        value: ref.watch(leaderStaffListProvider),
        keyPrefix: 'staff',
        onRetry: _refresh,
        content: _content,
      ),
    );
  }

  List<Widget> _content(StaffDirectory directory) {
    final counts = {
      for (final filter in StaffFilter.values) filter: directory.items.where((i) => staffMatches(i, filter)).length,
    };
    final rows = [
      for (final item in directory.items)
        if (staffMatches(item, _filter) && _found(item)) item,
    ];
    return [
      GGlass(
        key: const Key('staff.summary'),
        child: Row(
          children: [
            const GTile(icon: GIcons.deviceMobile, hue: GHue.green, size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(staffInAppText(directory), key: const Key('staff.summary.connected'), style: GText.itemTitle),
                  const SizedBox(height: 2),
                  Text(
                    'Telefoni ulangan$dot${directory.connected}$nbsp/$nbsp${directory.total}',
                    key: const Key('staff.summary.linked'),
                    style: GText.caption,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      GTextField(
        key: const Key('staff.search'),
        label: 'Qidiruv',
        hint: 'Ism, lavozim yoki sinf',
        controller: _query,
        textInputAction: TextInputAction.search,
        onChanged: (_) => setState(() {}),
      ),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final filter in StaffFilter.values)
            if (filter == StaffFilter.all || (counts[filter] ?? 0) > 0)
              PickChip(
                key: Key('staff.filter.${filter.name}'),
                label: '${staffFilterTitle(filter)}$dot${counts[filter]}',
                selected: _filter == filter,
                onTap: () => setState(() => _filter = filter),
              ),
        ],
      ),
      if (rows.isEmpty)
        const GNote(key: Key('staff.empty'), kind: GNoteKind.plain, text: 'Hech kim topilmadi.')
      else
        GList(children: [for (final item in rows) _StaffRow(item: item)]),
    ];
  }
}

class _StaffRow extends StatelessWidget {
  const _StaffRow({required this.item});

  final StaffListItem item;

  @override
  Widget build(BuildContext context) {
    final status = staffStatus(active: item.active, appConnected: item.appConnected);
    return StudentRow(
      key: Key('staff.row.${item.id}'),
      studentId: item.id,
      name: item.fullName,
      subtitle: staffSubtitle(item),
      status: GChip(label: status.label, kind: status.kind),
      semanticHint: "Xodim varag'ini ochish",
      onTap: () => context.push(AppRoutes.leaderStaffMember(item.id)),
    );
  }
}
