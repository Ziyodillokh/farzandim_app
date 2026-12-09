// Yo'nalish manzillari — sahifalar va router bir-birini import qilmasin (aylanma bog'liqlik yo'q).

abstract final class AppRoutes {
  static const home = '/';
  static const messages = '/messages';
  static const homework = '/homework';
  static const classes = '/classes';
  static const notifications = '/notifications';
  static const connect = '/connect';
  static const login = '/login';
  static const profile = '/profile';
  static const blocked = '/blocked';
  static const update = '/update';

  /// Tablar ichidan ochiladigan sahifalar (tab menyusi ustida, to'liq ekran).
  static String thread(String id) => '$messages/thread/${Uri.encodeComponent(id)}';
  static const newHomework = '$homework/new';
  static String submissions(String assignmentId) => '$homework/${Uri.encodeComponent(assignmentId)}';
  static String review(String assignmentId, {String? studentId}) => Uri(
    path: '${submissions(assignmentId)}/review',
    queryParameters: studentId == null ? null : {'student': studentId},
  ).toString();
}
