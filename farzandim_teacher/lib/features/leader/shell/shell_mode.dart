// Qaysi qobiq ochiladi (TZ U52, dizayn R00 va D02). Server `/auth/me` → `shells` beradi:
// - faqat `TEACHER` (fan o'qituvchisi, sinf rahbari) — o'qituvchi qobig'i: Bugun · Xabarlar · Uy ishi · Sinflarim;
// - faqat `LEADER` (panel kodi bilan ulangan direktor / admin) — rahbar qobig'i: Maktab · Davomat · Xabarlar · Boshqaruv;
// - ikkalasi — rejim almashtirgich, tanlov eslab qolinadi (standart — rahbar);
// - bo'sh (eski server) — o'qituvchi qobig'i, avvalgidek.
// Ilova faqat ko'rsatadi: server har so'rovda vakolatni qayta tekshiradi. Vakolat o'zgarsa — keyingi `/me` da qobiq
// yangilanadi, ruxsatsiz qobiq manzili o'z bosh sahifasiga qaytariladi.
//
// `/` — ilovaga kirish nuqtasi: qobiq ma'lum bo'lsa, o'sha qobiqning bosh sahifasiga o'tadi; hali noma'lum bo'lsa (yangi
// ulanish yoki eslab qolingani yo'q, `/me` kutilmoqda yoki o'qilmadi) — o'sha yerda kutish ekrani va «Qayta urinish». Push o'z qobig'ini ochadi: o'qituvchi manzili o'qituvchi
// qobig'ida, rahbarniki — rahbar qobig'ida (eslab qolingan tanlov o'zgarmaydi).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class ShellMode {
  const ShellMode({required Set<AppShell> this.shells, this.preferred});

  const ShellMode.unknown() : shells = null, preferred = null;

  /// Xodimning qobiqlari; `null` — hali noma'lum.
  final Set<AppShell>? shells;

  /// Ikki vakolatli xodim tanlagan rejim.
  final AppShell? preferred;

  bool get known => shells != null;

  bool get hasLeader => shells?.contains(AppShell.leader) ?? false;

  /// Bo'sh ro'yxat (eski server) — o'qituvchi qobig'i, avvalgidek.
  bool get hasTeacher => !hasLeader || shells!.contains(AppShell.teacher);

  /// Rejim almashtirgich (D02) — faqat ikkala vakolat bo'lsa.
  bool get canSwitch => hasLeader && hasTeacher;

  /// Ilova ochiladigan qobiq.
  AppShell get home => !hasLeader ? AppShell.teacher : (canSwitch ? preferred ?? AppShell.leader : AppShell.leader);

  @override
  bool operator ==(Object other) =>
      other is ShellMode && setEquals(other.shells, shells) && other.preferred == preferred;

  @override
  int get hashCode => Object.hash(shells == null ? null : Object.hashAllUnordered(shells!), preferred);
}

/// Qobiqning bosh sahifasi.
String shellHome(AppShell shell) => shell == AppShell.leader ? AppRoutes.leader : AppRoutes.today;

bool _under(String path, String root) => path == root || path.startsWith('$root/');

bool isLeaderPath(String path) => _under(path, AppRoutes.leader);

bool isTeacherPath(String path) =>
    _under(path, AppRoutes.today) ||
    _under(path, AppRoutes.messages) ||
    _under(path, AppRoutes.homework) ||
    _under(path, AppRoutes.classes);

final RegExp _teacherThread = RegExp('^${RegExp.escape(AppRoutes.messages)}/thread/([^/]+)\$');

/// Faqat rahbar xodimda o'qituvchi suhbat manzili (ota-ona xabari pushi): rahbarga to'g'ridan-to'g'ri yozilgan suhbat
/// rahbar «Xabarlar»ida ochiladi (o'sha `/parent-threads`). Boshqa o'qituvchi manzili — `null`.
String? _leaderMessagesPath(String path) {
  if (path == AppRoutes.messages) return AppRoutes.leaderMessages;
  if (!_teacherThread.hasMatch(path)) return null;
  final id = Uri.tryParse(path)?.pathSegments.last;
  return id == null || id.isEmpty ? null : AppRoutes.leaderThread(id);
}

/// Ulangan xodim uchun qobiq yo'nalishi (`gateRedirect` dan keyin). `null` — o'z joyida qoladi.
String? shellRedirect(ShellMode mode, String path) {
  // Noma'lum: `/` da kutish ekrani; push ochgan ichki manzil kutmaydi (vakolat kelgach tekshiriladi).
  if (!mode.known) return null;
  final home = shellHome(mode.home);
  if (path == AppRoutes.home) return home;
  if (isLeaderPath(path) && !mode.hasLeader) return home;
  if (isTeacherPath(path) && !mode.hasTeacher) return _leaderMessagesPath(path) ?? home;
  return null;
}

final shellModeProvider = NotifierProvider<ShellModeController, ShellMode>(ShellModeController.new);

class ShellModeController extends Notifier<ShellMode> {
  @override
  ShellMode build() {
    final session = ref.watch(appGateProvider.select((gate) => (signedIn: gate.signedIn, fresh: gate.freshSignIn)));
    final store = ref.watch(shellChoiceStoreProvider);
    if (!session.signedIn) {
      store.forget();
      return const ShellMode.unknown();
    }
    // Har `/me` javobi eslab qolinadi (boshqa xodim — eski tanlov tashlanadi), shuning uchun avval tinglanadi.
    ref.listen(staffMeProvider, (_, next) {
      final me = next.valueOrNull;
      if (me != null) store.rememberShells(me.staffId, me.shells);
    }, fireImmediately: true);
    final me = ref.watch(staffMeProvider);
    final current = me.valueOrNull;
    if (current != null) return ShellMode(shells: current.shells, preferred: store.mode);
    // Yangi ulanishda eslab qolingan qobiq boshqa xodimniki bo'lishi mumkin — `/me` kutiladi.
    final remembered = store.shells;
    if (!session.fresh && remembered != null) return ShellMode(shells: remembered, preferred: store.mode);
    // `/me` kutilmoqda yoki o'qilmadi, eslab qolingani yo'q — taxmin qilinmaydi (faqat rahbar direktor o'qituvchi
    // «Bugun» iga tushib, 403 ko'rmasin): `/` da kutish ekrani, xatoda — «Qayta urinish» (`ShellStartPage`).
    return const ShellMode.unknown();
  }

  /// Rejimni tanlash (D02): eslab qolinadi. Ochish — chaqiruvchida (`shellHome`).
  void choose(AppShell shell) {
    final shells = state.shells;
    if (shells == null) return;
    ref.read(shellChoiceStoreProvider).rememberMode(shell);
    state = ShellMode(shells: shells, preferred: shell);
  }
}
