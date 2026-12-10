// Pastki menyu (4 tab: Bugun · Oʻqish · Maktab · Men) va pastki varaq (sheet).

import 'package:farzandim_teacher/design/icons/g_icon.dart';
import 'package:farzandim_teacher/design/tokens.dart';
import 'package:farzandim_teacher/design/typography.dart';
import 'package:farzandim_teacher/design/widgets/g_glass.dart';
import 'package:farzandim_teacher/design/widgets/g_pressable.dart';
import 'package:flutter/material.dart';

/// Tab ildiz ekranlari ostida menyu egallaydigan joy (GScreen shuni zaxiralaydi).
class GTabInset extends InheritedWidget {
  const GTabInset({required this.height, required super.child, super.key});

  final double height;

  static double of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<GTabInset>()?.height ?? 0;

  @override
  bool updateShouldNotify(GTabInset old) => old.height != height;
}

/// Menyu balandligi: 72 + pastdan 20 + yuqoridan 12 nafas.
const kGTabBarHeight = 104.0;

class GTabItem {
  const GTabItem({required this.label, required this.icon, this.count = 0});

  final String label;
  final GIconData icon;

  /// Nishon (`.pdock .cnt`): e'tibor kutayotganlar soni; 0 — nishon yo'q.
  final int count;

  GTabItem withCount(int count) => GTabItem(label: label, icon: icon, count: count);
}

/// Nishondagi yozuv: 99 dan ko'pi — «99+».
String gTabCountText(int count) => count > 99 ? '99+' : '$count';

/// Suzuvchi shisha menyu: 72px, yon tomonlardan 14px, pastdan 20px + xavfsiz zona.
class GTabBar extends StatelessWidget {
  const GTabBar({
    required this.items,
    required this.currentIndex,
    required this.onSelect,
    super.key,
  });

  final List<GTabItem> items;
  final int currentIndex;
  final ValueChanged<int> onSelect;

  static const _radius = 28.0;

