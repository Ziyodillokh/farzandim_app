// Kiritish elementlari: matn maydoni (`.inp`), kod kataklari (`.otp`).

import 'package:farzandim_child/design/icons/g_icon.dart';
import 'package:farzandim_child/design/tokens.dart';
import 'package:farzandim_child/design/typography.dart';
import 'package:farzandim_child/design/widgets/g_buttons.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

BoxDecoration _fieldDecoration({required bool focused, required bool error, double radius = GRadius.field}) {
  final border = error
      ? GColors.errorBorder
      : focused
          ? GColors.focusBorder
          : GColors.fieldBorder;
  final ring = error ? GColors.errorRing : GColors.focusRing;
  return BoxDecoration(
    color: GColors.fieldFill,
    borderRadius: BorderRadius.circular(radius),
    border: Border.all(color: border),
    boxShadow: focused || error ? [BoxShadow(color: ring, spreadRadius: 4)] : null,
  );
}

/// Yorliqli matn maydoni. `obscure` bo'lsa ko'rsatish/yashirish tugmasi qo'shiladi.
class GTextField extends StatefulWidget {
  const GTextField({
    super.key,
    required this.label,
    this.controller,
    this.hint,
    this.helper,
    this.error,
    this.obscure = false,
    this.multiline = false,
    this.keyboardType,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
    this.autofillHints,
    this.maxLength,
    this.showLabel = '',
    this.hideLabel = '',
  });

  final String label;
  final TextEditingController? controller;
  final String? hint;
  final String? helper;
  final String? error;
  final bool obscure;
  final bool multiline;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String>? autofillHints;
  final int? maxLength;

  /// Parolni ko'rsatish/yashirish tugmasining ekran o'quvchi nomlari.
  final String showLabel;
  final String hideLabel;

  @override
  State<GTextField> createState() => _GTextFieldState();
}

class _GTextFieldState extends State<GTextField> {
  final _focus = FocusNode();
  late var _hidden = widget.obscure;

  @override
  void initState() {
    super.initState();
    _focus.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final hasError = widget.error != null;
    final field = TextField(
      controller: widget.controller,
      focusNode: _focus,
      obscureText: _hidden,
      keyboardType: widget.multiline ? TextInputType.multiline : widget.keyboardType,
      textInputAction: widget.textInputAction,
      onChanged: widget.onChanged,
      onSubmitted: widget.onSubmitted,
      autofillHints: widget.autofillHints,
      minLines: widget.multiline ? 4 : 1,
      maxLines: widget.multiline ? 8 : 1,
      maxLength: widget.maxLength,
      inputFormatters: widget.maxLength != null ? [LengthLimitingTextInputFormatter(widget.maxLength)] : null,
      cursorColor: GColors.primary,
      style: GText.onest(16, color: GColors.text),
      decoration: InputDecoration(
        isCollapsed: true,
        border: InputBorder.none,
        counterText: '',
        hintText: widget.hint,
        hintStyle: GText.onest(16, color: GColors.textFaint),
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.label, style: GText.fieldLabel),
        const SizedBox(height: 8),
        AnimatedContainer(
          duration: const Duration(milliseconds: 140),
          constraints: BoxConstraints(minHeight: widget.multiline ? 112 : 54),
          padding: EdgeInsets.fromLTRB(16, widget.multiline ? 14 : 0, widget.obscure ? 5 : 16, widget.multiline ? 14 : 0),
          decoration: _fieldDecoration(focused: _focus.hasFocus, error: hasError),
          alignment: widget.multiline ? Alignment.topLeft : Alignment.centerLeft,
          child: widget.obscure
              ? Row(
                  children: [
                    Expanded(child: field),
                    GIconButton(
                      icon: _hidden ? GIcons.eye : GIcons.eyeSlash,
                      label: _hidden ? widget.showLabel : widget.hideLabel,
                      ghost: false,
                      onPressed: () => setState(() => _hidden = !_hidden),
                    ),
                  ],
                )
              : field,
        ),
        if (hasError) ...[
          const SizedBox(height: 8),
          Row(
            children: [
              GIcon(GIcons.warningCircle, size: 16, color: GColors.errorText),
              const SizedBox(width: 8),
              Expanded(child: Text(widget.error!, style: GText.error)),
            ],
          ),
        ] else if (widget.helper != null) ...[
          const SizedBox(height: 8),
          Text(widget.helper!, style: GText.caption),
        ],
      ],
    );
  }
}

/// N xonali kod (maktab kodi — 6). Bitta yashirin maydon + ko'rinadigan kataklar:
/// joylashtirish (paste), o'chirish va avtomatik to'ldirish tabiiy ishlaydi.
class GCodeField extends StatefulWidget {
  const GCodeField({
    super.key,
    required this.semanticLabel,
    this.length = 6,
    this.controller,
    this.onChanged,
    this.onCompleted,
    this.error = false,
    this.autofocus = false,
  });

  final String semanticLabel;
  final int length;
  final TextEditingController? controller;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onCompleted;
  final bool error;
  final bool autofocus;

  @override
  State<GCodeField> createState() => _GCodeFieldState();
}

class _GCodeFieldState extends State<GCodeField> {
  late final _controller = widget.controller ?? TextEditingController();
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(() => setState(() {}));
    _controller.addListener(_onText);
  }

  void _onText() {
    setState(() {});
    final value = _controller.text;
    widget.onChanged?.call(value);
    if (value.length == widget.length) widget.onCompleted?.call(value);
  }

  @override
  void dispose() {
    _controller.removeListener(_onText);
    if (widget.controller == null) _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = _controller.text;
    return Semantics(
      label: widget.semanticLabel,
      value: text,
      textField: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _focus.requestFocus,
        child: Stack(
          children: [
            Opacity(
              opacity: 0,
              child: SizedBox(
                height: 62,
                child: TextField(
                  controller: _controller,
                  focusNode: _focus,
                  autofocus: widget.autofocus,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(widget.length),
                  ],
                  showCursor: false,
                  enableInteractiveSelection: true,
                  decoration: const InputDecoration(border: InputBorder.none, counterText: ''),
                ),
              ),
            ),
            ExcludeSemantics(
              child: Row(
                children: [
                  for (var i = 0; i < widget.length; i++) ...[
                    if (i > 0) const SizedBox(width: 8),
                    Expanded(child: _cell(i, text)),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _cell(int index, String text) {
    final focused = _focus.hasFocus && (index == text.length || (index == widget.length - 1 && text.length == widget.length));
    return Container(
      height: 62,
      alignment: Alignment.center,
      decoration: _fieldDecoration(focused: focused, error: widget.error),
      child: Text(index < text.length ? text[index] : '', style: GText.display(22)),
    );
  }
}
