package expo.modules.sampleaudio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.util.Log
import java.util.Arrays
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

private const val TAG = "SampleAudio"

// Até isto fica todo na memória (decodificado ao carregar); arquivos maiores tocam o começo da
// memória enquanto o resto é decodificado em segundo plano
private const val HEAD_SECONDS = 10
// Fade ao parar/trocar de pad: evita o estalo de cortar a onda no meio
private const val FADE_MS = 5
// Frequência dos níveis enviados ao medidor
private const val LEVEL_INTERVAL_MS = 30

/** Sample carregado: o começo (ou o arquivo inteiro) já decodificado, estéreo 16 bits intercalado. */
class Sample(val uri: String, val head: ShortArray, val headFrames: Int, val complete: Boolean)

/** Fila circular de um produtor (decodificador) e um consumidor (thread de áudio), sem travas. */
class FloatRing(private val capacityFrames: Int) {
  private val data = FloatArray(capacityFrames * 2)
  @Volatile private var written = 0L
  @Volatile private var read = 0L

  fun available(): Int = (written - read).toInt()

  fun write(src: FloatArray, srcFrame: Int, frames: Int): Int {
    val n = min(frames, capacityFrames - available())
    var w = written
    for (f in 0 until n) {
      val i = ((w % capacityFrames).toInt()) * 2
      data[i] = src[(srcFrame + f) * 2]
      data[i + 1] = src[(srcFrame + f) * 2 + 1]
      w++
    }
    written = w
    return n
  }

  fun read(dst: FloatArray, dstFrame: Int, frames: Int): Int {
    val n = min(frames, available())
    var r = read
    for (f in 0 until n) {
      val i = ((r % capacityFrames).toInt()) * 2
      dst[(dstFrame + f) * 2] = data[i]
      dst[(dstFrame + f) * 2 + 1] = data[i + 1]
      r++
    }
    read = r
    return n
  }
}

/** Decodifica o resto de um sample longo (depois do começo que já está na memória) durante o play. */
class StreamDecoder(context: Context, private val sample: Sample, rate: Int) : Thread("SampleAudioStream") {
  val ring = FloatRing(rate * 2)
  @Volatile var finished = false
    private set
  private val decoder = PcmDecoder(context, sample.uri, rate)

  override fun run() {
    try {
      var skip = sample.headFrames
      decoder.run { chunk, frames ->
        var offset = 0
        var remaining = frames
        if (skip > 0) {
          val s = min(skip, remaining)
          skip -= s
          offset += s
          remaining -= s
        }
        while (remaining > 0 && !decoder.cancelled) {
          val w = ring.write(chunk, offset, remaining)
          offset += w
          remaining -= w
          if (remaining > 0) Thread.sleep(5)
        }
        !decoder.cancelled
      }
    } catch (e: InterruptedException) {
      // cancelado
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao decodificar ${sample.uri}", e)
    } finally {
      finished = true
    }
  }

  fun cancel() {
    decoder.cancelled = true
  }
}

/** Um sample tocando. Só a thread de áudio mexe nele. */
class Voice(val id: Int, private val sample: Sample, private val stream: StreamDecoder?) {
  private var pos = 0
  var ended = false
    private set
  var fadeLeft = -1

  /** Preenche [frames] quadros (silêncio onde não houver áudio). */
  fun read(dst: FloatArray, frames: Int) {
    var done = 0
    if (pos < sample.headFrames) {
      val n = min(frames, sample.headFrames - pos)
      val head = sample.head
      val start = pos * 2
      for (k in 0 until n * 2) dst[k] = head[start + k] * (1f / 32768f)
      pos += n
      done = n
    }
    if (done < frames) {
      if (stream == null) {
        ended = true
      } else {
        done += stream.ring.read(dst, done, frames - done)
        // Sem dados: acabou o arquivo, ou o decodificador atrasou (toca silêncio e segue)
        if (done < frames && stream.finished && stream.ring.available() == 0) ended = true
      }
    }
    if (done < frames) Arrays.fill(dst, done * 2, frames * 2, 0f)
  }

  fun release() {
    stream?.cancel()
  }
}

/**
 * Motor de áudio de baixa latência: um AudioTrack sempre ligado (enquanto o app está na frente),
 * no modo de baixa latência do Android, alimentado por uma thread de prioridade de áudio.
 * Tocar = trocar a fonte da próxima leitura (alguns milissegundos), sem criar player nem buscar no arquivo.
 * Monofônico: um pad por vez; o anterior sai com um fade curto.
 * Ganho do MASTER aplicado aqui (pode passar de 0 dB, até +12 dB); acima de 0 dBFS o som é limitado
 * (clip) e o medidor é avisado.
 */
class AudioEngine(private val context: Context, private val listener: Listener) {
  interface Listener {
    fun onEnded(id: Int)
    fun onLevels(left: Float, right: Float, clipLeft: Boolean, clipRight: Boolean)
  }

  private sealed class Command {
    class Play(val voice: Voice) : Command()
    object Stop : Command()
  }

