// Kirish (A01–A12) ma'lumotlari: bolaning login/parol bilan kirishi, birinchi
// sozlash, akkauntni tiklash so'rovi va maktabga 6 xonali kod bilan ulanish
// (docs/KIRISH-AUTH-API.md, docs/KIRISH-SCHOOL-API.md).

import 'package:farzandim_child/features/school/domain/school_json.dart';

/// Login formati (server bilan bir xil): kichik lotin harfi bilan boshlanadi.
final kLoginPattern = RegExp(r'^[a-z][a-z0-9._]{3,23}$');

/// Bola paroli: 8–64 belgi, kamida bitta harf va bitta raqam.
const kPasswordMin = 8;
const kPasswordMax = 64;

/// Maktab kodi — 6 ta raqam (boshida nol bo'lishi mumkin).
const kSchoolCodeLength = 6;

bool isStrongEnough(String password, {String? login}) =>
    password.length >= kPasswordMin &&
    password.length <= kPasswordMax &&
    RegExp('[A-Za-z]').hasMatch(password) &&
    RegExp(r'\d').hasMatch(password) &&
    password.toLowerCase() != login?.toLowerCase();

/// Parol kuchi (A09 belgisi uchun): 0 — juda kuchsiz … 3 — kuchli.
int passwordStrength(String password) {
  if (password.isEmpty) return 0;
  var score = 0;
  if (password.length >= kPasswordMin) score++;
  if (RegExp('[A-Za-z]').hasMatch(password) &&
      RegExp(r'\d').hasMatch(password)) {
    score++;
  }
  if (password.length >= 12 ||
      RegExp(r'[^A-Za-z0-9]').hasMatch(password) ||
      (RegExp('[a-z]').hasMatch(password) &&
          RegExp('[A-Z]').hasMatch(password))) {
    score++;
  }
  return score;
}

/// Bu qurilma bola uchun: asosiy (ota-ona nazorati shu yerda) yoki qo'shimcha.
enum DeviceRole { main, secondary }

/// Muvaffaqiyatli kirish — tokenlar va bola.
class ChildSession {
  const ChildSession({
    required this.accessToken,
    required this.refreshToken,
    required this.childId,
    required this.childName,
    required this.role,
    this.sessionId,
    this.parentId,
    this.userId,
  });

  static ChildSession? tryFromJson(Object? json) {
    if (json is! Map || json['status'] != 'OK') return null;
    final access = jsonNonEmpty(json['accessToken']);
    final refresh = jsonNonEmpty(json['refreshToken']);
    final child = json['child'];
    final childId = child is Map ? jsonNonEmpty(child['id']) : null;
    if (access == null || refresh == null || childId == null) return null;
    return ChildSession(
      accessToken: access,
      refreshToken: refresh,
      childId: childId,
      childName: child is Map ? jsonText(child['name']) : '',
      sessionId: jsonNonEmpty(json['sessionId']),
      parentId: child is Map ? jsonNonEmpty(child['parentId']) : null,
      userId: json['user'] is Map
          ? jsonNonEmpty((json['user'] as Map)['id'])
          : null,
      role: json['deviceRole'] == 'MAIN'
          ? DeviceRole.main
          : DeviceRole.secondary,
    );
  }

  final String accessToken;
  final String refreshToken;
  final String childId;
  final String childName;
  final String? sessionId;
  final DeviceRole role;

  /// Bolaning ota-onasi (server `child.parentId`; eski javoblarda yo'q).
  final String? parentId;

  /// Bolaning foydalanuvchi id'si (`user.id`) — yozishmalarda yo'nalish.
  final String? userId;
}

/// Kirish natijasi: tayyor sessiya yoki birinchi sozlash (A09) kerak.
sealed class LoginResult {
  const LoginResult();

  static LoginResult? tryFromJson(Object? json) {
    if (json is! Map) return null;
    if (json['status'] == 'SETUP_REQUIRED') {
      final token = jsonNonEmpty(json['setupToken']);
      final child = json['child'];
      if (token == null) return null;
      return LoginNeedsSetup(
        setupToken: token,
        childName: child is Map ? jsonText(child['name']) : '',
      );
    }
    final session = ChildSession.tryFromJson(json);
    return session == null ? null : LoginOk(session);
  }
}

final class LoginOk extends LoginResult {
  const LoginOk(this.session);

  final ChildSession session;
}

final class LoginNeedsSetup extends LoginResult {
  const LoginNeedsSetup({required this.setupToken, required this.childName});

  final String setupToken;
  final String childName;
}

/// Kirish xatolari.
enum KirishError {
  /// Login yoki parol noto'g'ri (boshqa akkaunt haqida hech narsa aytilmaydi).
  invalidCredentials,

  /// Juda ko'p urinish — [KirishException.retryAfter] dan keyin.
  locked,

  /// So'rovlar chegarasi (IP / kunlik limit) — blok emas, keyinroq urinish.
  rateLimited,

  /// Vaqtinchalik parol to'g'ri, lekin muddati (14 kun) o'tgan.
  tempExpired,

  /// Maktab kodi ishlamadi (xato, muddati o'tgan yoki band).
  codeInvalid,

  /// Bola allaqachon boshqa o'quvchiga ulangan.
  alreadyEnrolled,

