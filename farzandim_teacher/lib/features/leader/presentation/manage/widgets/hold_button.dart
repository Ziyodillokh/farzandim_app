// «Bosib turing · 3 soniya» (dizayn D11): favqulodda rejim PIN / barmoq izisiz yoqiladi — tezlik muhim, tasodifiy
// bosishdan esa uzoq bosib turish himoya qiladi. Barmoq [duration] davomida tugmada tursa — [onConfirmed] (bir marta);
// erta qo'yib yuborilsa yoki barmoq siljisa — hech narsa bo'lmaydi, to'ldirish orqaga qaytadi.
//
// Ekran o'quvchida bosib turish imo-ishorasi yo'q — u uchun tugmaning «uzoq bosish» amali bor (o'zi ham ongli harakat).

import 'dart:async';

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/gestures.dart' show kTouchSlop;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class HoldToConfirmButton extends StatefulWidget {
  const HoldToConfirmButton({
    required this.label,
    required this.semanticLabel,
    required this.onConfirmed,
    super.key,
    this.duration = const Duration(seconds: 3),
    this.loading = false,
  });

  final String label;
  final String semanticLabel;

  /// `null` — o'chirilgan (masalan sabab yozilmagan).
  final VoidCallback? onConfirmed;
  final Duration duration;
  final bool loading;

  @override
  State<HoldToConfirmButton> createState() => _HoldToConfirmButtonState();
}

class _HoldToConfirmButtonState extends State<HoldToConfirmButton> with SingleTickerProviderStateMixin {
  late final AnimationController _progress = AnimationController(vsync: this, duration: widget.duration)
    ..addStatusListener(_onStatus);

  /// Barmoq tushgan joy; `null` — hozir bosib turilmayapti.
  Offset? _origin;

  bool get _enabled => widget.onConfirmed != null && !widget.loading;

  @override
  void dispose() {
    _progress.dispose();
    super.dispose();
  }

  void _down(PointerDownEvent event) {
    if (!_enabled || _origin != null) return;
    _origin = event.position;
    unawaited(HapticFeedback.selectionClick());
    unawaited(_progress.forward(from: 0));
  }

  void _move(PointerMoveEvent event) {
    final origin = _origin;
    if (origin != null && (event.position - origin).distance > kTouchSlop) _release();
  }

  void _release() {
    if (_origin == null) return;
    _origin = null;
    if (_progress.isCompleted) return;
    unawaited(_progress.animateBack(0, duration: const Duration(milliseconds: 220)));
  }

  void _onStatus(AnimationStatus status) {
    if (status != AnimationStatus.completed || _origin == null) return;
    _origin = null;
    _progress.value = 0;
    unawaited(HapticFeedback.heavyImpact());
    widget.onConfirmed?.call();
  }

  @override
  Widget build(BuildContext context) {
    final enabled = _enabled;
    final radius = BorderRadius.circular(GRadius.button);
    final foreground = enabled || widget.loading ? GColors.white : GColors.textFaint;
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.semanticLabel,
      onLongPress: enabled ? widget.onConfirmed : null,
      child: ExcludeSemantics(
        child: Listener(
          onPointerDown: _down,
          onPointerMove: _move,
          onPointerUp: (_) => _release(),
          onPointerCancel: (_) => _release(),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 56),
            child: DecoratedBox(
              decoration: enabled || widget.loading
                  ? BoxDecoration(borderRadius: radius, gradient: GEffects.sosGradient, boxShadow: GEffects.sosShadow)
                  : BoxDecoration(
                      borderRadius: radius,
                      color: const Color(0x0DFFFFFF),
                      border: Border.all(color: const Color(0x14FFFFFF)),
                    ),
              child: ClipRRect(
                borderRadius: radius,
                child: Stack(
                  children: [
                    Positioned.fill(
                      child: AnimatedBuilder(
                        animation: _progress,
                        builder: (context, _) => FractionallySizedBox(
                          key: const Key('hold.fill'),
                          alignment: Alignment.centerLeft,
                          widthFactor: _progress.value,
                          child: const ColoredBox(color: Color(0x4DFFFFFF)),
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                      child: Center(child: _content(foreground)),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _content(Color foreground) {
    if (widget.loading) {
      return SizedBox.square(
        dimension: 22,
        child: CircularProgressIndicator(strokeWidth: 2.4, color: foreground),
      );
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        GIcon(GIcons.siren, size: 20, color: foreground, secondaryOpacity: 0),
        const SizedBox(width: 10),
        Flexible(
          // Katta shriftda ham bitta qator — sig'masa kichrayadi (so'z o'rtasidan uzilmaydi).
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              widget.label,
              maxLines: 1,
              softWrap: false,
              style: GText.buttonLg.copyWith(color: foreground),
            ),
          ),
        ),
      ],
    );
  }
}
