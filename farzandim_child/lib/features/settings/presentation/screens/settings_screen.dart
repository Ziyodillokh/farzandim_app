// ─────────────────────────────────────────────────────────────────────
// SettingsScreen — "Tizim sozlamalari" (Figma 1:1, Parvoz night)
// ─────────────────────────────────────────────────────────────────────
//
// Profil'dagi ⚙ bosilganda ochiladi. Qatorlar (Figma):
//   Akkount            → /account-edit (Figma "Akkount sozlamalari")
//   Faol sessiyalar    → joriy qurilma paneli
//   Bildirishnomalar   → afzallik paneli (Eng muhimlar / Barchasi + Saqlash);
//                        iOS'da ko'rsatilmaydi — tanlov hali hech qayerda
//                        qo'llanmaydi (App Review: ishlamaydigan sozlama)
//   Ilova tili         → til paneli (O'zbek / Rus / English + Saqlash)
//   Qo'llab quvvatlash → aloqa paneli (Telegram / Telefon / Email + Yopish)
//   Maxfiylik siyosati → farzandimedu.uz/privacy.html (App Store 5.1.1)
//   Biz haqimizda      → kompaniya/versiya oynasi
//   Ulanishni uzish va ma'lumotlarni o'chirish → DeleteAccountRow (5.1.1(v))
//
// LOGIKA SAQLANGAN: til (context.setLocale), versiya (package_info);
// bildirishnoma afzalligi SharedPreferences'da (notif_pref_v1).

import 'package:device_info_plus/device_info_plus.dart';
import 'package:farzandim_child/core/constants/legal_urls.dart';
import 'package:farzandim_child/core/platform/platform_capabilities.dart';
import 'package:farzandim_child/features/settings/presentation/widgets/delete_account_row.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart'
    show debugPrint, defaultTargetPlatform, kIsWeb, TargetPlatform;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:solar_icons/solar_icons.dart';

// ════════════ Figma tokenlar ════════════
const _bg = Color(0xFF00060A);
const _blue = Color(0xFF216BFF);
const _card = Color(0xFF181C22);
const _sheetBg = Color(0xFF15181E);
const _optionBg = Color(0xFF1E2229);
const _glass = Color(0x14FFFFFF);
const _glassBorder = Color(0x24FFFFFF);
const _dim = Color(0x99FFFFFF);
const _line = Color(0x14FFFFFF);
const _green = Color(0xFF22C55E);

/// Bildirishnoma afzalligi kaliti (SharedPreferences).
const kNotifPrefKey = 'notif_pref_v1'; // 'important' | 'all'

TextStyle _unb(
  double s, {
  FontWeight w = FontWeight.w700,
  Color c = Colors.white,
  double ls = -0.3,
}) => GoogleFonts.unbounded(
  fontSize: s,
  fontWeight: w,
  color: c,
  letterSpacing: ls,
  height: 1.25,
);