  /// Ma'lumot noto'g'ri (masalan parol qoidaga mos emas).
  validation,

  /// Sozlash havolasi eskirgan — qaytadan kirish kerak.
  setupExpired,

  network,
  unknown,
}

class KirishException implements Exception {
  const KirishException(this.error, {this.retryAfter});

  final KirishError error;
  final Duration? retryAfter;

  @override
  String toString() => 'KirishException($error)';
}

/// Tiklash kanali (A03).
enum RecoveryChannel { parent, school }

/// Tiklash so'rovi chiptasi — holatni so'rash uchun (qurilmada saqlanadi).
class RecoveryTicket {
  const RecoveryTicket({
    required this.requestId,
    required this.pollToken,
    required this.channel,
    required this.createdAt,
  });

  static RecoveryTicket? tryFromJson(Object? json) {
    if (json is! Map) return null;
    final id = jsonNonEmpty(json['requestId']);
    final token = jsonNonEmpty(json['pollToken']);
    final createdAt = DateTime.tryParse('${json['createdAt']}');
    if (id == null || token == null) return null;
    return RecoveryTicket(
      requestId: id,
      pollToken: token,
      channel: json['channel'] == 'SCHOOL'
          ? RecoveryChannel.school
          : RecoveryChannel.parent,
      createdAt: createdAt ?? DateTime.now(),
    );
  }

  final String requestId;
  final String pollToken;
  final RecoveryChannel channel;
  final DateTime createdAt;

  Map<String, Object> toJson() => {
    'requestId': requestId,
    'pollToken': pollToken,
    'channel': channel == RecoveryChannel.school ? 'SCHOOL' : 'PARENT',
    'createdAt': createdAt.toIso8601String(),
  };
}

enum RecoveryState { received, restored, rejected }

/// Tiklash holati (A04).
class RecoveryStatus {
  const RecoveryStatus({
    required this.state,
    required this.createdAt,
    this.channel,
    this.restoredAt,
    this.signedOutAt,
  });

  static RecoveryStatus? tryFromJson(Object? json) {
    if (json is! Map) return null;
    final createdAt = jsonInstant(json['createdAt']);
    if (createdAt == null) return null;
    return RecoveryStatus(
      state: switch (json['status']) {
        'RESTORED' => RecoveryState.restored,
        'REJECTED' => RecoveryState.rejected,
        _ => RecoveryState.received,
      },
      createdAt: createdAt,
      channel: switch (json['channel']) {
        'SCHOOL' => RecoveryChannel.school,
        'PARENT' => RecoveryChannel.parent,
        _ => null,
      },
      restoredAt: jsonInstant(json['restoredAt']),
      signedOutAt: jsonInstant(json['signedOutAt']),
    );
  }

  final RecoveryState state;
  final DateTime createdAt;

  /// Kim tiklaydi — server maktab o'rniga ota-onaga o'tkazgan bo'lishi mumkin
  /// (bola maktabga bog'lanmagan bo'lsa); chiptadagidan ustun.
  final RecoveryChannel? channel;
  final DateTime? restoredAt;
  final DateTime? signedOutAt;
}

/// O'quvchi sloti holati (A07).
enum StudentLinkState { none, underReview, confirmed, correction }

/// Ota-ona sloti holati (A07).
enum ParentLinkState { none, pending, underReview, confirmed, expired }

/// `GET /child/school/link-status`.
class LinkStatus {
  const LinkStatus({
    required this.student,
    required this.parent,
    this.schoolName,
    this.className,
    this.expiresAt,
  });

  static const none = LinkStatus(
    student: StudentLinkState.none,
    parent: ParentLinkState.none,
  );

  static LinkStatus fromJson(Object? json) {
    if (json is! Map) return none;
    final student = json['student'];
    final parent = json['parent'];
    final state = switch (student is Map ? student['status'] : null) {
      'UNDER_REVIEW' => StudentLinkState.underReview,
      'CONFIRMED' => StudentLinkState.confirmed,
      'CORRECTION' => StudentLinkState.correction,
      _ => StudentLinkState.none,
    };
    final confirmed = state == StudentLinkState.confirmed;
    return LinkStatus(
      student: state,
      parent: switch (parent is Map ? parent['status'] : null) {
        'PENDING' => ParentLinkState.pending,
        // Ota-ona kod kiritdi, telefoni maktabda yo'q — xodim tekshiradi.
        'UNDER_REVIEW' => ParentLinkState.underReview,
        'CONFIRMED' => ParentLinkState.confirmed,
        'EXPIRED' => ParentLinkState.expired,
        _ => ParentLinkState.none,
      },
      // Maktab va sinf nomi faqat tasdiqlangach ko'rsatiladi.
      schoolName: confirmed && student is Map
          ? jsonNonEmpty(student['schoolName'])
          : null,
      className: confirmed && student is Map
          ? jsonNonEmpty(student['className'])
          : null,
      expiresAt: jsonInstant(json['expiresAt']),
    );
  }

  final StudentLinkState student;
  final ParentLinkState parent;
  final String? schoolName;
  final String? className;
  final DateTime? expiresAt;
}

/// Ta'lim tili (A06). Qoraqalpoq — ta'lim tili sifatida tanlanadi (ilova
/// interfeysi hali o'zbek/rus/ingliz).
enum EducationLanguage { uz, ru, kaa }
