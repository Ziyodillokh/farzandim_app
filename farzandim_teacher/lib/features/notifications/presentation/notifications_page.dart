// Bildirishnomalar (TZ U44): lenta, o'qilmaganlar belgisi, «Hammasini o'qildi». Matnlar — panel bilan bir xil
// (`school-panel/src/i18n/uz/notifications.ts`); noma'lum tur yoki to'lmagan o'rinbosar — toifa nomi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class NotificationsPage extends ConsumerStatefulWidget {
  const NotificationsPage({super.key});

  @override
  ConsumerState<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends ConsumerState<NotificationsPage> {
  /// Server tasdiqlaguncha o'qildi deb ko'rsatiladiganlar (`id@at`) — bosilgan zahoti belgi yo'qoladi.
  final Set<String> _readNow = {};
  bool _allReadNow = false;

  static String _keyOf(StaffNotification item) => '${item.id}@${item.atRaw}';

  bool _isRead(StaffNotification item) => item.read || _allReadNow || _readNow.contains(_keyOf(item));

  /// Xato bo'lsa — lentaning o'zida ko'rinadi (bu yerda tashqariga otilmaydi).
  Future<void> _refresh() async {
    ref.invalidate(notificationsProvider);
    try {
      await ref.read(notificationsProvider.future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _markRead(StaffNotification item) {
    final key = _keyOf(item);
    return _optimistic(
      apply: () => _readNow.add(key),
      undo: () => _readNow.remove(key),
      send: (repo) => repo.markRead([item]),
    );
  }

  Future<void> _markAllRead() => _optimistic(
    apply: () => _allReadNow = true,
    undo: () => _allReadNow = false,
    send: (repo) => repo.markAllRead(),
  );

  /// Belgi darhol qo'yiladi; server rad etsa — faqat shu so'rovniki qaytadi. Server holati qayta kelgach (yoki kelmasa
  /// ham) vaqtinchalik belgi olib tashlanadi — keyin kelgan yangi bildirishnoma o'qilgan ko'rinmasin. Sahifa yopilsa ham
  /// lenta yangilanadi (bosh sahifadagi qo'ng'iroqcha nuqtasi shu lentadan).
  Future<void> _optimistic({
    required VoidCallback apply,
    required VoidCallback undo,
    required Future<void> Function(NotificationsRepository repo) send,
  }) async {
    final container = ProviderScope.containerOf(context, listen: false);
    final messenger = ScaffoldMessenger.of(context);
    setState(apply);
    try {
      await send(container.read(notificationsRepositoryProvider));
    } on ApiFailure catch (error) {
      if (!mounted) return;
      setState(undo);
      messenger.showSnackBar(SnackBar(content: Text(failureText(error))));
      return;
    }
    container.invalidate(notificationsProvider);
    try {
      await container.read(notificationsProvider.future);
    } on ApiFailure {
      // Lenta xatosi sahifaning o'zida ko'rinadi.
    }
    if (mounted) setState(undo);
  }

  @override
  Widget build(BuildContext context) {
    final feed = ref.watch(notificationsProvider);
    final hasUnread = feed.valueOrNull?.any((n) => !_isRead(n)) ?? false;
    // Tablar ustidan ochiladi — o'z Scaffold'i bo'lmasa xato xabari (SnackBar) ostidagi qobiqda ko'rinmay qolardi.
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        onRefresh: _refresh,
        top: GTopBar(
          title: 'Bildirishnomalar',
          leading: GIconButton(
            key: const Key('notifications.back'),
            icon: GIcons.arrowLeft,
            label: 'Orqaga',
            // Push yoki havola orqali ochilgan bo'lsa orqada sahifa yo'q — `/` ga: u xodimning o'z qobig'i bosh
            // sahifasiga olib boradi (o'qituvchi — «Bugun», rahbar — «Maktab»).
            onPressed: () => context.canPop() ? context.pop() : context.go(AppRoutes.home),
          ),
          actions: [
            if (hasUnread)
              GIconButton(
                key: const Key('notifications.readAll'),
                icon: GIcons.checks,
                label: "Hammasini o'qildi",
                onPressed: _markAllRead,
              ),
          ],
        ),
        children: switch (feed) {
          AsyncData(:final value) when value.isEmpty => const [
            GNote(
              key: Key('notifications.empty'),
              text: "Hozircha bildirishnoma yo'q. Yangi xabar, so'rov yoki e'lon kelganda shu yerda ko'rinadi.",
            ),
          ],
          AsyncData(:final value) => [
            GList(
              children: [
                for (final item in value)
                  if (_isRead(item))
                    _NotificationRow(item: item, read: true)
                  else
                    _NotificationRow(item: item, read: false, onTap: () => _markRead(item)),
              ],
            ),
          ],
          AsyncError(:final error) when !feed.isLoading => [
            GNote(
              key: const Key('notifications.error'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Bildirishnomalarni yuklab bo'lmadi.",
            ),
            GButton(label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: _refresh),
          ],
          _ => const [
            Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
        },
      ),
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow({required this.item, required this.read, this.onTap});

  final StaffNotification item;
  final bool read;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final hue = switch (item.tone) {
      NotificationTone.destructive => GHue.rose,
      NotificationTone.warning => GHue.gold,
      NotificationTone.success => GHue.green,
      NotificationTone.info => GHue.blue,
    };
    final subject = item.subject;
    return GListItem(
      key: Key('notifications.item.${item.id}'),
      leading: GTile(icon: _iconOf(item.kind), hue: read ? GHue.slate : hue, size: 40),
      title: notificationTitle(item),
      subtitle: [if (subject != null && subject.isNotEmpty) subject, _when(item.at)].join(' · '),
      trailing: read ? null : const GChip(label: 'Yangi', kind: GChipKind.info),
      onTap: onTap,
      showChevron: false,
    );
  }
}

/// Bildirishnoma sarlavhasi (panel matnlari bilan bir xil).
String notificationTitle(StaffNotification item) {
  final params = {
    ...item.params,
    if (item.kind == 'STAFF_ANNOUNCEMENT') 'urgentMark': item.params['urgent'] == '1' ? 'Shoshilinch — ' : '',
  };
  final template = _titles[item.kind];
  final category = _categories[item.kind] ?? 'Bildirishnoma';
  if (template == null) return category;
  final filled = template.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) => params[m[1]] ?? m[0]!);
  return filled.contains(RegExp(r'\{\w+\}')) ? category : filled;
}

String _when(DateTime at) {
  final now = DateTime.now();
  String two(int v) => v.toString().padLeft(2, '0');
  final time = '${two(at.hour)}:${two(at.minute)}';
  final sameDay = at.year == now.year && at.month == now.month && at.day == now.day;
  return sameDay ? 'Bugun, $time' : '${two(at.day)}.${two(at.month)}, $time';
}

GIconData _iconOf(String kind) => switch (kind) {
  'PARENT_MESSAGE' => GIcons.chatsCircle,
  'STUDENT_STEPPED_OUT' || 'EARLY_EXIT_PENDING' => GIcons.doorOpen,
  'STUDENT_RETURNED' => GIcons.signIn,
  'STAFF_ANNOUNCEMENT' || 'MESSAGE_SENT' => GIcons.megaphoneSimple,
  'EMERGENCY' || 'CARE_URGENT' => GIcons.siren,
  'SAFETY_SIGNAL' => GIcons.shieldCheck,
  'TEST_COMPLETED' => GIcons.brain,
  'TEACHER_DATA_ISSUE' => GIcons.calendarBlank,
  _ => GIcons.bell,
};

const _titles = <String, String>{
  'SAFETY_SIGNAL': "Xavfsizlik signali: e'tibor talab etiladi",
  'TEST_COMPLETED': "{count} ta o'quvchi testni yakunladi",
  'EARLY_EXIT_PENDING': "{name} ({className}) — {time} da erta ketish so'rovi",
  'VERIFICATION_OPEN': "{name} to'lovni tekshirishni so'radi",
  'CARE_NEW': 'Yangi murojaat — {className}',
  'CARE_URGENT': 'Shoshilinch murojaat — {className}',
  'MESSAGE_SENT': '«{title}» — {recipients} ta oluvchiga yuborildi',
  'EMERGENCY': 'Favqulodda rejim faol',
  'DATA_DELETION_REQUEST': '{studentName} ({className}) maʼlumotlarini oʻchirishni soʻradi',
  'CHILD_RECOVERY_REQUEST': '{studentName} ({className}) kirish parolini tiklashni soʻradi',
  'LINK_REVIEW': '{studentName} ({className}) maktabga ulanishi tekshiruvni kutmoqda',
  'LINK_CORRECTION': '{studentName} ({className}) maktab yoki sinf notoʻgʻri ekanini bildirdi',
  'GUARDIAN_REVIEW': '{studentName} ({className}) uchun ota-ona kodni kiritdi — vasiylikni tasdiqlash kerak',
  'PARENT_MESSAGE': '{name} ({className}) ota-onasidan yangi xabar',
  'STUDENT_STEPPED_OUT': '{studentName} ({className}) dars vaqtida maktabdan chiqdi — {time}',
  'STUDENT_RETURNED': '{studentName} ({className}) maktabga qaytdi — {time}',
  'STAFF_DELETION_REQUEST': '{name} hisobini oʻchirishni soʻradi — 30 kundan keyin maʼlumotlari oʻchiriladi',
  'STAFF_ANNOUNCEMENT': "{urgentMark}{byName} e'loni: «{title}»",
};

const _categories = <String, String>{
  'SAFETY_SIGNAL': 'Xavfsizlik',
  'TEST_COMPLETED': 'Test',
  'EARLY_EXIT_PENDING': 'Erta ketish',
  'VERIFICATION_OPEN': "To'lov",
  'CARE_NEW': 'Murojaat',
  'CARE_URGENT': 'Shoshilinch',
  'MESSAGE_SENT': 'Xabar',
  'EMERGENCY': 'Favqulodda',
  'DATA_DELETION_REQUEST': 'Maʼlumotlar',
  'CHILD_RECOVERY_REQUEST': 'Parol tiklash',
  'LINK_REVIEW': 'Ulanish',
  'LINK_CORRECTION': 'Tuzatish',
  'GUARDIAN_REVIEW': 'Vasiy',
  'PARENT_MESSAGE': 'Ota-ona',
  'STUDENT_STEPPED_OUT': 'Chiqdi',
  'STUDENT_RETURNED': 'Qaytdi',
  'STAFF_DELETION_REQUEST': 'Xodim',
  'TEACHER_DATA_ISSUE': 'Jadval',
  'STAFF_ANNOUNCEMENT': "E'lon",
};
