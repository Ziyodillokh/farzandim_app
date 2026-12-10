// Bir martalik ulanish kodi (TZ U01, dizayn D14): QR (xodim ilovada skanerlaydi) va 10 belgi (qo'lda kiritish uchun),
// muddati — serverdagi `expiresAt`. Kod faqat shu javobda keladi: ekran yopilsa qayta ko'rinmaydi, yangi kod eskisini
// bekor qiladi. «Nusxa olish» — xodimga yozib yuborish uchun.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot;
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';

class InviteCodePanel extends StatefulWidget {
  const InviteCodePanel({required this.code, super.key});

  final InviteCode code;

  @override
  State<InviteCodePanel> createState() => _InviteCodePanelState();
}

class _InviteCodePanelState extends State<InviteCodePanel> {
  static const _qrSize = 196.0;

  bool _copied = false;

  @override
  void didUpdateWidget(InviteCodePanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.code.code != widget.code.code) _copied = false;
  }

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.code.code));
    if (mounted) setState(() => _copied = true);
  }

  @override
  Widget build(BuildContext context) {
    final code = widget.code;
    return GGlass(
      key: const Key('invite.panel'),
      kind: GGlassKind.feat,
      glowHue: GHue.blue,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('ILOVAGA ULANISH KODI', style: GText.label.copyWith(color: GColors.link)),
          const SizedBox(height: 14),
          Center(
            child: Semantics(
              label: 'Ulanish QR kodi',
              image: true,
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: GColors.white, borderRadius: BorderRadius.circular(16)),
                child: QrImageView(
                  key: const Key('invite.qr'),
                  data: code.qrPayload,
                  size: _qrSize,
                  padding: EdgeInsets.zero,
                  backgroundColor: GColors.white,
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),
          // Kod bitta qatorda — shrift kattalashsa kichrayadi, bo'linmaydi.
          FittedBox(
            fit: BoxFit.scaleDown,
            child: SelectableText(
              code.code,
              key: const Key('invite.code'),
              style: GText.display(28).copyWith(letterSpacing: 1.5),
              maxLines: 1,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            '${inviteExpiryText(code)}${dot}bir martalik',
            key: const Key('invite.expiry'),
            textAlign: TextAlign.center,
            style: GText.caption,
          ),
          const SizedBox(height: 12),
          GButton(
            key: const Key('invite.copy'),
            label: _copied ? 'Nusxa olindi' : 'Kodni nusxalash',
            icon: _copied ? GIcons.check : GIcons.clipboardText,
            kind: GButtonKind.ghost,
            size: GButtonSize.md,
            onPressed: _copy,
          ),
          const SizedBox(height: 10),
          Text(
            "Xodim «Parvoz Employees» ilovasida QR ni skanerlaydi yoki kodni kiritadi. Kod faqat hozir ko'rinadi — "
            'yangisi eskisini bekor qiladi.',
            style: GText.note,
          ),
        ],
      ),
    );
  }
}
