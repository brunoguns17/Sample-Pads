import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Slider from '@react-native-community/slider';
import { Sheet, Button, ResultCard, uiStyles } from './ui';
import { colors, space, type, TOUCH_MIN } from '../constants/theme';
import { useStore } from '../services/store';
import { normalizePad } from '../services/normalize';
import {
  PAD_GAIN_MIN_DB, PAD_GAIN_MAX_DB, PEAK_CEILING_DB, clampPadGain, formatPadGain, formatLufs,
} from '../constants/padGain';

/**
 * Volume de um pad (modo edição). Muda na hora, inclusive com o pad tocando, para ajustar de ouvido.
 * "Normalizar" mede o loudness (LUFS) do arquivo inteiro e leva ao alvo escolhido nos Ajustes
 * (com o limite de pico, se marcado).
 * Fica salvo no projeto ao tocar em SALVAR.
 */
export default function PadVolumeModal({ padIndex, onClose }) {
  const visible = padIndex !== null;
  const gainDb = useStore((state) => (padIndex !== null ? state.padGains[padIndex] ?? 0 : 0));
  const uri = useStore((state) => (padIndex !== null ? state.pads[padIndex] : null));
  const setPadGain = useStore((state) => state.setPadGain);
  const normTarget = useStore((state) => state.normTarget);
  const normEnabled = useStore((state) => state.normEnabled);
  const [analyzing, setAnalyzing] = useState(false);
  // Resultado da normalização: { before, after, info, note, undone } | { error }
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    setOutcome(null);
    setAnalyzing(false);
  }, [padIndex]);

  const setGain = (db) => {
    if (padIndex !== null) setPadGain(padIndex, clampPadGain(db));
  };

  const normalize = async () => {
    if (!uri || analyzing) return;
    setAnalyzing(true);
    setOutcome(null);
    const before = gainDb;
    try {
      const r = await normalizePad(padIndex, uri);
      if (r) {
        const peakDb = r.peak > 0 ? `${(20 * Math.log10(r.peak)).toFixed(1)} dB` : '—';
        let note = null;
        if (r.limited) note = `Ficou abaixo do alvo para o pico não passar de ${PEAK_CEILING_DB} dB`;
        else if (r.clamped) note = `Limite do volume do pad (${PAD_GAIN_MIN_DB} a +${PAD_GAIN_MAX_DB} dB)`;
        setOutcome({ before, after: r.gainDb, info: `Arquivo: ${formatLufs(r.lufs)}, pico ${peakDb}`, note, undone: false });
      }
    } catch (e) {
      setOutcome({ error: 'Não foi possível analisar o arquivo' });
    } finally {
      setAnalyzing(false);
    }
  };

  // Desfazer: volta o volume que o pad tinha antes de normalizar
  const undo = () => {
    if (!outcome || outcome.error || outcome.undone) return;
    setGain(outcome.before);
    setOutcome({ ...outcome, undone: true });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Volume do Pad ${visible ? padIndex + 1 : ''}`} width="88%" maxWidth={420}>
      <Text style={styles.value} accessibilityLiveRegion="polite">{formatPadGain(gainDb)}</Text>

      <Slider
        style={styles.slider}
        minimumValue={PAD_GAIN_MIN_DB}
        maximumValue={PAD_GAIN_MAX_DB}
        step={0.5}
        value={gainDb}
        onValueChange={setGain}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor="#3F3F46"
        thumbTintColor={colors.text}
        accessibilityLabel="Volume do pad"
      />
      <View style={styles.scaleRow}>
        <Text style={styles.scaleText}>{PAD_GAIN_MIN_DB} dB</Text>
        <Text style={styles.scaleText}>+{PAD_GAIN_MAX_DB} dB</Text>
      </View>

      <View style={styles.row}>
        <Button label="−1 dB" variant="secondary" onPress={() => setGain(gainDb - 1)} style={styles.stepButton} />
        <Button label="0 dB" variant="secondary" onPress={() => setGain(0)} style={styles.stepButton} />
        <Button label="+1 dB" variant="secondary" onPress={() => setGain(gainDb + 1)} style={styles.stepButton} />
      </View>

      {normEnabled && (
        <Button
          label={analyzing ? 'Analisando…' : `Normalizar (${normTarget} LUFS)`}
          icon="bar-chart-2"
          variant="primary"
          onPress={normalize}
          loading={analyzing}
          disabled={!uri}
          style={styles.normalizeButton}
        />
      )}
      {normEnabled && outcome?.error && (
        <ResultCard tone="danger" title={outcome.error} />
      )}
      {normEnabled && outcome && !outcome.error && (
        <ResultCard
          tone={outcome.undone ? 'neutral' : 'success'}
          title={outcome.undone ? `Desfeito: voltou para ${formatPadGain(outcome.before)}` : `Normalizado para ${normTarget} LUFS`}
        >
          {!outcome.undone && (
            <Text style={[uiStyles.resultText, uiStyles.mono]}>{formatPadGain(outcome.before)} → {formatPadGain(outcome.after)}</Text>
          )}
          <Text style={uiStyles.caption}>{outcome.info}</Text>
          {!outcome.undone && outcome.note && <Text style={uiStyles.caption}>{outcome.note}</Text>}
          {!outcome.undone && (
            <Button label="Desfazer" variant="danger" compact onPress={undo} style={uiStyles.undoButton} />
          )}
        </ResultCard>
      )}

      <Text style={styles.hint}>Toque em SALVAR para guardar no projeto.</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  value: { ...type.mono, color: colors.text, fontSize: 36, fontWeight: '700', textAlign: 'center', marginVertical: space.md },
  slider: { width: '100%', height: TOUCH_MIN },
  scaleRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.xs },
  scaleText: { ...type.caption, fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, marginHorizontal: -space.xs },
  stepButton: { flex: 1, marginHorizontal: space.xs, paddingHorizontal: space.sm },
  normalizeButton: { marginTop: space.md },
  hint: { ...type.caption, color: colors.textMuted, textAlign: 'center', marginTop: space.lg },
});
