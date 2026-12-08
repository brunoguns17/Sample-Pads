package expo.modules.sampleaudio

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class SampleAudioModule : Module() {
  @Volatile private var engine: AudioEngine? = null
  // Carregamento (decodificação) fora da thread principal e da thread do JS; 2 por vez
  private val loader = Executors.newFixedThreadPool(2)

  private val listener = object : AudioEngine.Listener {
    override fun onEnded(id: Int) {
      sendEvent("onEnded", mapOf("id" to id))
    }

    override fun onLevels(left: Float, right: Float, clipLeft: Boolean, clipRight: Boolean) {
      sendEvent("onLevels", mapOf("l" to left.toDouble(), "r" to right.toDouble(), "clipL" to clipLeft, "clipR" to clipRight))
    }
  }

  private fun engine(): AudioEngine {
    engine?.let { return it }
    synchronized(this) {
      engine?.let { return it }
      val context = appContext.reactContext ?: throw IllegalStateException("Contexto do app indisponível")
      return AudioEngine(context.applicationContext, listener).also { engine = it }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("SampleAudio")

    Events("onEnded", "onLevels")

    OnCreate {
      // Abre a saída de áudio já na inicialização: o primeiro toque não espera nada
      try { engine() } catch (_: Exception) {}
    }

    OnDestroy {
      engine?.release()
      engine = null
      loader.shutdownNow()
    }

    OnActivityEntersForeground { engine?.setForeground(true) }
    OnActivityEntersBackground { engine?.setForeground(false) }

    AsyncFunction("load") { id: Int, uri: String, promise: Promise ->
      loader.execute {
        try {
          promise.resolve(engine().load(id, uri))
        } catch (e: Throwable) {
          promise.reject("ERR_SAMPLE_LOAD", e.message ?: "Falha ao carregar o sample", e)
        }
      }
    }

    Function("unload") { id: Int ->
      engine?.unload(id)
      Unit
    }

    // Síncrono de propósito: o comando de tocar sai na hora, sem fila de promessas
    Function("play") { id: Int -> engine().play(id) }

    Function("stop") {
      engine?.stop()
      Unit
    }

    Function("setGain") { gain: Double ->
      engine().setGain(gain.toFloat())
      Unit
    }

    Function("getInfo") { engine().info() }
  }
}
