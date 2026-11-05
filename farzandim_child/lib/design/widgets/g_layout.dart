// Ekran karkasi: fon orblari (`.bg`), ekran (`.scr`), yuqori panel (`.top`),
// bo'lim sarlavhasi (`.sec-h`), ro'yxat (`.list`/`.li`) va pastki dock (`.dock`).

import 'package:farzandim_child/design/icons/g_icon.dart';
import 'package:farzandim_child/design/tokens.dart';
import 'package:farzandim_child/design/typography.dart';
import 'package:farzandim_child/design/widgets/g_buttons.dart';
import 'package:farzandim_child/design/widgets/g_glass.dart';
import 'package:farzandim_child/design/widgets/g_nav.dart';
import 'package:farzandim_child/design/widgets/g_pressable.dart';
import 'package:flutter/material.dart';

typedef _Orb = ({double size, double? left, double? right, double? top, double? bottom, Color color, double alpha});

const _orbs = <GBgTheme, List<_Orb>>{
  GBgTheme.blue: [
    (size: 440, left: -170, right: null, top: -200, bottom: null, color: Color(0xFF305CEB), alpha: .46),
    (size: 320, left: null, right: -160, top: 200, bottom: null, color: Color(0xFF00A0FF), alpha: .16),
    (size: 480, left: -60, right: null, top: null, bottom: -300, color: Color(0xFF1E3AB4), alpha: .34),
  ],
  GBgTheme.green: [
    (size: 420, left: -170, right: null, top: -180, bottom: null, color: Color(0xFF10B981), alpha: .24),
    (size: 380, left: null, right: -190, top: 120, bottom: null, color: Color(0xFF305CEB), alpha: .36),
    (size: 460, left: -100, right: null, top: null, bottom: -290, color: Color(0xFF1E3AB4), alpha: .34),
  ],
  GBgTheme.gold: [
    (size: 420, left: -15, right: null, top: -150, bottom: null, color: Color(0xFFF59E0B), alpha: .20),
    (size: 360, left: -200, right: null, top: 220, bottom: null, color: Color(0xFF305CEB), alpha: .36),
    (size: 480, left: null, right: -160, top: null, bottom: -280, color: Color(0xFF1E3AB4), alpha: .36),
  ],
  GBgTheme.rose: [
    (size: 420, left: null, right: -150, top: -150, bottom: null, color: Color(0xFFF43F5E), alpha: .24),
    (size: 380, left: -200, right: null, top: 300, bottom: null, color: Color(0xFF305CEB), alpha: .34),
    (size: 460, left: null, right: -100, top: null, bottom: -290, color: Color(0xFF1E3AB4), alpha: .34),
  ],
  GBgTheme.teal: [
    (size: 420, left: null, right: -170, top: -170, bottom: null, color: Color(0xFF14B8A6), alpha: .22),
    (size: 380, left: -200, right: null, top: 180, bottom: null, color: Color(0xFF305CEB), alpha: .34),
    (size: 460, left: null, right: -100, top: null, bottom: -290, color: Color(0xFF1E3AB4), alpha: .34),
  ],
};

/// To'q fon va uchta yumshoq rangli orb (bo'lim mavzusiga qarab).
class GBackground extends StatelessWidget {
  const GBackground({super.key, this.theme = GBgTheme.blue});

  final GBgTheme theme;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: GColors.bg,
      child: Stack(
        clipBehavior: Clip.hardEdge,
        children: [
          for (final orb in _orbs[theme]!)
            Positioned(
              left: orb.left,
              right: orb.right,
              top: orb.top,
              bottom: orb.bottom,
              width: orb.size,
              height: orb.size,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [orb.color.withValues(alpha: orb.alpha), orb.color.withValues(alpha: 0)],
                    stops: const [0, .7],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Ekran: fon + xavfsiz zona + aylantiriladigan kontent + ixtiyoriy dock va tab bar.
///
/// `children` orasiga avtomatik 14px bo'shliq qo'yiladi (kanvasdagi `.scr` gap).
class GScreen extends StatelessWidget {
  const GScreen({
    super.key,
    required this.children,
    this.top,
    this.dock,
    this.theme = GBgTheme.blue,
    this.bottomBar,
    this.gap = GSpace.gap,
    this.controller,
    this.onRefresh,
  });

  final Widget? top;
  final List<Widget> children;
  final Widget? dock;
  final GBgTheme theme;

  /// Asosiy tab ekranlarida pastki menyu (`GTabBar`).
  final Widget? bottomBar;
  final double gap;
  final ScrollController? controller;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    final padding = MediaQuery.paddingOf(context);
    final tabInset = bottomBar != null ? kGTabBarHeight : GTabInset.of(context);
    final bottomReserve = (dock != null ? GSpace.dockReserve : 28) + tabInset + padding.bottom;
    Widget list = ListView(
      controller: controller,
      padding: EdgeInsets.fromLTRB(GSpace.screenH, padding.top + GSpace.screenTop, GSpace.screenH, bottomReserve),
      physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      children: [
        if (top != null) top!,
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0 || top != null) SizedBox(height: gap),
          children[i],
        ],
      ],
    );
    if (onRefresh != null) {
      list = RefreshIndicator(
        onRefresh: onRefresh!,
        color: GColors.primary,
        backgroundColor: const Color(0xFF121A32),
        edgeOffset: padding.top,
        child: list,
      );
    }
    return Material(
      type: MaterialType.transparency,
      child: DefaultTextStyle(
        style: GText.body,
        child: IconTheme(
          data: const IconThemeData(color: GColors.text),
          child: Stack(
            children: [
              Positioned.fill(child: GBackground(theme: theme)),
              Positioned.fill(child: list),
              if (dock != null)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: tabInset > 0 ? tabInset + padding.bottom : 0,
                  child: GDock(bottomInset: tabInset > 0 ? 0 : padding.bottom, child: dock!),
                ),
              if (bottomBar != null) Positioned(left: 0, right: 0, bottom: 0, child: bottomBar!),
            ],
          ),
        ),
      ),
    );
  }
}

