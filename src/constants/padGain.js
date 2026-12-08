import { PAD_COUNT } from './metrics';

/*
 * Volume por pad, em dB (0 = volume original do arquivo). Somado ao MASTER no motor de áudio.
 */
export const PAD_GAIN_MIN_DB = -24;
export const PAD_GAIN_MAX_DB = 12;

/*
 * Normalização por loudness (LUFS integrado, ITU-R BS.1770 / EBU R128, como o "LUFS-I" do Reaper):
 * todos os pads ficam com o mesmo volume percebido. O arquivo não muda: só o volume do pad.
 */
export const LUFS_TARGETS = [
  { value: -23, label: 'TV (EBU R128)' },
  { value: -18, label: 'ReplayGain' },
  { value: -16, label: 'Apple Music / podcasts' },
  { value: -14, label: 'Spotify / YouTube' },
  { value: -11, label: 'Alto' },
  { value: -9, label: 'Muito alto' },
];
export const DEFAULT_LUFS_TARGET = -14;
// Com o limite ligado, o pico do sample não passa daqui (evita clipar)
export const PEAK_CEILING_DB = -1;

export function clampPadGain(db) {
  const value = Number(db);
  if (!Number.isFinite(value)) return 0;
  return Math.min(PAD_GAIN_MAX_DB, Math.max(PAD_GAIN_MIN_DB, Math.round(value * 10) / 10));
}

export function padGainToLinear(db) {
  return Math.pow(10, clampPadGain(db) / 20);
}

export function normalizeLufsTarget(value) {
  const n = Number(value);
  return LUFS_TARGETS.some((t) => t.value === n) ? n : DEFAULT_LUFS_TARGET;
}

const peakToDb = (peak) => (peak > 0 ? 20 * Math.log10(peak) : -Infinity);

/**
 * Volume do pad para o sample chegar ao alvo em LUFS.
 * analysis = { lufs, peak } (peak linear, 1 = 0 dBFS); limitPeak = não deixar o pico passar de -1 dB.
 * Retorna { gainDb, limited (o limite de pico segurou o ganho), clamped (bateu no limite do pad) }.
 * Arquivo em silêncio: não mexe (gainDb 0).
 */
export function loudnessGainDb(analysis, targetLufs, limitPeak) {
  const lufs = analysis?.lufs;
  if (lufs === null || lufs === undefined || !Number.isFinite(lufs)) return { gainDb: 0, limited: false, clamped: false };
  let gain = targetLufs - lufs;
  let limited = false;
  const peakDb = peakToDb(analysis.peak);
  if (limitPeak && Number.isFinite(peakDb) && peakDb + gain > PEAK_CEILING_DB) {
    gain = PEAK_CEILING_DB - peakDb;
    limited = true;
  }
  const gainDb = clampPadGain(gain);
  return { gainDb, limited, clamped: gainDb !== Math.round(gain * 10) / 10 };
}

/** Volumes dos pads salvos no projeto (projetos antigos não têm: todos em 0 dB). */
export function padGainsFromProject(data) {
  const list = data?.padGains;
  return Array.from({ length: PAD_COUNT }, (_, i) => clampPadGain(Array.isArray(list) ? list[i] ?? 0 : 0));
}

/** Texto do volume: "+3.0 dB", "0.0 dB", "-6.5 dB". */
export function formatPadGain(db) {
  const v = clampPadGain(db);
  return `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
}

/** "-14 LUFS" / "-21.3 LUFS" / "silêncio". */
export function formatLufs(lufs) {
  if (lufs === null || lufs === undefined || !Number.isFinite(lufs)) return 'silêncio';
  return `${Number.isInteger(lufs) ? lufs : lufs.toFixed(1)} LUFS`;
}
