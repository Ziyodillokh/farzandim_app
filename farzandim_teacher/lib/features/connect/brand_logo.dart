// «Parvoz Employees» belgisi (ilova ikonkasi bilan bir xil rasm) — ulanish va kirish ekranlari tepasida.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/widgets.dart';

const brandLogoAsset = 'assets/brand/app_icon.png';

/// Dumaloq burchakli kvadrat (burchaklar rasmning o'zida). Ekran zichligiga mos o'lchamda yechiladi — 512 px rasm
/// xotirani band qilmaydi. Bezak: ekran o'quvchi uchun yonidagi «Parvoz Employees» yozuvi yetarli.
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.size = 76});

  final double size;

  @override
  Widget build(BuildContext context) {
    final cache = (size * MediaQuery.devicePixelRatioOf(context)).round();
    return ExcludeSemantics(
      child: Image.asset(
        brandLogoAsset,
        width: size,
        height: size,
        cacheWidth: cache,
        cacheHeight: cache,
        errorBuilder: (context, _, _) => GTile(icon: GIcons.qrCode, size: size),
      ),
    );
  }
}
