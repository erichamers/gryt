// Banner do treino de força na tela bloqueada e na Dynamic Island (Live Activity).
// O app inicia/atualiza pelo módulo modules/gryt-live-activity; o fim do descanso chega por push do servidor.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'GrytWorkoutActivity',
  displayName: 'Gryt',
  bundleIdentifier: '.workoutactivity',
  deploymentTarget: '16.2',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
  colors: { $accent: '#3DFF5C' },
};
