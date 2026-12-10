// «Boshqaruv» ekranlari (D16–D18) umumiy qismlari: filtr tugmachalari (dizayn D18 `.chip` — sig'magani keyingi qatorga
// tushadi, yozuv kesilmaydi), «Yana ko'rsatish» va sahifalangan ro'yxat holati (yuklanmoqda, xato, ma'lumot).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show LeaderLoading;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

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

/// Sahifalangan ro'yxat holati: ma'lumot — [content]; birinchi yuklash xatosi — izoh va «Qayta urinish»; aks holda kutish.
List<Widget> leaderListChildren<T extends Object>(
  AsyncValue<LeaderPage<T>> list, {
  required String keyPrefix,
  required String errorText,
  required VoidCallback onRetry,
  required List<Widget> Function(LeaderPage<T> page) content,
}) {
  final data = list.valueOrNull;
  if (data != null) return content(data);
  final error = list.hasError && !list.isLoading ? list.error : null;
  if (error != null) {
    return [
      GNote(
        key: Key('$keyPrefix.error'),
        kind: GNoteKind.warn,
        text: error is ApiFailure ? failureText(error) : errorText,
      ),
      GButton(key: Key('$keyPrefix.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: onRetry),
    ];
  }
  return const [LeaderLoading()];
}