/// Pastki tugmalar zonasi: fonga singib ketuvchi gradient.
class GDock extends StatelessWidget {
  const GDock({super.key, required this.child, this.bottomInset = 0});

  final Widget child;
  final double bottomInset;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(gradient: GEffects.dockFade),
      child: Padding(
        padding: EdgeInsets.fromLTRB(GSpace.screenH, 40, GSpace.screenH, 28 + bottomInset),
        child: child,
      ),
    );
  }
}

/// Yuqori panel: orqaga/yopish tugmasi, sarlavha, izoh va o'ngdagi amallar.
class GTopBar extends StatelessWidget {
  const GTopBar({
    super.key,
    required this.title,
    this.subtitle,
    this.leading,
    this.actions = const [],
  });

  final String title;
  final String? subtitle;
  final Widget? leading;
  final List<Widget> actions;

  /// Standart «Orqaga» tugmasi.
  static Widget back({required String label, required VoidCallback onPressed}) =>
      GIconButton(icon: GIcons.caretLeft, label: label, onPressed: onPressed);

  /// Standart «Yopish» tugmasi.
  static Widget close({required String label, required VoidCallback onPressed}) =>
      GIconButton(icon: GIcons.x, label: label, onPressed: onPressed);

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: Row(
        children: [
          if (leading != null) ...[leading!, const SizedBox(width: 12)],
          Expanded(
            child: Semantics(
              header: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(title, style: GText.topTitle, maxLines: 2, overflow: TextOverflow.ellipsis),
                  if (subtitle != null) ...[const SizedBox(height: 1), Text(subtitle!, style: GText.topSub)],
                ],
              ),
            ),
          ),
          for (final action in actions) ...[const SizedBox(width: 8), action],
        ],
      ),
    );
  }
}

/// Bo'lim: kichik katta-harfli sarlavha + ixtiyoriy «Hammasi» havolasi + kontent.
class GSection extends StatelessWidget {
  const GSection({super.key, required this.title, required this.child, this.actionLabel, this.onAction});

  final String title;
  final Widget child;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(child: Semantics(header: true, child: Text(title.toUpperCase(), style: GText.label))),
            if (actionLabel != null)
              GPressable(
                onTap: onAction,
                semanticLabel: actionLabel,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 32, minWidth: 48),
                  child: Align(
                    alignment: Alignment.centerRight,
                    widthFactor: 1,
                    child: Text(actionLabel!, style: GText.onest(13, weight: FontWeight.w600, color: GColors.link)),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: GSpace.sectionGap),
        child,
      ],
    );
  }
}

/// Shisha ro'yxat (`.list`): qatorlar orasida ingichka chiziq.
class GList extends StatelessWidget {
  const GList({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return GGlass(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(height: 1, thickness: 1, color: GColors.divider),
            children[i],
          ],
        ],
      ),
    );
  }
}

/// Ro'yxat qatori (`.li`): chap tomonda tile/avatar, sarlavha + izoh, o'ngda chip yoki strelka.
class GListItem extends StatelessWidget {
  const GListItem({
    super.key,
    required this.title,
    this.subtitle,
    this.leading,
    this.trailing,
    this.onTap,
    this.showChevron,
  });

  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final VoidCallback? onTap;

  /// Standart: bosiladigan qatorda strelka ko'rinadi.
  final bool? showChevron;

  @override
  Widget build(BuildContext context) {
    final chevron = showChevron ?? onTap != null;
    final row = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            if (leading != null) ...[leading!, const SizedBox(width: 12)],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(title, style: GText.itemTitle),
                  if (subtitle != null) ...[const SizedBox(height: 2), Text(subtitle!, style: GText.caption)],
                ],
              ),
            ),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
            if (chevron) ...[
              const SizedBox(width: 8),
              GIcon(GIcons.caretRight, size: 18, color: GColors.chevron, secondaryOpacity: 0),
            ],
          ],
        ),
      ),
    );
    if (onTap == null) return MergeSemantics(child: row);
    return GPressable(onTap: onTap, pressedScale: .985, child: MergeSemantics(child: row));
  }
}
