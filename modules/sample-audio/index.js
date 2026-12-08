import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/*
 * Motor de áudio nativo de baixa latência (Android). Cada sample carregado tem um id numérico
 * (escolhido pelo JS); tocar é síncrono. Ganho linear 0..~4 (+12 dB).
 */
const SampleAudio = Platform.OS === 'android' ? requireOptionalNativeModule('SampleAudio') : null;

export const isAvailable = !!SampleAudio;

/** Decodifica e guarda o sample. Resolve com a duração em ms; rejeita se o arquivo não abrir. */
export function load(id, uri) {
  if (!SampleAudio) return Promise.reject(new Error('Motor de áudio indisponível'));
  return SampleAudio.load(id, uri);
}

export function unload(id) {
  SampleAudio?.unload(id);
}

/** Toca do início (o que estiver tocando sai com um fade curto). false = sample não carregado. */
export function play(id) {
  return SampleAudio ? SampleAudio.play(id) : false;
}

export function stop() {
  SampleAudio?.stop();
}

export function setGain(gain) {
  SampleAudio?.setGain(gain);
}

export function getInfo() {
  return SampleAudio ? SampleAudio.getInfo() : null;
}

/** Fim natural de um sample: listener({ id }). */
export function addEndedListener(listener) {
  return SampleAudio ? SampleAudio.addListener('onEnded', listener) : { remove() {} };
}

/** Níveis de saída (~30 por segundo, só com som): listener({ l, r, clipL, clipR }), picos lineares. */
export function addLevelsListener(listener) {
  return SampleAudio ? SampleAudio.addListener('onLevels', listener) : { remove() {} };
}