  val sampleRate: Int
  val framesPerBurst: Int
  private val samples = ConcurrentHashMap<Int, Sample>()
  private val commands = ConcurrentLinkedQueue<Command>()
  private val lock = Object()
  @Volatile private var targetGain = 1f
  @Volatile private var running = true
  @Volatile private var foreground = true
  @Volatile private var track: AudioTrack? = null
  @Volatile private var latencyMs = 40L
  private val eventThread = HandlerThread("SampleAudioEvents").apply { start() }
  private val events = Handler(eventThread.looper)
  private val audioThread: Thread

  init {
    val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    sampleRate = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull()
      ?.takeIf { it in 8000..192000 } ?: 48000
    framesPerBurst = audioManager.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER)?.toIntOrNull()
      ?.takeIf { it in 32..4096 } ?: 256
    audioThread = Thread(::audioLoop, "SampleAudioEngine").apply { start() }
  }

  // ---------- API (chamada pelo módulo) ----------

  /** Decodifica e guarda o sample (bloqueia: chamar fora da thread principal). Retorna a duração em ms. */
  fun load(id: Int, uri: String): Double {
    val maxFrames = HEAD_SECONDS * sampleRate
    var head = ShortArray(min(maxFrames, sampleRate) * 2)
    var frames = 0
    val decoder = PcmDecoder(context, uri, sampleRate)
    val complete = decoder.run { chunk, n ->
      val take = min(n, maxFrames - frames)
      if (head.size < (frames + take) * 2) head = head.copyOf(min(maxFrames * 2, max(head.size * 2, (frames + take) * 2)))
      val base = frames * 2
      for (k in 0 until take * 2) {
        val v = chunk[k]
        head[base + k] = (if (v > 1f) 1f else if (v < -1f) -1f else v).times(32767f).toInt().toShort()
      }
      frames += take
      frames < maxFrames
    }
    if (frames == 0 && complete) throw IllegalStateException("Arquivo sem áudio")
    samples[id] = Sample(uri, head.copyOf(frames * 2), frames, complete)
    return if (decoder.durationUs > 0) decoder.durationUs / 1000.0 else frames * 1000.0 / sampleRate
  }

  fun unload(id: Int) {
    samples.remove(id)
  }

  fun play(id: Int): Boolean {
    val sample = samples[id] ?: return false
    val stream = if (sample.complete) null else StreamDecoder(context, sample, sampleRate).also { it.start() }
    commands.add(Command.Play(Voice(id, sample, stream)))
    wake()
    Log.d(TAG, "play $id")
    return true
  }

  fun stop() {
    commands.add(Command.Stop)
    wake()
    Log.d(TAG, "stop")
  }

  fun setGain(gain: Float) {
    targetGain = gain.coerceIn(0f, 4f)
  }

  fun setForeground(value: Boolean) {
    foreground = value
    wake()
  }

  fun info(): Map<String, Any> {
    val t = track
    return mapOf(
      "sampleRate" to sampleRate,
      "framesPerBurst" to framesPerBurst,
      "bufferFrames" to (t?.bufferSizeInFrames ?: 0),
      "underruns" to (t?.underrunCount ?: 0),
      "latencyMs" to latencyMs,
      "lowLatency" to (Build.VERSION.SDK_INT >= 26 && t?.performanceMode == AudioTrack.PERFORMANCE_MODE_LOW_LATENCY),
    )
  }

  fun release() {
    running = false
    wake()
    try { audioThread.join(500) } catch (_: InterruptedException) {}
    track?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
    track = null
    samples.clear()
    eventThread.quitSafely()
  }

  private fun wake() {
    synchronized(lock) { lock.notifyAll() }
  }

  // ---------- Thread de áudio ----------

  private fun ensureTrack(): AudioTrack? {
    track?.let {
      if (it.playState != AudioTrack.PLAYSTATE_PLAYING) it.play()
      return it
    }
    return try {
      val minBytes = AudioTrack.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_FLOAT)
      val builder = AudioTrack.Builder()
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        )
        .setAudioFormat(
          AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setSampleRate(sampleRate)
            .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
            .build()
        )
        .setTransferMode(AudioTrack.MODE_STREAM)
        // Capacidade para crescer até 8 blocos (8 bytes por quadro estéreo float)
        .setBufferSizeInBytes(max(minBytes, framesPerBurst * 8 * 8))
      if (Build.VERSION.SDK_INT >= 26) builder.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
      val t = builder.build()
      // Começa com o menor buffer (2 blocos) e só cresce se faltar áudio (aparelhos mais fracos)
      t.setBufferSizeInFrames(framesPerBurst * 2)
      t.play()
      track = t
      updateLatency(t)
      Log.i(TAG, "AudioTrack: ${sampleRate} Hz, bloco $framesPerBurst, buffer ${t.bufferSizeInFrames}, " +
        "baixa latência=${Build.VERSION.SDK_INT >= 26 && t.performanceMode == AudioTrack.PERFORMANCE_MODE_LOW_LATENCY}")
      t
    } catch (e: Exception) {
      Log.e(TAG, "Falha ao abrir a saída de áudio", e)
      null
    }
  }

  private fun updateLatency(t: AudioTrack) {
    // Buffer do app + estimativa do caminho do sistema até o alto-falante
    latencyMs = t.bufferSizeInFrames * 1000L / sampleRate + 20
  }

  private fun releaseTrack() {
    track?.let { try { it.release() } catch (_: Exception) {} }
    track = null
  }

  private fun audioLoop() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    val frames = framesPerBurst
    val out = FloatArray(frames * 2)
    val tmp = FloatArray(frames * 2)
    val fadeFrames = max(1, sampleRate * FADE_MS / 1000)
    val levelInterval = sampleRate * LEVEL_INTERVAL_MS / 1000
    var current: Voice? = null
    var fading: Voice? = null
    var gain = targetGain
    var peakL = 0f
    var peakR = 0f
    var clipL = false
    var clipR = false
    var levelFrames = 0
    var silentSent = true
    var lastUnderruns = 0

    while (running) {
      // Sem som e com o app em segundo plano: pausa a saída (bateria) até tocar algo ou voltar para a frente
      if (current == null && fading == null && !foreground && commands.isEmpty()) {
        track?.let { try { it.pause() } catch (_: Exception) {} }
        synchronized(lock) {
          while (running && !foreground && commands.isEmpty()) lock.wait(1000)
        }
        continue
      }
      val t = ensureTrack()
      if (t == null) {
        Thread.sleep(200)
        continue
      }

      while (true) {
        when (val command = commands.poll() ?: break) {
          is Command.Play -> {
            fading?.release()
            fading = current?.also { it.fadeLeft = fadeFrames }
            current = command.voice
          }
          is Command.Stop -> {
            fading?.release()
            fading = current?.also { it.fadeLeft = fadeFrames }
            current = null
          }
        }
      }

      Arrays.fill(out, 0f)
      val g0 = gain
      val g1 = targetGain
      gain = g1

      current?.let { voice ->
        voice.read(tmp, frames)
        // Rampa de ganho dentro do bloco: mexer no fader não faz "zíper"
        val inc = (g1 - g0) / frames
        var g = g0
        for (f in 0 until frames) {
          out[f * 2] += tmp[f * 2] * g
          out[f * 2 + 1] += tmp[f * 2 + 1] * g
          g += inc
        }
        if (voice.ended) {
          current = null
          voice.release()
          val id = voice.id
          events.post { listener.onEnded(id) }
        }
      }

      fading?.let { voice ->
        voice.read(tmp, frames)
        for (f in 0 until frames) {
          if (voice.fadeLeft <= 0) break
          val m = voice.fadeLeft.toFloat() / fadeFrames * g1
          out[f * 2] += tmp[f * 2] * m
          out[f * 2 + 1] += tmp[f * 2 + 1] * m
          voice.fadeLeft--
        }
        if (voice.fadeLeft <= 0 || voice.ended) {
          fading = null
          voice.release()
        }
      }

      // Picos para o medidor e limite em 0 dBFS (acima disso é clip)
      for (i in 0 until frames) {
        val l = out[i * 2]
        val r = out[i * 2 + 1]
        val al = abs(l)
        val ar = abs(r)
        if (al > peakL) peakL = al
        if (ar > peakR) peakR = ar
        if (al > 1f) { clipL = true; out[i * 2] = if (l > 0) 1f else -1f }
        if (ar > 1f) { clipR = true; out[i * 2 + 1] = if (r > 0) 1f else -1f }
      }
      levelFrames += frames
      if (levelFrames >= levelInterval) {
        levelFrames = 0
        val active = current != null || fading != null
        if (active || !silentSent) {
          val pl = peakL
          val pr = peakR
          val cl = clipL
          val cr = clipR
          // Atrasado pela latência da saída: o medidor mexe quando o som sai do alto-falante
          events.postDelayed({ listener.onLevels(pl, pr, cl, cr) }, latencyMs)
          // Depois de parar, manda até chegar um bloco em silêncio (o medidor precisa ver o zero)
          silentSent = !active && pl == 0f && pr == 0f
        }
        peakL = 0f
        peakR = 0f
        clipL = false
        clipR = false
      }

      val written = t.write(out, 0, frames * 2, AudioTrack.WRITE_BLOCKING)
      if (written < 0) {
        // Saída perdida (ex.: troca de dispositivo de áudio): recria no próximo ciclo
        Log.w(TAG, "AudioTrack.write falhou ($written); recriando a saída")
        releaseTrack()
        lastUnderruns = 0
        continue
      }
      // Faltou áudio (aparelho não deu conta): aumenta o buffer um bloco de cada vez
      val underruns = t.underrunCount
      if (underruns > lastUnderruns) {
        lastUnderruns = underruns
        val size = t.bufferSizeInFrames
        if (size + frames <= t.bufferCapacityInFrames) {
          t.setBufferSizeInFrames(size + frames)
          updateLatency(t)
          Log.i(TAG, "Buffer aumentado para ${t.bufferSizeInFrames} quadros")
        }
      }
    }
  }
}