TextStyle _pop(
  double s, {
  FontWeight w = FontWeight.w400,
  Color c = Colors.white,
}) => GoogleFonts.poppins(fontSize: s, fontWeight: w, color: c, height: 1.4);

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  String _version = '';

  @override
  void initState() {
    super.initState();
    _loadVersion();
  }

  Future<void> _loadVersion() async {
    try {
      final info = await PackageInfo.fromPlatform();
      if (mounted) {
        setState(() => _version = '${info.version} (${info.buildNumber})');
      }
    } catch (_) {
      // Versiya ko'rsatilmaydi.
    }
  }

  String get _langName => switch (context.locale.languageCode) {
    'ru' => 'Русский',
    'en' => 'English',
    _ => "O'zbek",
  };

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _bg,
      body: SafeArea(
        child: Column(
          children: [
            // ── Header ──
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 54, 16, 20),
              child: Row(
                children: [
                  _SquareBtn(
                    icon: Icons.arrow_back_rounded,
                    onTap: () {
                      if (context.canPop()) {
                        context.pop();
                      } else {
                        context.go('/dashboard');
                      }
                    },
                  ),
                  Expanded(
                    child: Text(
                      'settings.systemTitle'.tr(),
                      textAlign: TextAlign.center,
                      style: _unb(18),
                    ),
                  ),
                  const SizedBox(width: 46),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 30),
                children: [
                  _SettingsRow(
                    icon: SolarIconsBold.userCircle,
                    title: 'settings.rowAccount'.tr(),
                    subtitle: 'settings.rowAccountSub'.tr(),
                    onTap: () => context.push('/account-edit'),
                  ),
                  // Ekran vaqti (Apple Family Controls) — faqat iOS.
                  if (PlatformCapabilities.isIOS)
                    _SettingsRow(
                      icon: SolarIconsBold.hourglass,
                      title: 'screenTime.title'.tr(),
                      subtitle: 'screenTime.settingsSub'.tr(),
                      onTap: () => context.push('/screen-time'),
                    ),
                  _SettingsRow(
                    icon: SolarIconsBold.devices,
                    title: 'settings.rowSessions'.tr(),
                    subtitle: 'settings.rowSessionsSub'.tr(),
                    onTap: _showSessionsSheet,
                  ),
                  // iOS: afzallik hali hech qayerda qo'llanmaydi — ishlamaydigan
                  // sozlamani ko'rsatmaymiz (Android'da avvalgidek).
                  if (!PlatformCapabilities.isIOS)
                    _SettingsRow(
                      icon: SolarIconsBold.bell,
                      title: 'settings.rowNotif'.tr(),
                      subtitle: 'settings.rowNotifSub'.tr(),
                      onTap: _showNotifPrefSheet,
                    ),
                  _SettingsRow(
                    icon: SolarIconsBold.global,
                    title: 'settings.rowLanguage'.tr(),
                    subtitle: _langName,
                    onTap: _showLanguageSheet,
                  ),
                  _SettingsRow(
                    icon: SolarIconsBold.handHeart,
                    title: 'settings.rowSupport'.tr(),
                    subtitle: 'settings.rowSupportSub'.tr(),
                    onTap: _showSupportSheet,
                  ),
                  _SettingsRow(
                    icon: SolarIconsBold.shieldCheck,
                    title: 'settings.rowPrivacy'.tr(),
                    subtitle: 'settings.rowPrivacySub'.tr(),
                    onTap: _openPrivacyPolicy,
                  ),
                  _SettingsRow(
                    icon: SolarIconsBold.smileCircle,
                    title: 'settings.rowAbout'.tr(),
                    subtitle: 'settings.rowAboutSub'.tr(),
                    onTap: _showAboutDialog,
                  ),
                  const DeleteAccountRow(),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  // ── Bildirishnomalar afzalligi (Figma: Eng muhimlar / Barchasi) ──
  Future<void> _showNotifPrefSheet() async {
    HapticFeedback.selectionClick();
    final prefs = await SharedPreferences.getInstance();
    var selected = prefs.getString(kNotifPrefKey) ?? 'important';
    if (!mounted) return;
    await _showParvozSheet(
      title: 'settings.rowNotif'.tr(),
      builder: (setSheetState) => [
        _OptionRow(
          label: 'settings.notifImportant'.tr(),
          selected: selected == 'important',
          onTap: () => setSheetState(() => selected = 'important'),
        ),
        _OptionRow(
          label: 'settings.notifAll'.tr(),
          selected: selected == 'all',
          onTap: () => setSheetState(() => selected = 'all'),
        ),
      ],
      buttonLabel: 'common.save'.tr(),
      buttonBlue: true,
      onButton: () async {
        await prefs.setString(kNotifPrefKey, selected);
      },
    );
  }

  // ── Ilova tili (Figma: bayroq + nom, tanla → Saqlash) ──
  Future<void> _showLanguageSheet() async {
    HapticFeedback.selectionClick();
    var selected = context.locale.languageCode;
    await _showParvozSheet(
      title: 'settings.rowLanguage'.tr(),
      builder: (setSheetState) => [
        _OptionRow(
          label: "O'zbek",
          flagAsset: 'assets/icons/flag_uz.svg',
          selected: selected == 'uz',
          onTap: () => setSheetState(() => selected = 'uz'),
        ),
        _OptionRow(
          label: 'Русский',
          flagAsset: 'assets/icons/flag_ru.svg',
          selected: selected == 'ru',
          onTap: () => setSheetState(() => selected = 'ru'),
        ),
        _OptionRow(
          label: 'English',
          flagAsset: 'assets/icons/flag_gb.svg',
          selected: selected == 'en',
          onTap: () => setSheetState(() => selected = 'en'),
        ),
      ],
      buttonLabel: 'common.save'.tr(),
      buttonBlue: true,
      onButton: () async {
        await context.setLocale(Locale(selected));
        if (mounted) setState(() {});
      },
    );
  }

  Future<void> _openPrivacyPolicy() async {
    final isOpened = await openLegalUrl(kPrivacyPolicyUrl);
    if (isOpened || !mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text('common.somethingWentWrong'.tr())));
  }

  // ── Faol sessiyalar — joriy qurilma ──
  Future<void> _showSessionsSheet() async {
    HapticFeedback.selectionClick();
    // "Web brauzer" faqat haqiqiy web preview'da; telefonda model nomi
    // olinmasa — "Shu qurilma" (iPhone "Web brauzer" bo'lib ko'rinardi).
    var device = kIsWeb
        ? 'settings.webBrowser'.tr()
        : 'settings.thisDevice'.tr();
    try {
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
        final a = await DeviceInfoPlugin().androidInfo;
        device = '${a.brand} ${a.model}';
      } else if (!kIsWeb && defaultTargetPlatform == TargetPlatform.iOS) {
        final i = await DeviceInfoPlugin().iosInfo;
        device = '${i.modelName} · iOS ${i.systemVersion}';
      }
    } catch (e) {
      debugPrint('[Settings] qurilma ma\'lumoti olinmadi: $e');
    }
    if (!mounted) return;
    await _showParvozSheet(
      title: 'settings.rowSessions'.tr(),
      builder: (_) => [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: _optionBg,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            children: [
              const Icon(SolarIconsBold.smartphone, color: Colors.white),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(device, style: _pop(14.5, w: FontWeight.w600)),
                    Text(
                      'settings.currentDevice'.tr(),
                      style: _pop(12, c: _dim),
                    ),
                  ],
                ),
              ),
              Container(
                width: 10,
                height: 10,
                decoration: const BoxDecoration(
                  color: _green,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ),
        ),
      ],
      buttonLabel: 'common.close'.tr(),
      buttonBlue: false,
    );
  }

  // ── Qo'llab quvvatlash — aloqa kanallari (Figma) ──
  Future<void> _showSupportSheet() async {
    HapticFeedback.selectionClick();
    await _showParvozSheet(
      title: 'settings.rowSupport'.tr(),
      builder: (_) => [
        const _ContactRow(
          label: 'Telegram',
          value: '@parvozyordambot',
          icon: SolarIconsBold.plain,
        ),
        _ContactRow(
          label: 'settings.contactPhone'.tr(),
          value: '+998 90 755 15 08',
          icon: SolarIconsBold.phone,
        ),
        const _ContactRow(
          label: 'Email',
          value: 'support@farzandimedu.uz',
          icon: SolarIconsBold.letter,
          last: true,
        ),
      ],
      buttonLabel: 'common.close'.tr(),
      buttonBlue: false,
    );
  }

  void _showAboutDialog() {
    HapticFeedback.selectionClick();
    showDialog<void>(
      context: context,
      builder: (_) => _InfoDialog(
        title: 'settings.rowAbout'.tr(),
        body:
            'settings.aboutBody'.tr() +
            (_version.isNotEmpty
                ? '\n\n${'settings.version'.tr()}: $_version'
                : ''),
      ),
    );
  }

  /// Umumiy panel: tutqich + sarlavha + kontent + pastda tugma (Figma).
  Future<void> _showParvozSheet({
    required String title,
    required List<Widget> Function(void Function(void Function()) setState)
    builder,
    required String buttonLabel,
    required bool buttonBlue,
    Future<void> Function()? onButton,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      backgroundColor: _sheetBg,
      barrierColor: Colors.black54,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) {
        final bottomInset = MediaQuery.viewPaddingOf(ctx).bottom;
        return StatefulBuilder(
          builder: (ctx, setSheetState) => Padding(
            padding: EdgeInsets.fromLTRB(16, 12, 16, 16 + bottomInset),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 44,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.white24,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                const SizedBox(height: 16),
                Text(title, style: _unb(16)),
                const SizedBox(height: 16),
                ...builder(setSheetState),
                const SizedBox(height: 90),
                GestureDetector(
                  onTap: () async {
                    HapticFeedback.selectionClick();
                    if (onButton != null) await onButton();
                    if (ctx.mounted) Navigator.of(ctx).pop();
                  },
                  behavior: HitTestBehavior.opaque,
                  child: Container(
                    width: double.infinity,
                    height: 56,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: buttonBlue ? _blue : _glass,
                      borderRadius: BorderRadius.circular(999),
                      border: buttonBlue
                          ? null
                          : Border.all(color: _glassBorder),
                    ),
                    child: Text(
                      buttonLabel,
                      style: _pop(15, w: FontWeight.w600),
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

// ════════════ Widget'lar ════════════

class _SquareBtn extends StatelessWidget {
  const _SquareBtn({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        width: 46,
        height: 46,
        decoration: BoxDecoration(
          color: _glass,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(color: _glassBorder),
        ),
        child: Icon(icon, color: Colors.white, size: 21),
      ),
    );
  }
}

/// Sozlamalar qatori — Figma karta: oq ikon + sarlavha + izoh + chevron.
class _SettingsRow extends StatelessWidget {
  const _SettingsRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      behavior: HitTestBehavior.opaque,
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.fromLTRB(18, 15, 14, 15),
        decoration: BoxDecoration(
          color: _card,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: const Color(0x12FFFFFF)),
        ),
        child: Row(
          children: [
            Icon(icon, color: Colors.white, size: 26),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: _unb(14.5, w: FontWeight.w600, ls: -0.2)),
                  const SizedBox(height: 2),
                  Text(subtitle, style: _pop(12.5, c: _dim)),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right_rounded,
              color: Colors.white70,
              size: 24,
            ),
          ],
        ),
      ),
    );
  }
}

