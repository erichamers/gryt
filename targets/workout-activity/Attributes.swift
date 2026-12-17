import ActivityKit
import Foundation

// Precisa ser idêntico ao de modules/gryt-live-activity/ios/GrytWorkoutAttributes.swift.
struct GrytWorkoutAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    /// "rest" (descansando), "done" (descanso acabou), "set" (fazendo a série) ou "run" (corrida).
    var phase: String
    var exercise: String
    /// "SÉRIE 3 DE 4"
    var setLabel: String
    /// "10 × 60 kg"
    var load: String
    /// "10×60" (ilha)
    var short: String
    /// Início e fim do descanso, em segundos desde 1970.
    var restStart: Double?
    var restEnd: Double?
    /// Corrida pelo celular (phase "run"). Ausentes no treino de força.
    var runLabel: String?
    /// "240 m"; vazio quando a etapa é por tempo (contagem por runEnd).
    var runBig: String?
    var runEnd: Double?
    /// Começo da etapa por tempo (barra pelo sistema).
    var runStart: Double?
    var runMetricLabel: String?
    var runMetric: String?
    var runInTarget: Bool?
    var runLine: String?
    var runNext: String?
    var runProgress: Double?
    var runPaused: Bool?
  }

  /// Início do treino, em segundos desde 1970.
  var workoutStart: Double
}
