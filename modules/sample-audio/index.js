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

/**
 * Toca do início; o que estiver tocando sai com fade de fadeMs (crossfade; mínimo 5 ms).
 * false = sample não carregado.
 */
export function play(id, fadeMs = 0) {
  return SampleAudio ? SampleAudio.play(id, fadeMs) : false;
}

/** Para tudo com fade de fadeMs (0 = corte rápido, 5 ms para não estalar). */
export function stop(fadeMs = 0) {
  SampleAudio?.stop(fadeMs);
}

/** Volume de um sample carregado (ganho linear; muda na hora, mesmo tocando). */
export function setSampleGain(id, gain) {
  SampleAudio?.setSampleGain(id, gain);
}

/** Forma de onda do arquivo inteiro: lista de `points` picos (0..1) para desenhar. */
export function getWaveform(uri, points) {
  if (!SampleAudio) return Promise.reject(new Error('Motor de áudio indisponível'));
  return SampleAudio.getWaveform(uri, points);
}

/**
 * Mede o arquivo inteiro: { peak (linear; 1 = 0 dBFS), lufs (loudness integrado, BS.1770;
 * null = silêncio) }.
 */
export function analyzeLoudness(uri) {
  if (!SampleAudio) return Promise.reject(new Error('Motor de áudio indisponível'));
  return SampleAudio.analyzeLoudness(uri);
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

/*
 * "Não perturbe" automático: enquanto o app está aberto (ou tocando), ligações, notificações,
 * alarmes e sons do sistema ficam em silêncio; ao sair (e o som acabar) volta como estava.
 * Estado: { active, canChange (tem a permissão), auto (modo automático ligado), byApp (ligado pelo app) }.
 */
const NO_DND = { active: false, canChange: false, auto: false, byApp: false };

export function getDndState() {
  return SampleAudio ? SampleAudio.getDndState() : NO_DND;
}

/** Liga/desliga o modo automático (fica salvo no aparelho). Retorna o estado novo. */
export function setDndAuto(enabled) {
  return SampleAudio ? SampleAudio.setDndAuto(enabled) : NO_DND;
}

/** Aplica de novo (ex.: o usuário acabou de dar a permissão). Retorna o estado novo. */
export function applyDnd() {
  return SampleAudio ? SampleAudio.applyDnd() : NO_DND;
}

/** Abre a tela do sistema para permitir o app mexer no "Não perturbe". */
export function openDndSettings() {
  SampleAudio?.openDndSettings();
}
