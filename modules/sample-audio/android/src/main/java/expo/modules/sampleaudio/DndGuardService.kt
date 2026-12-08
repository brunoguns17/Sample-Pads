package expo.modules.sampleaudio

import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.util.Log

/**
 * Fica rodando enquanto o "Não perturbe" automático está ligado. Se o usuário fechar o app
 * arrastando nos recentes (o Android encerra o app de uma vez), o sistema avisa aqui
 * (onTaskRemoved) e o "Não perturbe" volta como estava antes.
 */
class DndGuardService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_NOT_STICKY

  override fun onTaskRemoved(rootIntent: Intent?) {
    Log.d("SampleAudio", "app fechado nos recentes")
    try { DoNotDisturb(applicationContext).exitShow() } catch (_: Exception) {}
    stopSelf()
  }
}
