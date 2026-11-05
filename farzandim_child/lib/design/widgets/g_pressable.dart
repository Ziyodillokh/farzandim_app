// Bosiladigan har qanday element uchun umumiy asos: bosilganda biroz kichrayadi,
// ekran o'quvchi uchun "tugma" sifatida e'lon qilinadi, 48px minimal zona.

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

class GPressable extends StatefulWidget {
  const GPressable({
    super.key,
    required this.child,
    this.onTap,
    this.semanticLabel,
    this.selected,
    this.isButton = true,
    this.pressedScale = .97,
    this.haptic = false,
  });

  final Widget child;

  /// `null` bo'lsa element o'chirilgan (disabled) hisoblanadi.
  final VoidCallback? onTap;
  final String? semanticLabel;

  /// Radio/segment kabi tanlanadigan elementlar uchun holat.
  final bool? selected;
  final bool isButton;
  final double pressedScale;
  final bool haptic;

  @override
  State<GPressable> createState() => _GPressableState();
}

class _GPressableState extends State<GPressable> {
  var _pressed = false;

  void _setPressed(bool value) {
    if (_pressed != value) setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onTap != null;
    return Semantics(
      button: widget.isButton,
      enabled: enabled,
      selected: widget.selected,
      inMutuallyExclusiveGroup: widget.selected != null ? true : null,
      label: widget.semanticLabel,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => _setPressed(true) : null,
        onTapUp: enabled ? (_) => _setPressed(false) : null,
        onTapCancel: enabled ? () => _setPressed(false) : null,
        onTap: enabled
            ? () {
                if (widget.haptic) HapticFeedback.selectionClick();
                widget.onTap!();
              }
            : null,
        child: AnimatedScale(
          scale: _pressed ? widget.pressedScale : 1,
          duration: const Duration(milliseconds: 110),
          curve: Curves.easeOut,
          child: widget.child,
        ),
      ),
    );
  }
}
