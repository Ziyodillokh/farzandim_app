// «Boshqaruv» ekranlari (D10–D18) umumiy qismlari: to'liq ekran sahifa qobig'i (menyu ustida — o'z Scaffold'i,
// «Orqaga»), bo'lim plitkalari, varaq sarlavhasi, filtr tugmachalari (dizayn D18 `.chip` — sig'magani keyingi qatorga
// tushadi, yozuv kesilmaydi), «Yana ko'rsatish» va sahifalangan ro'yxat holati (yuklanmoqda, xato, ma'lumot).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Menyu ustidagi to'liq ekran: o'z Scaffold'i (xabarlar shu yerda), sarlavha va «Orqaga» (orqada sahifa bo'lmasa —
/// [fallback] ga).
class ManageScaffold extends StatelessWidget {
  const ManageScaffold({
    required this.title,
    required this.fallback,
    required this.children,
    super.key,
    this.subtitle,
    this.dock,
    this.onRefresh,
  });

  final String title;
  final String? subtitle;
  final String fallback;
  final List<Widget> children;
  final Widget? dock;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: GColors.bg,
    body: GScreen(
      onRefresh: onRefresh,
      top: GTopBar(
        title: title,
        subtitle: subtitle,
        leading: GTopBar.back(
          label: 'Orqaga',
          onPressed: () => context.canPop() ? context.pop() : context.go(fallback),
        ),
      ),
      dock: dock,
      children: children,
    ),
  );
}

/// Bo'lim plitkasi (D10): belgi, nom va qisqa izoh.
class ManageTile extends StatelessWidget {
  const ManageTile({
    required this.icon,
    required this.hue,
    required this.title,
    required this.subtitle,
    required this.onTap,
    super.key,
  });

  final GIconData icon;
  final GHue hue;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    semanticLabel: '$title, $subtitle',
    child: GGlass(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GTile(icon: icon, hue: hue, size: 40),
          const SizedBox(height: 10),
          // Nom — bitta so'z: shrift kattalashsa kichrayadi, bo'linmaydi (qatordagi plitkalar bir xil balandlikda —
          // `IntrinsicHeight`, shuning uchun `LayoutBuilder`li matn emas).
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Text(title, maxLines: 1, style: GText.itemTitle),
          ),
          const SizedBox(height: 2),
          Text(subtitle, style: GText.caption),
        ],
      ),
    ),
  );
}

/// Plitkalar ikki ustunda (bir qatordagilar bir xil balandlikda); katta shriftda — bitta ustun.
class ManageTileGrid extends StatelessWidget {
  const ManageTileGrid({required this.tiles, super.key});

  final List<Widget> tiles;

  static const _gap = 12.0;

  @override
  Widget build(BuildContext context) {
    if (usesLargeText(context)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, tile) in tiles.indexed) ...[
            if (index > 0) const SizedBox(height: _gap),
            tile,
          ],
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var start = 0; start < tiles.length; start += 2) ...[
          if (start > 0) const SizedBox(height: _gap),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: tiles[start]),
                const SizedBox(width: _gap),
                Expanded(child: start + 1 < tiles.length ? tiles[start + 1] : const SizedBox.shrink()),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

/// Varaq sarlavhasi va izohi (tasdiq, sabab).
class ManageSheetHeader extends StatelessWidget {
  const ManageSheetHeader({required this.title, super.key, this.subtitle});

  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      WordSafeText(title, style: GText.h3, maxLines: 2),
      if (subtitle case final text?) ...[
        const SizedBox(height: 4),
        Text(text, style: GText.caption),
      ],
    ],
  );
}

const _chipOn = Color(0x384F86FF);
const _chipOnBorder = Color(0x738CB4FF);

class LeaderFilterChips<T> extends StatelessWidget {
  const LeaderFilterChips({
    required this.options,
    required this.selected,
    required this.onChanged,
    required this.labelOf,
    required this.keyOf,
    super.key,
  });

  final List<T> options;
  final T selected;
  final ValueChanged<T> onChanged;
  final String Function(T option) labelOf;

  /// Har tugmachaning test nomi: `filter.<keyOf>`.
  final String Function(T option) keyOf;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) => Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final option in options)
          ConstrainedBox(
            constraints: BoxConstraints(maxWidth: constraints.maxWidth),
            child: _chip(option),
          ),
      ],
    ),
  );

  Widget _chip(T option) {
    final on = option == selected;
    final label = labelOf(option);
    return GPressable(
      key: Key('filter.${keyOf(option)}'),
      onTap: () => onChanged(option),
      selected: on,
      exclusive: true,
      semanticLabel: label,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        constraints: const BoxConstraints(minHeight: 40),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: on ? _chipOn : GColors.fieldFill,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: on ? _chipOnBorder : const Color(0x17FFFFFF)),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: GText.onest(14, weight: FontWeight.w600, color: on ? GColors.white : GColors.textLabel),
        ),
      ),
    );
  }
}

/// «Yana ko'rsatish»: keyingi sahifa; xato bo'lsa — ustida izoh (yuklangan qatorlar qoladi).
class LeaderMoreButton extends StatelessWidget {
  const LeaderMoreButton({
    required this.loading,
    required this.onPressed,
    super.key,
    this.error,
  });

  final bool loading;
  final VoidCallback onPressed;
  final String? error;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (error != null) ...[
        GNote(kind: GNoteKind.warn, text: error!),
        const SizedBox(height: 8),
      ],
      GButton(
        label: "Yana ko'rsatish",
        kind: GButtonKind.ghost,
        loading: loading,
        onPressed: loading ? null : onPressed,
      ),
    ],
  );
}

/// Sahifalangan ro'yxat holati: ma'lumot — [content]; birinchi yuklash xatosi — izoh ([failureTextOf], sukut —
/// umumiy matn) va «Qayta urinish»; aks holda kutish.
List<Widget> leaderListChildren<T extends Object>(
  AsyncValue<LeaderPage<T>> list, {
  required String keyPrefix,
  required String errorText,
  required VoidCallback onRetry,
  required List<Widget> Function(LeaderPage<T> page) content,
  String Function(ApiFailure failure) failureTextOf = failureText,
}) {
  final data = list.valueOrNull;
  if (data != null) return content(data);
  final error = list.hasError && !list.isLoading ? list.error : null;
  if (error != null) {
    return [
      GNote(
        key: Key('$keyPrefix.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureTextOf(error) : errorText,
      ),
      GButton(key: Key('$keyPrefix.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: onRetry),
    ];
  }
  return const [LeaderLoading()];
}
