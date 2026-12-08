import AsyncStorage from '@react-native-async-storage/async-storage';
import { getWaveform } from '../../modules/sample-audio';
import { STORAGE_KEYS } from '../constants/metrics';

/*
 * Forma de onda de cada sample, para desenhar no pad. Calcular lê o arquivo inteiro, então o
 * resultado fica guardado (memória + aparelho) por arquivo: o app abre com os desenhos prontos.
 * Os samples copiados pelo app nunca mudam de conteúdo (nome novo a cada troca), então o
 * arquivo (uri) basta como chave.
 */
export const WAVEFORM_POINTS = 48;
// Limite de desenhos guardados no aparelho (os mais antigos saem primeiro)
const MAX_SAVED = 200;

const cache = new Map(); // uri -> number[]
const pending = new Map(); // uri -> Promise<number[] | null>
let loaded = null; // Promise do carregamento do que estava salvo
let saveTimer = null;

function loadSaved() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORAGE_KEYS.WAVEFORMS)
      .then((data) => {
        const saved = data ? JSON.parse(data) : {};
        Object.entries(saved).forEach(([uri, peaks]) => {
          if (!cache.has(uri) && Array.isArray(peaks)) cache.set(uri, peaks);
        });
      })
      .catch(() => {});
  }
  return loaded;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const entries = Array.from(cache.entries()).slice(-MAX_SAVED);
    AsyncStorage.setItem(STORAGE_KEYS.WAVEFORMS, JSON.stringify(Object.fromEntries(entries))).catch(() => {});
  }, 1000);
}

/** Desenho já conhecido (sem esperar), ou undefined. */
export function cachedWaveform(uri) {
  return cache.get(uri);
}

/** Forma de onda do arquivo (do cache ou calculada). null = não deu para ler. */
export async function loadWaveform(uri, compute = getWaveform) {
  if (!uri) return null;
  await loadSaved();
  if (cache.has(uri)) return cache.get(uri);
  if (pending.has(uri)) return pending.get(uri);
  const job = compute(uri, WAVEFORM_POINTS)
    .then((peaks) => {
      const values = Array.from(peaks, (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000);
      cache.set(uri, values);
      scheduleSave();
      return values;
    })
    .catch(() => null)
    .finally(() => pending.delete(uri));
  pending.set(uri, job);
  return job;
}

/**
 * Alturas das barras (0..1) para desenhar: junta os picos em `count` barras (o maior de cada grupo)
 * e usa o pico do próprio arquivo como topo, para o formato aparecer mesmo em samples baixos.
 * Silêncio vira altura 0 (linha fina).
 */
export function barHeights(peaks, count = peaks?.length ?? 0) {
  if (!Array.isArray(peaks) || peaks.length === 0 || count <= 0) return [];
  const n = Math.min(count, peaks.length);
  const grouped = Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * peaks.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / n));
    return Math.max(...peaks.slice(from, to));
  });
  const max = Math.max(...grouped);
  if (!(max > 0)) return grouped.map(() => 0);
  return grouped.map((p) => p / max);
}
