package com.erichamers.gryt.liveactivity

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

// Notificação fixa do treino de força (o "banner" do Android). Uma só, que muda de conteúdo:
// descanso com contagem regressiva; no fim do descanso, um toque e "Descanso acabou"; fora do descanso, a série.
object WorkoutNotification {
  const val ID = 4207
  private const val CH_ONGOING = "workout"
  private const val CH_ALERT = "workout_rest_done"
  private const val REQ_ALARM = 4208

  data class State(
    val phase: String,
    val exercise: String,
    val setLabel: String,
    val load: String,
    val restEnd: Double?,
    val workoutStart: Double,
    /** Corrida pelo celular (phase "run"). */
    val run: JSONObject? = null,
  ) {
    fun toJson(): String = JSONObject()
      .put("phase", phase).put("exercise", exercise).put("setLabel", setLabel).put("load", load)
      .put("restEnd", restEnd ?: JSONObject.NULL).put("workoutStart", workoutStart)
      .put("run", run ?: JSONObject.NULL).toString()

    companion object {
      fun fromJson(json: String, workoutStart: Double? = null): State {
        val o = JSONObject(json)
        return State(
          phase = o.getString("phase"),
          exercise = o.getString("exercise"),
          setLabel = o.getString("setLabel"),
          load = o.getString("load"),
          restEnd = if (o.isNull("restEnd")) null else o.optDouble("restEnd"),
          workoutStart = workoutStart ?: o.getDouble("workoutStart"),
          run = if (o.optString("phase") == "run") o else null,
        )
      }
    }
  }

  private fun channels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(
      NotificationChannel(CH_ONGOING, "Treino em andamento", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) }
    )
    nm.createNotificationChannel(NotificationChannel(CH_ALERT, "Fim do descanso", NotificationManager.IMPORTANCE_HIGH))
  }

  private fun smallIcon(ctx: Context): Int {
    val id = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (id != 0) id else ctx.applicationInfo.icon
  }

  private fun openApp(ctx: Context): PendingIntent? {
    val intent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    intent.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    return PendingIntent.getActivity(ctx, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /**
   * Notificação do GPS do treino de corrida (serviço do expo-location, canal "<app>:gryt-run-location").
   * A corrida escreve nela, para ficar uma notificação só.
   */
  private fun locationNotification(ctx: Context): Pair<Int, String>? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return null
    // A do serviço é a que tem a marca de serviço em primeiro plano (as nossas no mesmo canal não têm).
    val n = nm.activeNotifications.firstOrNull {
      it.notification.channelId?.endsWith(":gryt-run-location") == true &&
        (it.notification.flags and android.app.Notification.FLAG_FOREGROUND_SERVICE) != 0
    } ?: return null
    return n.id to n.notification.channelId
  }

  private var runId: Int? = null

  private fun showRun(ctx: Context, s: State) {
    channels(ctx)
    val r = s.run ?: return
    val loc = locationNotification(ctx)
    val str = { k: String -> if (r.isNull(k)) "" else r.optString(k, "") }
    val label = str("runLabel").lowercase().replaceFirstChar { it.uppercase() }
    val big = str("runBig")
    val end = if (r.isNull("runEnd")) null else (r.optDouble("runEnd") * 1000).toLong()
    val metric = "${str("runMetricLabel").lowercase().replaceFirstChar { it.uppercase() }} ${str("runMetric")}"
    val line = listOf(metric, str("runLine").lowercase()).filter { it.isNotBlank() }.joinToString(" · ")
    val next = str("runNext")
    val b = NotificationCompat.Builder(ctx, loc?.second ?: CH_ONGOING)
      .setSmallIcon(smallIcon(ctx))
      .setColor(0xFF3DFF5C.toInt())
      .setSubText("corrida")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(openApp(ctx))
      .setContentTitle(if (big.isNotEmpty()) "$label · $big" else label)
      .setStyle(
        NotificationCompat.InboxStyle()
          .addLine(line)
          .also { if (next.isNotEmpty()) it.addLine("Próxima: $next") }
      )
      .setContentText(line)
    if (end != null) {
      b.setUsesChronometer(true).setChronometerCountDown(true).setWhen(end).setShowWhen(true)
    } else {
      b.setUsesChronometer(false).setShowWhen(false)
    }
    val id = loc?.first ?: ID
    // Achou a do serviço: a provisória (antes de o serviço subir) sai.
    if (id != ID) NotificationManagerCompat.from(ctx).cancel(ID)
    runId?.let { if (it != id && it != ID) NotificationManagerCompat.from(ctx).cancel(it) }
    runId = id
    try {
      NotificationManagerCompat.from(ctx).notify(id, b.build())
    } catch (_: SecurityException) {
      // Sem permissão de notificação.
    }
  }

  /** Mostra o estado. alert=true só no fim do descanso (um toque, canal de alta prioridade). */
  fun show(ctx: Context, s: State, alert: Boolean = false) {
    if (s.phase == "run") return showRun(ctx, s)
    channels(ctx)
    val now = System.currentTimeMillis()
    val restEndMs = s.restEnd?.let { (it * 1000).toLong() }
    val resting = s.phase == "rest" && restEndMs != null && restEndMs > now
    val b = NotificationCompat.Builder(ctx, if (alert) CH_ALERT else CH_ONGOING)
      .setSmallIcon(smallIcon(ctx))
      .setColor(0xFF3DFF5C.toInt())
      .setSubText("musculação")
      .setOngoing(true)
      .setOnlyAlertOnce(!alert)
      .setSilent(!alert)
      .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(openApp(ctx))
      .setUsesChronometer(true)
      .setShowWhen(true)
    if (resting) {
      b.setContentTitle("Descanso")
        .setContentText("Próximo: ${s.exercise} · ${s.setLabel.lowercase()} · ${s.load}")
        .setWhen(restEndMs!!)
        .setChronometerCountDown(true)
    } else {
      val done = s.phase != "set"
      b.setContentTitle(if (done) "Descanso acabou" else s.exercise)
        .setContentText(
          if (done) "${s.exercise} · ${s.setLabel.lowercase()} · ${s.load}"
          else "${s.setLabel.lowercase().replaceFirstChar { it.uppercase() }} · ${s.load}"
        )
        .setWhen((s.workoutStart * 1000).toLong())
        .setChronometerCountDown(false)
    }
    if (alert) b.setDefaults(NotificationCompat.DEFAULT_ALL).setPriority(NotificationCompat.PRIORITY_HIGH)
    try {
      NotificationManagerCompat.from(ctx).notify(ID, b.build())
    } catch (_: SecurityException) {
      // Sem permissão de notificação.
    }
    schedule(ctx, if (resting) s else null)
  }

  fun end(ctx: Context) {
    schedule(ctx, null)
    NotificationManagerCompat.from(ctx).cancel(ID)
    runId?.let { if (it != ID) NotificationManagerCompat.from(ctx).cancel(it) }
    runId = null
  }

  /** Alarme no fim do descanso: o RestDoneReceiver troca a notificação e dá o toque. */
  private fun schedule(ctx: Context, s: State?) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val intent = Intent(ctx, RestDoneReceiver::class.java)
    if (s != null) intent.putExtra("state", s.copy(phase = "done").toJson())
    val pi = PendingIntent.getBroadcast(
      ctx, REQ_ALARM, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    am.cancel(pi)
    if (s?.restEnd == null) return
    val at = (s.restEnd * 1000).toLong()
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
  }
}
