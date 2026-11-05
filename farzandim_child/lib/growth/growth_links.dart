// Growth v5 ekranlari orasidagi o'tishlar — bitta joyda.
//
// Konsepsiyadagi har bir tugma shu yerdagi funksiya orqali ochiladi. Hali
// qurilmagan v5 ekranlar o'z bosqichigacha mavjud (eski) ekranga olib boradi —
// hech bir tugma bo'sh qolmaydi. Bosqich tugaganda faqat shu fayl o'zgaradi.

import 'package:farzandim_child/features/kelajak/presentation/kelajak_navigation.dart';
import 'package:farzandim_child/features/learning/domain/subject.dart';
import 'package:farzandim_child/features/learning/presentation/learning_navigation.dart';
import 'package:farzandim_child/growth/growth_routes.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

abstract final class GrowthLinks {
  /// B02 · Bildirishnomalar (hozircha eski ro'yxat).
  static void notifications(BuildContext context) =>
      _push(context, '/notifications');

  /// F03 · SOS (6-bosqichgacha: SOS tugmasi bor yozishmalar ekrani).
  static void sos(BuildContext context) => _push(context, '/chats');

  /// I06 · Daraja va nishonlar (4-bosqichgacha: eski profil).
  static void level(BuildContext context) => _push(context, '/profile');

  /// M01 · Maktab tabi.
  static void schoolTab(BuildContext context) =>
      context.go(GrowthV5Routes.school);

  /// U01 · O'qish tabi.
  static void learnTab(BuildContext context) =>
      context.go(GrowthV5Routes.learn);

  /// K02 · Kunning savoli (6-bosqichgacha: Kelajak kunlik testi).
  static void dailyQuestion(BuildContext context, String? type) {
    if (type == null) {
      openKelajakHub(context);
    } else {
      openKelajakSession(context, type);
    }
  }

  /// U04 · Fan bo'yicha mashq.
  static void practice(BuildContext context, Subject subject) =>
      _push(context, GrowthV5Routes.practice(subject));

  /// A06 · Sinf va fanlar (5-bosqichgacha: mavjud sozlash ekrani).
  static void learningSetup(BuildContext context) =>
      _push(context, LearningRoutes.setup);

  static void _push(BuildContext context, String location) {
    HapticFeedback.selectionClick();
    context.push(location);
  }
}
