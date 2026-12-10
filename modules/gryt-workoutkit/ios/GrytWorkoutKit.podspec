Pod::Spec.new do |s|
  s.name           = 'GrytWorkoutKit'
  s.version        = '1.0.0'
  s.summary        = 'Agenda treinos do Gryt no app Treino do Apple Watch (WorkoutKit).'
  s.description    = s.summary
  s.author         = ''
  s.homepage       = 'https://gryt.com.br'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'WorkoutKit'
  s.frameworks = 'HealthKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
