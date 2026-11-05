// Kutubxona yordamchilari: oxirgi tinglangan audiokitob («Davom ettirish»),
// maqola o'qish vaqti, maqola xatcho'plari va matn o'lchami (qurilmada).

import 'package:farzandim_child/features/articles/data/models/article_model.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _lastAudiobookKey = 'g5_last_audiobook_v1';
const _articleBookmarksKey = 'g5_article_bookmarks_v1';
const _articleTextScaleKey = 'g5_article_text_scale_v1';

/// Audiopleer joyni shu kalit bilan saqlaydi (`audio_player_provider.dart`).
String audiobookPositionKey(String id) => 'audiobook_pos_$id';

/// Daqiqasiga o'qiladigan so'zlar (bolalar uchun sekinroq).
const kReadingWordsPerMinute = 160;

int articleReadingMinutes(ArticleModel article) {
  final words = article.body
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty)
      .length;
  return (words / kReadingWordsPerMinute).ceil().clamp(1, 120);
}

@immutable
class LastAudiobook {
  const LastAudiobook({required this.id, required this.position});

  final String id;
  final Duration position;
}

final lastAudiobookProvider =
    AsyncNotifierProvider<LastAudiobookNotifier, LastAudiobook?>(
      LastAudiobookNotifier.new,
    );

class LastAudiobookNotifier extends AsyncNotifier<LastAudiobook?> {
  @override
  Future<LastAudiobook?> build() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final id = prefs.getString(_lastAudiobookKey);
      if (id == null || id.isEmpty) return null;
      final seconds = prefs.getInt(audiobookPositionKey(id)) ?? 0;
      return LastAudiobook(
        id: id,
        position: Duration(seconds: seconds),
      );
    } on Object catch (e) {
      debugPrint('[library] oxirgi audiokitob o\'qilmadi: $e');
      return null;
    }
  }

  Future<void> remember(String id) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_lastAudiobookKey, id);
    } on Object catch (e) {
      debugPrint('[library] oxirgi audiokitob saqlanmadi: $e');
    }
    ref.invalidateSelf();
  }
}

/// Saqlangan (xatcho'p qo'yilgan) maqolalar.
final articleBookmarksProvider =
    AsyncNotifierProvider<ArticleBookmarksNotifier, Set<String>>(
      ArticleBookmarksNotifier.new,
    );

class ArticleBookmarksNotifier extends AsyncNotifier<Set<String>> {
  @override
  Future<Set<String>> build() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return Set.unmodifiable(
        prefs.getStringList(_articleBookmarksKey) ?? const <String>[],
      );
    } on Object catch (e) {
      debugPrint('[library] xatcho\'plar o\'qilmadi: $e');
      return const {};
    }
  }

  Future<void> toggle(String id) async {
    final current = state.valueOrNull ?? const <String>{};
    final next = current.contains(id)
        ? ({...current}..remove(id))
        : {...current, id};
    state = AsyncData(Set.unmodifiable(next));
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_articleBookmarksKey, next.toList());
    } on Object catch (e) {
      debugPrint('[library] xatcho\'p saqlanmadi: $e');
    }
  }
}

/// Maqola matni masshtabi (A− / A+): 0.85 … 1.6.
const kArticleScaleMin = .85;
const kArticleScaleMax = 1.6;
const kArticleScaleStep = .15;

final articleTextScaleProvider =
    AsyncNotifierProvider<ArticleTextScaleNotifier, double>(
      ArticleTextScaleNotifier.new,
    );

class ArticleTextScaleNotifier extends AsyncNotifier<double> {
  @override
  Future<double> build() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return (prefs.getDouble(_articleTextScaleKey) ?? 1).clamp(
        kArticleScaleMin,
        kArticleScaleMax,
      );
    } on Object {
      return 1;
    }
  }

  Future<void> change(double delta) async {
    final next = ((state.valueOrNull ?? 1) + delta).clamp(
      kArticleScaleMin,
      kArticleScaleMax,
    );
    state = AsyncData(next);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setDouble(_articleTextScaleKey, next);
    } on Object catch (e) {
      debugPrint('[library] matn o\'lchami saqlanmadi: $e');
    }
  }
}
