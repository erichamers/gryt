package com.erichamers.gryt.liveactivity

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android: notificação fixa do treino (ver WorkoutNotification). Mesma API do iOS (Live Activity).
class GrytLiveActivityModule : Module() {
  private var workoutStart: Double = 0.0

  override fun definition() = ModuleDefinition {
    Name("GrytLiveActivity")
    Events("onPushToken")

    Function("isSupported") { true }

    AsyncFunction("start") { start: Double, json: String ->
      workoutStart = start
      appContext.reactContext?.let { WorkoutNotification.show(it, WorkoutNotification.State.fromJson(json, start)) }
      null
    }

    AsyncFunction("update") { json: String ->
      appContext.reactContext?.let { WorkoutNotification.show(it, WorkoutNotification.State.fromJson(json, workoutStart)) }
      null
    }

    AsyncFunction("end") {
      appContext.reactContext?.let { WorkoutNotification.end(it) }
      null
    }
  }
}
