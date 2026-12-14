import ActivityKit
import Foundation

// Precisa ser idêntico ao de modules/gryt-live-activity/ios/GrytWorkoutAttributes.swift.
struct GrytWorkoutAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    /// "rest" (descansando), "done" (descanso acabou) ou "set" (fazendo a série).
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
  }

  /// Início do treino, em segundos desde 1970.
  var workoutStart: Double
}
