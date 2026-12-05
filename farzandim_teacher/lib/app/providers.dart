// Ilova bo'ylab umumiy qiymatlar — `bootstrap()` ularni ProviderScope'da beradi (testlarda — soxta qiymatlar).

import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

final parvozCoreProvider = Provider<ParvozCore>((ref) => throw UnimplementedError('bootstrap() beradi'));

final appEnvProvider = Provider<AppEnv>((ref) => throw UnimplementedError('bootstrap() beradi'));

/// Ishga tushishda omborda sessiya bor edimi (tarmoqsiz `restore()` natijasi).
final initialSignedInProvider = Provider<bool>((ref) => false);

/// Saqlangan sessiyani keyinroq ham tiklash mumkinmi: birinchi ishga tushishdagi tozalash chala qolgan bo'lsa — yo'q
/// (Keychain'dagi sessiya eski o'rnatishniki bo'lishi mumkin; keyingi ishga tushishda tozalash qayta uriniladi).
final sessionResumeAllowedProvider = Provider<bool>((ref) => true);
