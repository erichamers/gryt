Pod::Spec.new do |s|
  s.name           = 'GrytLiveActivity'
  s.version        = '1.0.0'
  s.summary        = 'Banner do treino de força na tela bloqueada (Live Activity).'
  s.description    = s.summary
  s.author         = ''
  s.homepage       = 'https://gryt.com.br'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