  /// Tab yozuvining har ikki yonidagi bo'shliq: katta shriftda ham qo'shni yozuvlar bir-biriga yopishmaydi.
  static const _labelGap = 3.0;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(14, 0, 14, 20 + bottom),
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(_radius),
          boxShadow: const [
            BoxShadow(
              color: Color(0xD9000000),
              offset: Offset(0, 24),
              blurRadius: 44,
              spreadRadius: -16,
            ),
          ],
        ),
        // Blur ishlatilmaydi: fon 88–94% qoplangan, blur ko'rinmaydi, lekin har
        // kadrda qimmat qatlam qo'shadi.
        child: ClipRRect(
          borderRadius: BorderRadius.circular(_radius),
          child: CustomPaint(
            foregroundPainter: const GRingPainter(
              radius: _radius,
              gradient: LinearGradient(
                begin: Alignment(-.34, -.94),
                end: Alignment(.34, .94),
                colors: [
                  Color(0x33FFFFFF),
                  Color(0x0DFFFFFF),
                  Color(0x08FFFFFF),
                  Color(0x2496B9FF),
                ],
                stops: [0, .4, .6, 1],
              ),
            ),
            child: Container(
              height: 72,
              padding: const EdgeInsets.symmetric(horizontal: 6),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xE0121A32), Color(0xF0080C1B)],
                ),
              ),
              child: LayoutBuilder(
                builder: (context, constraints) {
                  // Hamma tab yozuvi bitta o'lchamda; yonma-yon yozuvlar orasida kamida 2 × _labelGap.
                  final labelStyle = uniformFitStyle(
                    GText.tab,
                    [for (final item in items) item.label],
                    constraints.maxWidth / items.length - _labelGap * 2,
                    textScaler: MediaQuery.textScalerOf(context),
                    textDirection: Directionality.of(context),
                  );
                  return Row(
                    children: [
                      for (var i = 0; i < items.length; i++) Expanded(child: _tab(i, labelStyle)),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _tab(int index, TextStyle labelStyle) {
    final item = items[index];
    final on = index == currentIndex;
    final color = on ? GColors.white : GColors.textFaint;
    return GPressable(
      onTap: () => onSelect(index),
      selected: on,
      exclusive: true,
      semanticLabel: item.count > 0 ? '${item.label}, ${gTabCountText(item.count)} ta yangi' : item.label,
      pressedScale: .94,
      haptic: !on,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              _pill(item, on: on, color: color),
              const SizedBox(height: 4),
              // Katta shriftda yozuv kesilmaydi va ikkiga bo'linmaydi — hamma tab bir xil kichrayadi (labelStyle);
              // FittedBox — 72px balandlik va yaxlitlash uchun zaxira.
              Flexible(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: _labelGap),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      item.label,
                      maxLines: 1,
                      softWrap: false,
                      style: labelStyle.copyWith(color: color),
                    ),
                  ),
                ),
              ),
            ],
          ),
          // Dizayn (`.pdock .t .cnt`): tab tepasidan 6 px, o'rtasidan 3 px o'ngda — belgi ustiga chiqadi; katta shriftda
          // ham menyu ichida qoladi.
          if (item.count > 0)
            Positioned(
              top: 6,
              left: 0,
              right: 0,
              child: Row(
                children: [
                  const Spacer(),
                  Expanded(
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: Padding(padding: const EdgeInsets.only(left: 3), child: _TabCount(item.count)),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  static Widget _pill(GTabItem item, {required bool on, required Color color}) => AnimatedContainer(
    duration: const Duration(milliseconds: 180),
    width: 48,
    height: 30,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(15),
      gradient: on
          ? const LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [GColors.primary, GColors.primaryMid],
            )
          : null,
      boxShadow: on
          ? const [
              BoxShadow(
                color: Color(0xCC2F63F5),
                offset: Offset(0, 8),
                blurRadius: 18,
                spreadRadius: -6,
              ),
            ]
          : null,
    ),
    alignment: Alignment.center,
    child: GIcon(
      item.icon,
      size: 22,
      color: color,
      secondaryOpacity: .3,
    ),
  );
}

/// Tab nishoni (`.cnt`): ko'k dumaloq, menyu rangidagi halqa bilan. Son bo'linmaydi; katta shriftda nishon menyudan
/// chiqib ketmasligi uchun kattalashish chegaralanadi (son ekran o'quvchiga tab nomi bilan aytiladi).
class _TabCount extends StatelessWidget {
  const _TabCount(this.count);

  final int count;

  static const _fill = Color(0xFF3D6FF2);
  static const _ring = Color(0xFF10172F);

  @override
  Widget build(BuildContext context) => MediaQuery.withClampedTextScaling(
    maxScaleFactor: 1.3,
    child: Container(
      key: const Key('tab.count'),
      constraints: const BoxConstraints(minWidth: 18, minHeight: 18),
      padding: const EdgeInsets.symmetric(horizontal: 5),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: _fill,
        borderRadius: BorderRadius.circular(9),
        border: Border.all(color: _ring, width: 2, strokeAlign: BorderSide.strokeAlignOutside),
      ),
      child: Text(
        gTabCountText(count),
        maxLines: 1,
        softWrap: false,
        style: GText.onest(10.5, weight: FontWeight.w700, color: GColors.white),
      ),
    ),
  );
}

/// Pastdan chiqadigan varaq (tasdiqlash, filtr, tanlov).
Future<T?> showGSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  bool dismissible = true,
}) {
  return showModalBottomSheet<T>(
    context: context,
    // Tab ildizidan ochilganda ham suzuvchi menyu ustida chiqsin.
    useRootNavigator: true,
    isScrollControlled: true,
    // Klaviatura ochilib varaq to'la balandlikka cho'zilsa ham holat qatori (soat) ostiga kirmasin; pastki chekinish
    // `_GSheet` ning o'zida.
    useSafeArea: true,
    isDismissible: dismissible,
    enableDrag: dismissible,
    backgroundColor: Colors.transparent,
    barrierColor: const Color(0x9E03060F),
    builder: (context) => _GSheet(child: builder(context)),
  );
}

class _GSheet extends StatelessWidget {
  const _GSheet({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom + MediaQuery.viewInsetsOf(context).bottom;
    return Container(
      padding: EdgeInsets.fromLTRB(20, 10, 20, 28 + bottom),
      decoration: const BoxDecoration(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(GRadius.sheet),
        ),
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xF7141C36), Color(0xFC090D1D)],
        ),
        boxShadow: [
          BoxShadow(
            color: Color(0xCC000000),
            offset: Offset(0, -24),
            blurRadius: 60,
            spreadRadius: -10,
          ),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        child: DefaultTextStyle(
          style: GText.body,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0x2EFFFFFF),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              // Past ekranda yoki klaviatura ochiq bo'lsa varaq sig'maydi — ichi aylanadi (qisqa varaq o'zgarmaydi).
              // `Clip.none` — tugma soyasi va maydon fokus chizig'i chetda kesilmasin.
              Flexible(
                child: SingleChildScrollView(clipBehavior: Clip.none, child: child),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
