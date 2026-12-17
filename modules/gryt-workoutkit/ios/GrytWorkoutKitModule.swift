import ExpoModulesCore
import Foundation
import HealthKit
#if canImport(WorkoutKit)
import WorkoutKit
#endif

// Treino já resolvido no JS (alvos absolutos). Ver src/modules/endurance/domain/appleWorkout.ts.
struct GoalJSON: Decodable { let type: String; let value: Double? }
struct AlertJSON: Decodable { let type: String; let low: Double; let high: Double }
struct StepJSON: Decodable { let name: String?; let goal: GoalJSON; let alert: AlertJSON? }
struct IntervalJSON: Decodable { let purpose: String; let step: StepJSON }
struct BlockJSON: Decodable { let iterations: Int; let steps: [IntervalJSON] }
struct WorkoutJSON: Decodable {
  let id: String
  let name: String
  let year: Int
  let month: Int
  let day: Int
  let warmup: StepJSON?
  let cooldown: StepJSON?
  let blocks: [BlockJSON]
}

enum GrytWorkoutKitError: Error { case unsupported, badId, badJSON }

public class GrytWorkoutKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GrytWorkoutKit")

    Function("isSupported") { () -> Bool in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) { return WorkoutScheduler.isSupported }
      #endif
      return false
    }

    AsyncFunction("authorizationState") { () async -> String in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) { return Self.stateName(await WorkoutScheduler.shared.authorizationState) }
      #endif
      return "unsupported"
    }

    AsyncFunction("requestAuthorization") { () async -> String in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) { return Self.stateName(await WorkoutScheduler.shared.requestAuthorization()) }
      #endif
      return "unsupported"
    }

    // Agenda (ou substitui) um treino. Recebe o JSON do treino, com id (UUID do agendamento) e dia.
    AsyncFunction("schedule") { (json: String) async throws in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) {
        guard let data = json.data(using: .utf8),
              let w = try? JSONDecoder().decode(WorkoutJSON.self, from: data) else { throw GrytWorkoutKitError.badJSON }
        guard let uuid = UUID(uuidString: w.id) else { throw GrytWorkoutKitError.badId }
        await Self.remove(uuid)
        let workout = CustomWorkout(
          activity: .running,
          location: .outdoor,
          displayName: w.name,
          warmup: w.warmup.map(Self.step),
          blocks: w.blocks.map { b in
            IntervalBlock(
              steps: b.steps.map { IntervalStep($0.purpose == "recovery" ? .recovery : .work, step: Self.step($0.step)) },
              iterations: max(1, b.iterations)
            )
          },
          cooldown: w.cooldown.map(Self.step)
        )
        let plan = WorkoutPlan(.custom(workout), id: uuid)
        var date = DateComponents()
        date.year = w.year
        date.month = w.month
        date.day = w.day
        date.hour = 6
        await WorkoutScheduler.shared.schedule(plan, at: date)
        return
      }
      #endif
      throw GrytWorkoutKitError.unsupported
    }

    AsyncFunction("remove") { (id: String) async in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *), let uuid = UUID(uuidString: id) { await Self.remove(uuid) }
      #endif
    }

    AsyncFunction("removeAll") { () async in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) { await WorkoutScheduler.shared.removeAllWorkouts() }
      #endif
    }

    AsyncFunction("scheduledIds") { () async -> [String] in
      #if canImport(WorkoutKit)
      if #available(iOS 17.0, *) {
        return await WorkoutScheduler.shared.scheduledWorkouts.map { $0.plan.id.uuidString.lowercased() }
      }
      #endif
      return []
    }
  }

  #if canImport(WorkoutKit)
  @available(iOS 17.0, *)
  static func stateName(_ s: WorkoutScheduler.AuthorizationState) -> String {
    // "authorized", "notDetermined", "denied"... (nome do caso do enum)
    return String(describing: s)
  }

  @available(iOS 17.0, *)
  static func remove(_ uuid: UUID) async {
    for s in await WorkoutScheduler.shared.scheduledWorkouts where s.plan.id == uuid {
      await WorkoutScheduler.shared.remove(s.plan, at: s.date)
    }
  }

  @available(iOS 17.0, *)
  static func step(_ s: StepJSON) -> WorkoutStep {
    let goal: WorkoutGoal
    switch s.goal.type {
    case "time": goal = .time(s.goal.value ?? 0, .seconds)
    case "distance": goal = .distance(s.goal.value ?? 0, .meters)
    default: goal = .open
    }
    var step = WorkoutStep(goal: goal, alert: nil)
    // Faixa de largura zero é erro fatal no WorkoutKit: sem alerta nesse caso (o app já alarga antes).
    if let a = s.alert, a.low > 0, a.high > a.low {
      if a.type == "hr" {
        step.alert = HeartRateRangeAlert.heartRate(a.low...a.high)
      } else if a.type == "speed" {
        step.alert = SpeedRangeAlert.speed(a.low...a.high, unit: .metersPerSecond, metric: .current)
      }
    }
    if #available(iOS 18.0, *), let name = s.name, !name.isEmpty {
      step.displayName = name
    }
    return step
  }
  #endif
}
