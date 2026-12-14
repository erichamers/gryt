import ExpoModulesCore
import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif

// Estado vindo do JS (ver modules/gryt-live-activity/index.ts).
struct StateJSON: Decodable {
  let phase: String
  let exercise: String
  let setLabel: String
  let load: String
  let short: String
  let restStart: Double?
  let restEnd: Double?
}

public class GrytLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GrytLiveActivity")
    Events("onPushToken")

    Function("isSupported") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      #endif
      return false
    }

    // Começa (ou continua) o banner do treino. Só um por vez.
    AsyncFunction("start") { (workoutStart: Double, json: String) async throws in
      #if canImport(ActivityKit)
      guard #available(iOS 16.2, *) else { return }
      let content = try Self.content(json)
      if let current = Activity<GrytWorkoutAttributes>.activities.first(where: { $0.attributes.workoutStart == workoutStart }) {
        await current.update(content)
        self.watchToken(current)
        return
      }
      for old in Activity<GrytWorkoutAttributes>.activities { await old.end(nil, dismissalPolicy: .immediate) }
      let attrs = GrytWorkoutAttributes(workoutStart: workoutStart)
      let activity: Activity<GrytWorkoutAttributes>
      do {
        activity = try Activity.request(attributes: attrs, content: content, pushType: .token)
      } catch {
        // Sem push (ex.: simulador sem APNs): banner sem o toque do servidor.
        activity = try Activity.request(attributes: attrs, content: content, pushType: nil)
      }
      self.watchToken(activity)
      #endif
    }

    AsyncFunction("update") { (json: String) async throws in
      #if canImport(ActivityKit)
      guard #available(iOS 16.2, *) else { return }
      let content = try Self.content(json)
      for a in Activity<GrytWorkoutAttributes>.activities { await a.update(content) }
      #endif
    }

    AsyncFunction("end") { () async in
      #if canImport(ActivityKit)
      guard #available(iOS 16.2, *) else { return }
      for a in Activity<GrytWorkoutAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
      #endif
    }
  }

  #if canImport(ActivityKit)
  @available(iOS 16.2, *)
  private static func content(_ json: String) throws -> ActivityContent<GrytWorkoutAttributes.ContentState> {
    let s = try JSONDecoder().decode(StateJSON.self, from: Data(json.utf8))
    let state = GrytWorkoutAttributes.ContentState(
      phase: s.phase, exercise: s.exercise, setLabel: s.setLabel, load: s.load, short: s.short,
      restStart: s.restStart, restEnd: s.restEnd
    )
    // No fim do descanso o sistema redesenha o banner como "DESCANSO ACABOU", mesmo sem push.
    let stale = s.phase == "rest" ? s.restEnd.map { Date(timeIntervalSince1970: $0) } : nil
    return ActivityContent(state: state, staleDate: stale)
  }

  private var watching = Set<String>()

  @available(iOS 16.2, *)
  private func watchToken(_ activity: Activity<GrytWorkoutAttributes>) {
    if let t = activity.pushToken { sendToken(t) }
    guard !watching.contains(activity.id) else { return }
    watching.insert(activity.id)
    Task { [weak self] in
      for await t in activity.pushTokenUpdates { self?.sendToken(t) }
    }
  }

  private func sendToken(_ t: Data) {
    sendEvent("onPushToken", ["token": t.map { String(format: "%02x", $0) }.joined()])
  }
  #endif
}
