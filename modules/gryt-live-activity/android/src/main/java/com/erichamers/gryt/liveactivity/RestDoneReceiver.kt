package com.erichamers.gryt.liveactivity

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Fim do descanso com o app fechado/bloqueado: a mesma notificação vira "Descanso acabou" com um toque.
class RestDoneReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    val json = intent.getStringExtra("state") ?: return
    WorkoutNotification.show(ctx, WorkoutNotification.State.fromJson(json), alert = true)
  }
}
