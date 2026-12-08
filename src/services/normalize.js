import { analyzeLoudness } from '../../modules/sample-audio';
import { useStore } from './store';
import { loudnessGainDb } from '../constants/padGain';

/*
 * Normalizar = medir o loudness (LUFS integrado) e o pico do arquivo inteiro e ajustar o volume do
 * pad para todos soarem iguais no alvo escolhido (normTarget). Com normLimitPeak, o pico não passa
 * de -1 dB (o pad fica um pouco abaixo do alvo, mas não clipa). O arquivo não muda: só o volume do
 * pad (salvo no projeto com SALVAR).
 */

/**
 * Normaliza um pad com as opções atuais. Se o pad trocou de sample enquanto media, não mexe
 * (retorna null). Retorna { lufs, peak, gainDb, limited, clamped }.
 */
export async function normalizePad(index, uri, analyze = analyzeLoudness) {
  const analysis = await analyze(uri);
  const state = useStore.getState();
  if (state.pads[index] !== uri) return null;
  const result = loudnessGainDb(analysis, state.normTarget, state.normLimitPeak);
  state.setPadGain(index, result.gainDb);
  return { ...analysis, ...result };
}

/**
 * Normaliza todos os pads com sample, um de cada vez (cada análise decodifica o arquivo inteiro).
 * onProgress(feitos, total) é chamado antes de cada pad.
 * Retorna { done, failed, limited, total, pads, previousGains }:
 * limited = pads que ficaram abaixo do alvo pelo limite; pads = [{ index, before, after, limited }]
 * de cada pad normalizado; previousGains = volumes de antes (para desfazer).
 */
export async function normalizeAllPads(onProgress, analyze = analyzeLoudness) {
  const targets = useStore.getState().pads
    .map((uri, index) => ({ uri, index }))
    .filter((pad) => pad.uri);
  let done = 0;
  let failed = 0;
  let limited = 0;
  const pads = [];
  const previousGains = useStore.getState().padGains.slice();
  for (const { uri, index } of targets) {
    onProgress?.(done + failed, targets.length);
    try {
      const before = useStore.getState().padGains[index] ?? 0;
      const result = await normalizePad(index, uri, analyze);
      if (result !== null) {
        done++;
        const isLimited = result.limited || result.clamped;
        if (isLimited) limited++;
        pads.push({ index, before, after: result.gainDb, limited: isLimited });
      }
    } catch (e) {
      failed++;
    }
  }
  onProgress?.(done + failed, targets.length);
  return { done, failed, limited, total: targets.length, pads, previousGains };
}
