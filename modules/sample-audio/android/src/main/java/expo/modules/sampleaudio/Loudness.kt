package expo.modules.sampleaudio

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.tan

/**
 * Loudness integrado (LUFS) segundo a ITU-R BS.1770-4 / EBU R128 (o mesmo "LUFS-I" do Reaper):
 * filtro K (shelf de alta + passa-altas), blocos de 400 ms com passo de 100 ms, gate absoluto
 * em -70 LUFS e gate relativo de -10 LU. Mede o áudio como ele toca no app (estéreo).
 * Também guarda o pico de amostra. Uso: add() com os blocos decodificados e depois result().
 */
class LoudnessMeter(private val rate: Int) {
  private class Biquad(val b0: Double, val b1: Double, val b2: Double, val a1: Double, val a2: Double) {
    private var z1 = 0.0
    private var z2 = 0.0
    fun process(x: Double): Double {
      val y = b0 * x + z1
      z1 = b1 * x - a1 * y + z2
      z2 = b2 * x - a2 * y
      return y
    }
  }

  // Coeficientes do filtro K para qualquer taxa de amostragem (mesmas fórmulas do libebur128)
  private fun shelf(): Biquad {
    val f0 = 1681.974450955533
    val g = 3.999843853973347
    val q = 0.7071752369554196
    val k = tan(PI * f0 / rate)
    val vh = 10.0.pow(g / 20.0)
    val vb = vh.pow(0.4996667741545416)
    val a0 = 1.0 + k / q + k * k
    return Biquad(
      (vh + vb * k / q + k * k) / a0,
      2.0 * (k * k - vh) / a0,
      (vh - vb * k / q + k * k) / a0,
      2.0 * (k * k - 1.0) / a0,
      (1.0 - k / q + k * k) / a0,
    )
  }

  private fun highPass(): Biquad {
    val f0 = 38.13547087602444
    val q = 0.5003270373238773
    val k = tan(PI * f0 / rate)
    val a0 = 1.0 + k / q + k * k
    return Biquad(1.0, -2.0, 1.0, 2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0)
  }

  private val filters = Array(2) { arrayOf(shelf(), highPass()) }
  // Soma dos quadrados (L+R, já filtrados) de cada trecho de 100 ms
  private val segmentFrames = max(1, rate / 10)
  private val segments = ArrayList<Double>()
  private var segmentSum = 0.0
  private var segmentCount = 0
  private var totalSum = 0.0
  private var totalFrames = 0L
  var peak = 0f
    private set

  /** Blocos estéreo intercalados (frames quadros). */
  fun add(data: FloatArray, frames: Int) {
    for (f in 0 until frames) {
      var sum = 0.0
      for (c in 0..1) {
        val v = data[f * 2 + c]
        val a = abs(v)
        if (a > peak) peak = a
        var y = v.toDouble()
        y = filters[c][0].process(y)
        y = filters[c][1].process(y)
        sum += y * y
      }
      segmentSum += sum
      totalSum += sum
      totalFrames++
      if (++segmentCount == segmentFrames) {
        segments.add(segmentSum)
        segmentSum = 0.0
        segmentCount = 0
      }
    }
  }

  private fun lufs(meanSquare: Double) = -0.691 + 10.0 * log10(meanSquare)

  /** LUFS integrado; null = silêncio. Arquivo com menos de 400 ms: mede o arquivo inteiro como um bloco. */
  fun integrated(): Double? {
    if (totalFrames == 0L) return null
    val blockFrames = 4.0 * segmentFrames
    val blocks = ArrayList<Double>()
    for (i in 0..segments.size - 4) {
      blocks.add((segments[i] + segments[i + 1] + segments[i + 2] + segments[i + 3]) / blockFrames)
    }
    if (blocks.isEmpty()) {
      val ms = totalSum / totalFrames
      return if (ms > 0 && lufs(ms) > -70.0) lufs(ms) else null
    }
    val absGated = blocks.filter { it > 0 && lufs(it) > -70.0 }
    if (absGated.isEmpty()) return null
    val relative = lufs(absGated.average()) - 10.0
    val gated = absGated.filter { lufs(it) > relative }
    return if (gated.isEmpty()) null else lufs(gated.average())
  }
}
