package expo.modules.sampleaudio

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Decodifica um arquivo de áudio (qualquer formato que o Android lê: WAV, MP3, AAC, OGG, FLAC...)
 * para PCM estéreo float, já na taxa de amostragem do motor (reamostragem cúbica).
 * Entrega o áudio em blocos para [run]; o bloco é reaproveitado (copie o que precisar).
 */
class PcmDecoder(private val context: Context, private val uri: String, private val targetRate: Int) {
  @Volatile var cancelled = false
  var durationUs = -1L
    private set

  /**
   * Decodifica do começo. [sink] recebe (bloco intercalado L/R, quadros) e devolve false para parar.
   * Retorna true se chegou ao fim do arquivo (false se parou antes ou foi cancelado).
   */
  fun run(sink: (FloatArray, Int) -> Boolean): Boolean {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      setDataSource(extractor)
      var trackIndex = -1
      var format: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val f = extractor.getTrackFormat(i)
        if (f.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) {
          trackIndex = i
          format = f
          break
        }
      }
      if (trackIndex < 0 || format == null) throw IOException("O arquivo não tem áudio")
      extractor.selectTrack(trackIndex)
      if (format.containsKey(MediaFormat.KEY_DURATION)) durationUs = format.getLong(MediaFormat.KEY_DURATION)

      val mime = format.getString(MediaFormat.KEY_MIME)!!
      codec = MediaCodec.createDecoderByType(mime)
      codec.configure(format, null, null, 0)
      codec.start()

      var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var encoding = pcmEncodingOf(format)
      var resampler = StereoResampler(format.getInteger(MediaFormat.KEY_SAMPLE_RATE), targetRate)
      var stereo = FloatArray(8192)

      val info = MediaCodec.BufferInfo()
      var inputDone = false
      while (!cancelled) {
        if (!inputDone) {
          val inIndex = codec.dequeueInputBuffer(5_000)
          if (inIndex >= 0) {
            val input = codec.getInputBuffer(inIndex)!!
            val size = extractor.readSampleData(input, 0)
            if (size < 0) {
              codec.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              codec.queueInputBuffer(inIndex, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val outIndex = codec.dequeueOutputBuffer(info, 5_000)
        if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val outFormat = codec.outputFormat
          channels = outFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          encoding = pcmEncodingOf(outFormat)
          resampler = StereoResampler(outFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE), targetRate)
        } else if (outIndex >= 0) {
          val endOfStream = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
          var keepGoing = true
          if (info.size > 0) {
            val output = codec.getOutputBuffer(outIndex)!!
            output.position(info.offset)
            output.limit(info.offset + info.size)
            val frames = info.size / (bytesPerSample(encoding) * channels)
            if (stereo.size < frames * 2) stereo = FloatArray(frames * 2)
            toStereo(output.slice().order(ByteOrder.nativeOrder()), encoding, channels, frames, stereo)
            keepGoing = resampler.process(stereo, frames, sink)
          }
          codec.releaseOutputBuffer(outIndex, false)
          if (!keepGoing) return false
          if (endOfStream) return resampler.flush(sink)
        }
      }
      return false
    } finally {
      try { codec?.stop() } catch (_: Exception) {}
      try { codec?.release() } catch (_: Exception) {}
      extractor.release()
    }
  }

  private fun setDataSource(extractor: MediaExtractor) {
    val parsed = Uri.parse(uri)
    when {
      parsed.scheme == null -> extractor.setDataSource(uri)
      parsed.scheme == "file" -> extractor.setDataSource(parsed.path ?: throw IOException("Caminho inválido: $uri"))
      else -> extractor.setDataSource(context, parsed, null)
    }
  }

  private fun pcmEncodingOf(format: MediaFormat): Int =
    if (format.containsKey(MediaFormat.KEY_PCM_ENCODING)) format.getInteger(MediaFormat.KEY_PCM_ENCODING)
    else AudioFormat.ENCODING_PCM_16BIT

