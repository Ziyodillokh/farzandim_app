import CoreLocation
import Flutter
import UIKit
import UserNotifications

/// UIScene + AppDelegate'da OLDINDAN yaratilgan Flutter dvigateli — ATAYLAB.
///
/// • iOS 27 SDK bilan yig'ilgan ilova UIScene'siz ishga tushmaydi
///   (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption` crash,
///   iOS 27 simulyatorida tasdiqlangan) — klassik tartibga qaytib bo'lmaydi.
/// • Storyboard'dagi implicit engine (`FlutterImplicitEngineDelegate`) bilan esa
///   plaginlar ilova ishga tushib BO'LGANDAN keyin ro'yxatdan o'tardi:
///   firebase_messaging 15.x `UIApplicationDidFinishLaunchingNotification`ni
///   kutib sozlanadi — APNs token, bildirishnoma delegati va jim push
///   (`restrictions_sync`, `location_wake`) Dart'ga UMUMAN yetmasdi;
///   flutter_foreground_task ham fon vazifasini shu callback'da ro'yxatdan
///   o'tkazadi.
/// Shuning uchun dvigatel shu yerda yaratiladi va plaginlar `super`dan OLDIN
/// ro'yxatdan o'tadi; oynani SceneDelegate shu dvigatel bilan quradi. Fonda
/// (scene'siz) qayta ishga tushganda ham Dart `main()` ishlaydi.
@main
@objc class AppDelegate: FlutterAppDelegate {
  let flutterEngine = FlutterEngine(name: "parvoz")
  private let locationRelauncher = LocationRelauncher()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    flutterEngine.run()
    GeneratedPluginRegistrant.register(with: flutterEngine)
    if let registrar = flutterEngine.registrar(forPlugin: "MotionStepsPlugin") {
      MotionStepsPlugin.register(with: registrar)
    }
    if let registrar = flutterEngine.registrar(forPlugin: "ScreenTimePlugin") {
      ScreenTimePlugin.register(with: registrar)
    }
    // flutter_local_notifications: ilova ichida ko'rsatilgan bildirishnoma
    // ochiq paytda ham chiqsin va bosilganda javob kelsin (FlutterAppDelegate
    // hodisalarni plaginlarga uzatadi).
    UNUserNotificationCenter.current().delegate = self
    locationRelauncher.start(messenger: flutterEngine.binaryMessenger)
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

/// "Har doim" joylashuv ruxsati bo'lsa — sezilarli joy o'zgarishi monitoringi
/// (taxm. 500 m). `UIBackgroundModes`da `location` YO'Q (App Review 2.5.4):
/// doimiy fon oqimi o'rniga iOS shu hodisa bilan ilovani fonda qisqa uyg'otadi
/// (yopilgan bo'lsa qayta ishga tushiradi). Har hodisada Dart'ga
/// `significantChange` yuboriladi — u bitta aniq fix olib ota-onaga jo'natadi;
/// shu vaqt uchun fon vazifasi ochiladi. Dart hali tayyor bo'lmasa (fonda
/// qayta ishga tushish) hodisa kutib turadi: `consumePendingWake` uni bir marta
/// beradi, `wakeHandled` fon vazifasini yopadi. Koordinatalar uzatilmaydi.
private final class LocationRelauncher: NSObject, CLLocationManagerDelegate {
  private static let channelName = "uz.parvoz.growth/location"

  private let manager = CLLocationManager()
  private var channel: FlutterMethodChannel?
  private var isDartReady = false
  private var hasPendingWake = false
  private var backgroundTask: UIBackgroundTaskIdentifier = .invalid

  func start(messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: Self.channelName, binaryMessenger: messenger)
    channel.setMethodCallHandler { [weak self] call, result in
      guard let self else {
        result(false)
        return
      }
      switch call.method {
      case "consumePendingWake":
        self.isDartReady = true
        let pending = self.hasPendingWake
        self.hasPendingWake = false
        if !pending { self.endBackgroundTask() }
        result(pending)
      case "wakeHandled":
        self.endBackgroundTask()
        result(nil)
      default:
        result(FlutterMethodNotImplemented)
      }
    }
    self.channel = channel
    manager.delegate = self
    update()
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    update()
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    beginBackgroundTask()
    guard isDartReady, let channel else {
      hasPendingWake = true
      return
    }
    channel.invokeMethod("significantChange", arguments: nil) { [weak self] _ in
      self?.endBackgroundTask()
    }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

  /// Dart fix olib yuborguncha (≤ ~30 s) iOS ilovani to'xtatmasin.
  private func beginBackgroundTask() {
    guard backgroundTask == .invalid else { return }
    backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "parvoz.location") {
      [weak self] in self?.endBackgroundTask()
    }
  }

  private func endBackgroundTask() {
    guard backgroundTask != .invalid else { return }
    UIApplication.shared.endBackgroundTask(backgroundTask)
    backgroundTask = .invalid
  }

  private func update() {
    guard CLLocationManager.significantLocationChangeMonitoringAvailable() else { return }
    if manager.authorizationStatus == .authorizedAlways {
      manager.startMonitoringSignificantLocationChanges()
    } else {
      manager.stopMonitoringSignificantLocationChanges()
    }
  }
}
