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
      val ctx = appContext.reactContext ?: return@AsyncFunction
      WorkoutNotification.show(ctx, WorkoutNotification.State.fromJson(json, start))
    }

    AsyncFunction("update") { json: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction
      WorkoutNotification.show(ctx, WorkoutNotification.State.fromJson(json, workoutStart))
    }

    AsyncFunction("end") {
      val ctx = appContext.reactContext ?: return@AsyncFunction
      WorkoutNotification.end(ctx)
    }
  }
}
