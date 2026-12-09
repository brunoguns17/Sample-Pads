package expo.modules.sampleaudio

import android.os.Process
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class SampleAudioModule : Module() {
  @Volatile private var engine: AudioEngine? = null
  @Volatile private var focus: AudioFocus? = null
  @Volatile private var foreground = true
  private val dnd by lazy { DoNotDisturb(context()) }
  // Carregamento (decodificação) fora da thread principal e da thread do JS; 2 por vez,
  // com prioridade abaixo da thread de áudio (abrir projeto tocando não causa falha no som)
  private val loader = Executors.newFixedThreadPool(2) { task ->
    Thread({
      Process.setThreadPriority(DECODER_THREAD_PRIORITY)
      task.run()
    }, "SampleAudioLoader")
  }

  private val listener = object : AudioEngine.Listener {
    override fun onEnded(id: Int) {
      sendEvent("onEnded", mapOf("id" to id))
    }

    override fun onLevels(left: Float, right: Float, clipLeft: Boolean, clipRight: Boolean) {
      sendEvent("onLevels", mapOf("l" to left.toDouble(), "r" to right.toDouble(), "clipL" to clipLeft, "clipR" to clipRight))
    }

    // Fora do app e o som acabou: o "Não perturbe" automático volta como estava
    override fun onBackgroundIdle() {
      if (!foreground) try { dnd.exitShow() } catch (_: Exception) {}
    }
  }

  private fun context() = appContext.reactContext?.applicationContext ?: throw IllegalStateException("Contexto do app indisponível")

  private fun focus(): AudioFocus = focus ?: synchronized(this) { focus ?: AudioFocus(context()).also { focus = it } }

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
      try { dnd.exitShow() } catch (_: Exception) {}
      engine?.release()
      engine = null
      focus?.release()
      focus = null
      loader.shutdownNow()
    }

    // App na frente: silencia ligações/notificações. Saindo: o motor avisa quando o som acabar
    // (onBackgroundIdle) e só então o "Não perturbe" volta como estava
    OnActivityEntersForeground {
      foreground = true
      engine?.setForeground(true)
      try { dnd.enterShow() } catch (_: Exception) {}
    }
    OnActivityEntersBackground {
      foreground = false
      val e = engine
      if (e != null) e.setForeground(false) else try { dnd.exitShow() } catch (_: Exception) {}
    }
    OnActivityDestroys {
      foreground = false
      try { dnd.exitShow() } catch (_: Exception) {}
    }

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

    // Síncrono de propósito: o comando de tocar sai na hora, sem fila de promessas.
    // fadeMs = fade de saída do que estava tocando (crossfade)
    // Depois do play (o som sai primeiro), pede o foco de áudio: outros apps de música pausam
    Function("play") { id: Int, fadeMs: Double ->
      val ok = engine().play(id, fadeMs)
      if (ok) try { focus().acquire() } catch (_: Exception) {}
      ok
    }

    Function("stop") { fadeMs: Double ->
      engine?.stop(fadeMs)
      Unit
    }

    Function("setSampleGain") { id: Int, gain: Double ->
      engine?.setSampleGain(id, gain.toFloat())
      Unit
    }

    AsyncFunction("getWaveform") { uri: String, points: Int, promise: Promise ->
      loader.execute {
        try {
          promise.resolve(engine().waveform(uri, points))
        } catch (e: Throwable) {
          promise.reject("ERR_SAMPLE_WAVEFORM", e.message ?: "Falha ao ler a forma de onda", e)
        }
      }
    }

    AsyncFunction("analyzeLoudness") { uri: String, promise: Promise ->
      loader.execute {
        try {
          promise.resolve(engine().analyzeLoudness(uri))
        } catch (e: Throwable) {
          promise.reject("ERR_SAMPLE_ANALYZE", e.message ?: "Falha ao analisar o sample", e)
        }
      }
    }

    Function("setGain") { gain: Double ->
      engine().setGain(gain.toFloat())
      Unit
    }

    Function("getInfo") { engine().info() }

    // "Não perturbe" do sistema
    Function("getDndState") { dnd.state() }
    // Modo automático ligado/desligado (salvo no aparelho); aplica na hora se o app está na frente
    Function("setDndAuto") { enabled: Boolean ->
      dnd.auto = enabled
      if (enabled) { if (foreground) dnd.enterShow() } else dnd.exitShow()
      dnd.state()
    }
    // Reaplica (ex.: depois que o usuário deu a permissão nas configurações)
    Function("applyDnd") {
      if (foreground) dnd.enterShow()
      dnd.state()
    }
    Function("openDndSettings") {
      dnd.openAccessSettings()
      Unit
    }
  }
}
