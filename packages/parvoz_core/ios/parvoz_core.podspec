Pod::Spec.new do |s|
  s.name             = 'parvoz_core'
  s.version          = '0.1.0'
  s.summary          = 'Parvoz mobil ilovalari yadrosi: qurilma kaliti (Secure Enclave) va kuchli biometriya.'
  s.description      = 'Parvoz Ustoz qurilma kaliti: P-256, Secure Enclave, imzolangan refresh uchun.'
  s.homepage         = 'https://farzandimedu.uz'
  s.license          = { :type => 'Proprietary', :text => 'Parvoz — barcha huquqlar himoyalangan.' }
  s.author           = 'Parvoz'
  s.source           = { :path => '.' }
  s.source_files     = 'Classes/**/*'
  s.dependency 'Flutter'
  s.platform         = :ios, '15.0'
  s.frameworks       = 'Security', 'LocalAuthentication'

  # Flutter.framework does not contain a i386 slice.
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'EXCLUDED_ARCHS[sdk=iphonesimulator*]' => 'i386' }
  s.swift_version = '5.9'
  s.resource_bundles = { 'parvoz_core_privacy' => ['Resources/PrivacyInfo.xcprivacy'] }
end
