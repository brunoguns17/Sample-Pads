package expo.modules.sampleaudio

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import android.util.Log

private const val TAG = "SampleAudio"

/**
 * Foco de áudio do Android, pensado para tocar ao vivo:
 * - ao tocar um pad o app pede o foco: outros apps de música/vídeo pausam e não se misturam ao som;
 * - o app NÃO abaixa o volume quando chega uma notificação (o sistema não "abaixa" o app sozinho:
 *   setWillPauseWhenDucked) e NÃO para quando perde o foco (uma ligação ou outro app não cortam o
 *   som no meio da apresentação). Se perder o foco, pede de novo no próximo toque.
 */
class AudioFocus(context: Context) {
  private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  @Volatile private var held = false

  private val listener = AudioManager.OnAudioFocusChangeListener { change ->
    when (change) {
      AudioManager.AUDIOFOCUS_GAIN -> held = true
      AudioManager.AUDIOFOCUS_LOSS -> held = false
      // Perdas temporárias (ligação tocando, notificação, assistente de voz): o som continua
    }
    Log.d(TAG, "focus change=$change")
  }

  private val request: AudioFocusRequest? = if (Build.VERSION.SDK_INT >= 26) {
    AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
          .build()
      )
      .setWillPauseWhenDucked(true)
      .setOnAudioFocusChangeListener(listener)
      .build()
  } else null

  /** Pede o foco (só se ainda não tiver). Rápido quando já tem. */
  fun acquire() {
    if (held) return
    val result = try {
      if (request != null) audioManager.requestAudioFocus(request)
      else @Suppress("DEPRECATION") audioManager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao pedir o foco de áudio", e)
      AudioManager.AUDIOFOCUS_REQUEST_FAILED
    }
    held = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    Log.d(TAG, "focus request granted=$held")
  }

  fun release() {
    if (!held) return
    held = false
    try {
      if (request != null) audioManager.abandonAudioFocusRequest(request)
      else @Suppress("DEPRECATION") audioManager.abandonAudioFocus(listener)
    } catch (_: Exception) {}
  }
}

/**
 * "Não perturbe" automático: enquanto o app está aberto (ou tocando em segundo plano), ligações,
 * notificações, alarmes e sons do sistema ficam em silêncio; só a música (o app) sai no P.A.
 * Ao sair do app (e o som acabar) volta tudo como estava.
 * - Se o "Não perturbe" já estava ligado pelo usuário, o app não mexe nele.
 * - O que o app mudou fica salvo: se o app for fechado à força, desfaz na próxima vez que abrir e sair.
 * Precisa da permissão "Acesso ao Não perturbe" (o usuário concede uma vez nas configurações).
 */
class DoNotDisturb(private val context: Context) {
  private val notifications = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val prefs = context.getSharedPreferences("sample_audio_dnd", Context.MODE_PRIVATE)

  /** Liga/desliga o modo automático (preferência do usuário; vale já na próxima abertura). */
  var auto: Boolean
    get() = prefs.getBoolean("auto", true)
    set(value) { prefs.edit().putBoolean("auto", value).apply() }

  /** O app ligou o "Não perturbe" e ainda precisa desligar. */
  private var enabledByApp: Boolean
    get() = prefs.getBoolean("enabledByApp", false)
    set(value) { prefs.edit().putBoolean("enabledByApp", value).apply() }

  fun canChange() = notifications.isNotificationPolicyAccessGranted

  fun isActive() = notifications.currentInterruptionFilter > NotificationManager.INTERRUPTION_FILTER_ALL

  fun state(): Map<String, Any> = mapOf(
    "active" to isActive(),
    "canChange" to canChange(),
    "auto" to auto,
    "byApp" to enabledByApp,
  )

  /** App aberto: silencia tudo menos a música (se o modo automático estiver ligado). */
  @Synchronized
  fun enterShow() {
    if (!auto || !canChange()) return
    if (enabledByApp) {
      // Já ligado pelo app; se o usuário desligou na mão no meio do uso, liga de novo
      if (!isActive()) apply(true)
      guard(true)
      return
    }
    if (isActive()) return // o usuário já tinha ligado: não mexe
    try {
      savePolicy(notifications.notificationPolicy)
      if (Build.VERSION.SDK_INT >= 28) {
        val old = notifications.notificationPolicy
        // Só a mídia passa: sem ligações (nem repetidas), mensagens, lembretes, eventos, alarmes ou sons do sistema
        notifications.notificationPolicy = NotificationManager.Policy(
          NotificationManager.Policy.PRIORITY_CATEGORY_MEDIA, 0, 0, old.suppressedVisualEffects
        )
      }
      enabledByApp = true
      apply(true)
      guard(true)
      Log.d(TAG, "dnd on (show)")
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao ligar o Não perturbe", e)
    }
  }

  /** Saiu do app (e o som acabou): volta como estava antes. */
  @Synchronized
  fun exitShow() {
    if (!enabledByApp) return
    guard(false)
    if (!canChange()) { enabledByApp = false; return }
    try {
      apply(false)
      restorePolicy()
      Log.d(TAG, "dnd off (show)")
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao desligar o Não perturbe", e)
    }
    enabledByApp = false
  }

  /** Abre a tela do sistema onde o usuário permite o app mexer no "Não perturbe". */
  fun openAccessSettings() {
    val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
  }

  /** Liga/desliga o serviço que desfaz o "Não perturbe" se o app for fechado nos recentes. */
  private fun guard(on: Boolean) {
    try {
      val intent = Intent(context, DndGuardService::class.java)
      if (on) context.startService(intent) else context.stopService(intent)
    } catch (e: Exception) {
      Log.w(TAG, "Serviço do Não perturbe indisponível", e)
    }
  }

  private fun apply(on: Boolean) {
    notifications.setInterruptionFilter(
      if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL
    )
  }

  private fun savePolicy(p: NotificationManager.Policy) {
    val e = prefs.edit()
      .putInt("p.categories", p.priorityCategories)
      .putInt("p.calls", p.priorityCallSenders)
      .putInt("p.messages", p.priorityMessageSenders)
      .putInt("p.visual", p.suppressedVisualEffects)
    if (Build.VERSION.SDK_INT >= 30) e.putInt("p.conversations", p.priorityConversationSenders)
    e.apply()
  }

  private fun restorePolicy() {
    if (Build.VERSION.SDK_INT < 28 || !prefs.contains("p.categories")) return
    val categories = prefs.getInt("p.categories", 0)
    val calls = prefs.getInt("p.calls", 0)
    val messages = prefs.getInt("p.messages", 0)
    val visual = prefs.getInt("p.visual", 0)
    notifications.notificationPolicy = if (Build.VERSION.SDK_INT >= 30)
      NotificationManager.Policy(categories, calls, messages, visual, prefs.getInt("p.conversations", NotificationManager.Policy.CONVERSATION_SENDERS_NONE))
    else
      NotificationManager.Policy(categories, calls, messages, visual)
  }
}
