import Flutter

/// `uz.parvoz.core/device_key` kanali. Keychain va Secure Enclave amallari alohida navbatda bajariladi (asosiy oqim
/// to'xtamaydi), natija asosiy oqimga qaytariladi.
public final class ParvozCorePlugin: NSObject, FlutterPlugin {
  private static let channelName = "uz.parvoz.core/device_key"

  private let keys = DeviceKeyStore()
  /// Barcha plagin nusxalari (asosiy va fon engine) uchun bitta navbat.
  private static let queue = DispatchQueue(label: "uz.parvoz.core.device-key")

  /// Biometriya — alohida kanal va navbat (oyna ochiq turganda qurilma kaliti amallari to'xtamaydi).
  private static let biometricChannelName = "uz.parvoz.core/biometric"
  private static let biometric = BiometricGate()

  public static func register(with registrar: FlutterPluginRegistrar) {
    let channel = FlutterMethodChannel(name: channelName, binaryMessenger: registrar.messenger())
    registrar.addMethodCallDelegate(ParvozCorePlugin(), channel: channel)
    let biometricChannel = FlutterMethodChannel(name: biometricChannelName, binaryMessenger: registrar.messenger())
    biometricChannel.setMethodCallHandler { call, result in biometric.handle(call, result: result) }
  }

  public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
    switch call.method {
    case "publicKey":
      run(result) { try self.keys.publicKey() }
    case "sign":
      guard let arguments = call.arguments as? [String: Any],
            let message = arguments["message"] as? FlutterStandardTypedData else {
        result(FlutterError(code: "BAD_ARGUMENT", message: "message is required", details: nil))
        return
      }
      run(result) { FlutterStandardTypedData(bytes: try self.keys.sign(message.data)) }
    case "delete":
      run(result) {
        try self.keys.delete()
        return nil
      }
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private func run(_ result: @escaping FlutterResult, _ work: @escaping () throws -> Any?) {
    Self.queue.async {
      let outcome: Any?
      do {
        outcome = try work()
      } catch let error as DeviceKeyError {
        outcome = FlutterError(code: error.code, message: error.message, details: nil)
      } catch {
        outcome = FlutterError(code: "KEYCHAIN_ERROR", message: error.localizedDescription, details: nil)
      }
      DispatchQueue.main.async { result(outcome) }
    }
  }
}
