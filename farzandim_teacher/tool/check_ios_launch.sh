#!/usr/bin/env bash
# iOS ishga tushish shabloni (TZ P25, R11) buzilmaganini tekshiradi. Shablon — feat/growth-v5 dagi ota-ona / bola
# ilovalaridan so'zma-so'z: iOS 27 SDK UIScene'siz ilovani ishga tushirmaydi, storyboard'dagi implicit engine esa
# plaginlarni kech ro'yxatdan o'tkazadi (firebase_messaging APNs tokenini olmaydi — push yetmaydi).
set -euo pipefail

cd "$(dirname "$0")/../ios/Runner"
fail=0

need() { # fayl naqsh izoh
  if ! grep -Eq "$2" "$1"; then
    echo "XATO: $1 — $3"
    fail=1
  fi
}

forbid() { # fayl naqsh izoh
  if grep -Eq "$2" "$1"; then
    echo "XATO: $1 — $3"
    fail=1
  fi
}

need AppDelegate.swift 'let flutterEngine = FlutterEngine\(name:' "dvigatel AppDelegate'da yaratilishi kerak"
need AppDelegate.swift 'flutterEngine\.run\(\)' "dvigatel didFinishLaunching'da ishga tushishi kerak"
need AppDelegate.swift 'GeneratedPluginRegistrant\.register\(with: flutterEngine\)' "plaginlar shu dvigatelga ro'yxatdan o'tishi kerak"
forbid AppDelegate.swift 'class AppDelegate[^{]*FlutterImplicitEngineDelegate|didInitializeImplicitFlutterEngine' \
  "implicit engine — push'lar yetmaydi"

# Plaginlar `super` dan OLDIN ro'yxatdan o'tadi.
register_line=$(grep -n 'GeneratedPluginRegistrant.register(with: flutterEngine)' AppDelegate.swift | head -1 | cut -d: -f1 || true)
super_line=$(grep -n 'return super.application' AppDelegate.swift | head -1 | cut -d: -f1 || true)
if [[ -z "$register_line" || -z "$super_line" || "$register_line" -ge "$super_line" ]]; then
  echo "XATO: AppDelegate.swift — plaginlar super.application dan oldin ro'yxatdan o'tishi kerak"
  fail=1
fi

need SceneDelegate.swift 'UIWindowSceneDelegate' "SceneDelegate o'z oynasini quradi"
need SceneDelegate.swift 'FlutterViewController\(' "oyna FlutterViewController bilan"
need SceneDelegate.swift 'engine: appDelegate\.flutterEngine' "oyna AppDelegate dvigateli bilan"
need SceneDelegate.swift 'FlutterPluginSceneLifeCycleDelegate' "scene hodisalari plaginlarga uzatiladi"

need Info.plist 'UIApplicationSceneManifest' "UIScene manifesti shart (iOS 27)"
need Info.plist '\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate' "SceneDelegate klassi manifestda"
forbid Info.plist 'UISceneStoryboardFile' "scene storyboard — implicit engine yaratadi"

if [[ "$fail" -ne 0 ]]; then
  echo "iOS ishga tushish shabloni buzilgan (docs/USTOZ-REJA.md, P25)."
  exit 1
fi
echo "iOS ishga tushish shabloni: OK"
