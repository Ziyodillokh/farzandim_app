import Foundation
import Security

/// Kalit amalini bajarib bo'lmadi — Dart tomonda `DeviceKeyException(code)`.
struct DeviceKeyError: Error {
  let code: String
  let message: String
}

/// Qurilma kaliti (TZ U03): P-256, Secure Enclave'da yaratiladi va undan chiqmaydi; telefon qayta ishga tushgach bir
/// marta ochilgandan keyin ishlaydi (fon refresh'i uchun), boshqa qurilmaga ko'chmaydi. Ochiq kalit — 65 bayt `04‖X‖Y`,
/// imzo — DER (server ikkalasini kutadi: docs/USTOZ-AUTH-API.md). Simulyatorda Secure Enclave yo'q — oddiy Keychain kaliti.
final class DeviceKeyStore {
  private let tag = Data("uz.parvoz.core.device-key.v1".utf8)
  /// Butun jarayon uchun bitta qulf: fon isolate'ining engine'i ham o'z plagin nusxasini yaratadi.
  private static let lock = NSLock()

  func publicKey() throws -> String {
    try locked {
      let key = try existingKey() ?? createKey()
      guard let publicKey = SecKeyCopyPublicKey(key) else {
        throw DeviceKeyError(code: "NO_PUBLIC_KEY", message: "Public key is not available")
      }
      var error: Unmanaged<CFError>?
      guard let data = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
        throw keyError("EXPORT_FAILED", error)
      }
      return data.base64EncodedString()
    }
  }

  func sign(_ message: Data) throws -> Data {
    try locked {
      guard let key = try existingKey() else {
        throw DeviceKeyError(code: "NO_KEY", message: "Device key does not exist")
      }
      var error: Unmanaged<CFError>?
      guard let signature = SecKeyCreateSignature(key, .ecdsaSignatureMessageX962SHA256, message as CFData, &error)
        as Data? else {
        throw keyError("SIGN_FAILED", error)
      }
      return signature
    }
  }

  func delete() throws {
    try locked {
      let status = SecItemDelete(baseQuery() as CFDictionary)
      guard status == errSecSuccess || status == errSecItemNotFound else {
        throw DeviceKeyError(code: "DELETE_FAILED", message: "SecItemDelete: \(status)")
      }
    }
  }

  // MARK: - Ichki

  private func baseQuery() -> [String: Any] {
    [
      kSecClass as String: kSecClassKey,
      kSecAttrKeyClass as String: kSecAttrKeyClassPrivate,
      kSecAttrApplicationTag as String: tag,
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
    ]
  }

  private func existingKey() throws -> SecKey? {
    var query = baseQuery()
    query[kSecReturnRef as String] = true
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let item, CFGetTypeID(item) == SecKeyGetTypeID() else {
      throw DeviceKeyError(code: "LOOKUP_FAILED", message: "SecItemCopyMatching: \(status)")
    }
    // CFGetTypeID tekshirildi — majburiy o'girish xavfsiz.
    return (item as! SecKey)
  }

  private func createKey() throws -> SecKey {
    var privateAttributes: [String: Any] = [
      kSecAttrIsPermanent as String: true,
      kSecAttrApplicationTag as String: tag,
    ]
    var attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
    ]
    #if targetEnvironment(simulator)
    privateAttributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    #else
    var accessError: Unmanaged<CFError>?
    guard let access = SecAccessControlCreateWithFlags(
      kCFAllocatorDefault,
      kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      .privateKeyUsage,
      &accessError
    ) else {
      throw keyError("ACCESS_CONTROL_FAILED", accessError)
    }
    privateAttributes[kSecAttrAccessControl as String] = access
    attributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave
    #endif
    attributes[kSecPrivateKeyAttrs as String] = privateAttributes
    var error: Unmanaged<CFError>?
    guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
      throw keyError("KEY_NOT_CREATED", error)
    }
    return key
  }

  private func keyError(_ code: String, _ error: Unmanaged<CFError>?) -> DeviceKeyError {
    let reason = error.map { String(describing: $0.takeRetainedValue()) } ?? "unknown"
    return DeviceKeyError(code: code, message: reason)
  }

  private func locked<T>(_ work: () throws -> T) throws -> T {
    Self.lock.lock()
    defer { Self.lock.unlock() }
    return try work()
  }
}