/// Panel ichidagi tanlov qatori — pill karta + tanlanganda ✓ (Figma).
/// `flagAsset` berilsa nom oldida bayroq chiqadi (til tanlash).
class _OptionRow extends StatelessWidget {
  const _OptionRow({
    required this.label,
    required this.selected,
    required this.onTap,
    this.flagAsset,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final String? flagAsset;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      behavior: HitTestBehavior.opaque,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
        decoration: BoxDecoration(
          color: _optionBg,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          children: [
            if (flagAsset != null) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: SvgPicture.asset(
                  flagAsset!,
                  width: 26,
                  height: 20,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(width: 12),
            ],
            Expanded(
              child: Text(label, style: _unb(14, w: FontWeight.w500, ls: 0)),
            ),
            if (selected)
              const Icon(Icons.check_rounded, color: Colors.white, size: 22),
          ],
        ),
      ),
    );
  }
}

/// Aloqa qatori — label + qiymat + ikon, pastida ingichka chiziq (Figma).
class _ContactRow extends StatelessWidget {
  const _ContactRow({
    required this.label,
    required this.value,
    required this.icon,
    this.last = false,
  });

  final String label;
  final String value;
  final IconData icon;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () {
        HapticFeedback.selectionClick();
        Clipboard.setData(ClipboardData(text: value));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${'settings.copied'.tr()}: $value'),
            backgroundColor: const Color(0xFF23303F),
            duration: const Duration(seconds: 2),
          ),
        );
      },
      behavior: HitTestBehavior.opaque,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 4),
        decoration: BoxDecoration(
          border: last ? null : const Border(bottom: BorderSide(color: _line)),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: _pop(12.5, c: _dim)),
                    const SizedBox(height: 3),
                    Text(value, style: _unb(15, w: FontWeight.w600, ls: -0.2)),
                  ],
                ),
              ),
              Icon(icon, color: Colors.white, size: 22),
            ],
          ),
        ),
      ),
    );
  }
}

/// Oddiy ma'lumot oynasi (biz haqimizda).
class _InfoDialog extends StatelessWidget {
  const _InfoDialog({required this.title, required this.body});
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: _sheetBg,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 24, 22, 18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(title, textAlign: TextAlign.center, style: _unb(17)),
            const SizedBox(height: 12),
            Text(
              body,
              textAlign: TextAlign.center,
              style: _pop(13.5, c: _dim),
            ),
            const SizedBox(height: 18),
            GestureDetector(
              onTap: () => Navigator.of(context).pop(),
              behavior: HitTestBehavior.opaque,
              child: Container(
                width: double.infinity,
                height: 52,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: _glass,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: _glassBorder),
                ),
                child: Text(
                  'common.close'.tr(),
                  style: _pop(14.5, w: FontWeight.w600),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
