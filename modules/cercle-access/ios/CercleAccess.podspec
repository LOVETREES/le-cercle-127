Pod::Spec.new do |s|
  s.name = 'CercleAccess'
  s.version = '1.0.0'
  s.summary = 'Accès au Cercle 127 avec StoreKit 2'
  s.author = 'Le Cercle 127'
  s.license = { :type => 'Proprietary' }
  s.homepage = 'https://lecercle127.com/'
  s.source = { :git => 'https://github.com/LOVETREES/le-cercle-127.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.source_files = '*.swift'
end
