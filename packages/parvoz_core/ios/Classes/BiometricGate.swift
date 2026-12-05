import Flutter
import Foundation
import LocalAuthentication
import Security

/// `uz.parvoz.core/biometric` kanali (TZ U04): Face ID / Touch ID. Keychain yozuvi `.biometryCurrentSet` bilan —
/// yozuvni faqat hozirgi ro'yxatdagi barmoq izi / yuz ochadi; ro'yxat o'zgarsa yozuv ochilmaydi (`invalidated`).
/// Qurilma paroli bilan ochish yo'q (faqat biometriya). Keychain so'rovi oynani kutib turadi — alohida navbatda.
final class BiometricGate {
  private static let service = "uz.parvoz.core.biometric"
  private static let account = "gate.v1"
  private static let queue = DispatchQueue(label: "uz.parvoz.core.biometric")
  /// O'chirish oyna kutayotgan navbatda turmaydi (tozalash ochiq Face ID oynasi tufayli to'xtab qolmasin).
  private static let deleteQueue = DispatchQueue(label: "uz.parvoz.core.biometric.delete")

  func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    let arguments = call.arguments as? [String: Any] ?? [:]
    let title = arguments["title"] as? String ?? ""
    let cancel = arguments["cancel"] as? String ?? ""
    switch call.method {
    case "availability":
      result(Self.availability())
    case "enable":
      run(result) { Self.enable(title: title, cancel: cancel) }
    case "authenticate":
      run(result) { Self.authenticate(title: title, cancel: cancel) }
    case "disable":
      Self.deleteQueue.async {
        Self.delete()
        DispatchQueue.main.async { result(nil) }
      }
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private func run(_ result: @escaping FlutterResult, _ work: @escaping () -> Any?) {
    Self.queue.async {
      let outcome = work()
      DispatchQueue.main.async { result(outcome) }
    }
  }

  private static func availability() -> String {
    var error: NSError?
    if LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) { return "available" }
    switch (error as? LAError)?.code {
    case .biometryNotEnrolled?: return "notEnrolled"
    default: return "unsupported"
    }
  }

  private static func enable(title: String, cancel: String) -> String {
    delete()
    guard availability() == "available" else { return "unavailable" }
    var accessError: Unmanaged<CFError>?
    guard let access = SecAccessControlCreateWithFlags(
      nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .biometryCurrentSet, &accessError
    ) else { return "unavailable" }
    var secret = Data(count: 32)
    let random = secret.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, 32, $0.baseAddress!) }
    guard random == errSecSuccess else { return "unavailable" }
    let added = SecItemAdd([
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: service,
      kSecAttrAccount: account,
      kSecAttrAccessControl: access,
      kSecValueData: secret,
    ] as CFDictionary, nil)
    guard added == errSecSuccess else { return "unavailable" }
    let outcome = authenticate(title: title, cancel: cancel)
    if outcome != "success" { delete() }
    return outcome
  }

  private static func authenticate(title: String, cancel: String) -> String {
    var error: NSError?
    let context = LAContext()
    if !context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
      switch (error as? LAError)?.code {
      case .biometryLockout?: return "lockout"
      // Face ID / barmoq izlari o'chirilgan — yozuv ham ochilmaydi.
      case .biometryNotEnrolled?:
        delete()
        return "invalidated"
      default: return "unavailable"
      }
    }
    context.localizedReason = title
    context.localizedCancelTitle = cancel
    context.localizedFallbackTitle = ""
    var item: CFTypeRef?
    let status = SecItemCopyMatching([
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: service,
      kSecAttrAccount: account,
      kSecReturnData: true,
      kSecMatchLimit: kSecMatchLimitOne,
      kSecUseAuthenticationContext: context,
    ] as CFDictionary, &item)
    switch status {
    case errSecSuccess: return item is Data ? "success" : "unavailable"
    case errSecUserCanceled: return "cancelled"
    // Tanilmadi, tizim bekor qildi yoki Face ID ruxsati yo'q — haqiqiy blok `canEvaluatePolicy` da (`biometryLockout`).
    case errSecAuthFailed: return "unavailable"
    case errSecItemNotFound, errSecInvalidItemRef:
      // Ro'yxat o'zgargan (yozuv bekor) yoki biometriya yoqilmagan.
      delete()
      return "invalidated"
    default: return "unavailable"
    }
  }

  private static func delete() {
    SecItemDelete([
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: service,
      kSecAttrAccount: account,
    ] as CFDictionary)
  }
}