  private fun bytesPerSample(encoding: Int) = when (encoding) {
    AudioFormat.ENCODING_PCM_8BIT -> 1
    AudioFormat.ENCODING_PCM_24BIT_PACKED -> 3
    AudioFormat.ENCODING_PCM_FLOAT, AudioFormat.ENCODING_PCM_32BIT -> 4
    else -> 2
  }

  /** PCM do decodificador (qualquer formato/canais) -> estéreo float intercalado. */
  private fun toStereo(buf: ByteBuffer, encoding: Int, channels: Int, frames: Int, out: FloatArray) {
    val bps = bytesPerSample(encoding)
    fun sampleAt(index: Int): Float {
      val p = index * bps
      return when (encoding) {
        AudioFormat.ENCODING_PCM_16BIT -> buf.getShort(p) / 32768f
        AudioFormat.ENCODING_PCM_FLOAT -> buf.getFloat(p)
        AudioFormat.ENCODING_PCM_8BIT -> ((buf.get(p).toInt() and 0xFF) - 128) / 128f
        AudioFormat.ENCODING_PCM_24BIT_PACKED -> {
          val v = (buf.get(p).toInt() and 0xFF) or ((buf.get(p + 1).toInt() and 0xFF) shl 8) or (buf.get(p + 2).toInt() shl 16)
          v / 8388608f
        }
        AudioFormat.ENCODING_PCM_32BIT -> buf.getInt(p) / 2147483648f
        else -> buf.getShort(p) / 32768f
      }
    }
    for (f in 0 until frames) {
      val base = f * channels
      val left = sampleAt(base)
      val right = if (channels > 1) sampleAt(base + 1) else left
      out[f * 2] = left
      out[f * 2 + 1] = right
    }
  }
}

/**
 * Reamostragem estéreo em fluxo (interpolação cúbica de Hermite / Catmull-Rom): boa qualidade
 * para 44,1 kHz <-> 48 kHz com custo baixo. Mesma taxa = passa direto.
 */
class StereoResampler(private val srcRate: Int, private val dstRate: Int) {
  private val step = srcRate.toDouble() / dstRate
  private val bypass = srcRate == dstRate
  // Entrada pendente (quadros intercalados), começando com 1 quadro de histórico em zero
  private var buf = FloatArray(8192)
  private var bufFrames = 1
  private var pos = 1.0
  private var out = FloatArray(8192)

  fun process(input: FloatArray, frames: Int, sink: (FloatArray, Int) -> Boolean): Boolean {
    if (bypass) return sink(input, frames)
    if (buf.size < (bufFrames + frames) * 2) buf = buf.copyOf((bufFrames + frames) * 2 * 2)
    System.arraycopy(input, 0, buf, bufFrames * 2, frames * 2)
    bufFrames += frames

    var produced = 0
    val maxOut = ((bufFrames - pos) / step).toInt() + 2
    if (out.size < maxOut * 2) out = FloatArray(maxOut * 2)
    while (pos.toInt() + 2 < bufFrames) {
      val i = pos.toInt()
      val t = (pos - i).toFloat()
      for (c in 0..1) {
        val xm1 = buf[(i - 1) * 2 + c]
        val x0 = buf[i * 2 + c]
        val x1 = buf[(i + 1) * 2 + c]
        val x2 = buf[(i + 2) * 2 + c]
        out[produced * 2 + c] = 0.5f * (2f * x0 + (-xm1 + x1) * t +
          (2f * xm1 - 5f * x0 + 4f * x1 - x2) * t * t + (-xm1 + 3f * x0 - 3f * x1 + x2) * t * t * t)
      }
      produced++
      pos += step
    }
    // Descarta a entrada já usada, mantendo 1 quadro de histórico
    val drop = pos.toInt() - 1
    if (drop > 0) {
      System.arraycopy(buf, drop * 2, buf, 0, (bufFrames - drop) * 2)
      bufFrames -= drop
      pos -= drop
    }
    return produced == 0 || sink(out, produced)
  }

  /** Fim do arquivo: completa com silêncio para sair o finalzinho. */
  fun flush(sink: (FloatArray, Int) -> Boolean): Boolean {
    if (bypass) return true
    return process(FloatArray(4), 2, sink)
  }
}
