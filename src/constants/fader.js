import { LEGACY_FADER_MAX_TRAVEL, LEGACY_DB_LEVELS } from './metrics';

/*
 * Curva do fader MASTER no estilo do fader de track do Reaper: vai de -inf a +12 dB, com 0 dB a
 * ~3/4 do curso e mais resolução perto do 0 (onde se trabalha ao vivo).
 * Pontos [posição (0 = embaixo, 1 = em cima), dB].
 * Acima de 0 dB o motor aplica ganho de verdade; se o som passar de 0 dBFS, o medidor mostra o clip.
 */
export const MAX_DB = 12;
export const FADER_CURVE = [
  [0, -90], [0.07, -54], [0.13, -42], [0.22, -30], [0.29, -24], [0.37, -18], [0.47, -12], [0.6, -6],
  [0.74, 0], [0.87, 6], [1, MAX_DB],
];
export const SILENCE_DB = -89; // abaixo disso o fader é "-inf" (mudo)
export const FADER_LABELS = [12, 6, 0, -6, -12, -18, -24, -30, -42, -54, -Infinity];

/** Posição (0..1, de baixo para cima) -> dB. Roda também na thread de UI (worklet). */
export function positionToDb(position) {
  'worklet';
  const p = Math.min(1, Math.max(0, position));
  for (let i = 1; i < FADER_CURVE.length; i++) {
    const [p1, db1] = FADER_CURVE[i];
    if (p <= p1) {
      const [p0, db0] = FADER_CURVE[i - 1];
      const db = db0 + ((db1 - db0) * (p - p0)) / (p1 - p0);
      return db <= SILENCE_DB ? -Infinity : db;
    }
  }
  return MAX_DB;
}

/** dB -> posição (0..1, de baixo para cima). */
export function dbToPosition(db) {
  'worklet';
  if (!(db > SILENCE_DB)) return 0;
  if (db >= MAX_DB) return 1;
  for (let i = 1; i < FADER_CURVE.length; i++) {
    const [p1, db1] = FADER_CURVE[i];
    if (db <= db1) {
      const [p0, db0] = FADER_CURVE[i - 1];
      return p0 + ((p1 - p0) * (db - db0)) / (db1 - db0);
    }
  }
  return 1;
}

/** dB -> ganho linear do motor (0 a ~3,98 = +12 dB). */
export function dbToGain(db) {
  if (!(db > SILENCE_DB)) return 0;
  return Math.pow(10, Math.min(db, MAX_DB) / 20);
}

/** Texto do valor no estilo do Reaper: "+3.50dB", "0.00dB", "-6.02dB", "-inf". */
export function formatDb(db) {
  'worklet';
  if (!(db > SILENCE_DB)) return '-inf';
  if (Math.abs(db) < 0.005) return '0.00dB';
  return `${db > 0 ? '+' : ''}${db.toFixed(2)}dB`;
}

/** Converte a posição em pixels salva pelos projetos antigos para dB, sem mudar o volume. */
export function legacyFaderYToDb(y) {
  const ratio = Math.min(1, Math.max(0, (Number(y) || 0) / LEGACY_FADER_MAX_TRAVEL));
  const scaled = ratio * (LEGACY_DB_LEVELS.length - 1);
  const segment = Math.floor(scaled);
  if (segment >= LEGACY_DB_LEVELS.length - 1) return -Infinity;
  const db = LEGACY_DB_LEVELS[segment] + (LEGACY_DB_LEVELS[segment + 1] - LEGACY_DB_LEVELS[segment]) * (scaled - segment);
  return db <= -90 ? -Infinity : db;
}

/**
 * Volume do MASTER salvo no projeto, em dB. JSON não guarda -Infinity (vira null = mudo).
 * Projetos antigos guardavam a posição do fader em pixels (faderYPosition): converte sem mudar o volume.
 */
export function masterDbFromProject(data) {
  if (!data) return 0;
  if ('masterDb' in data) return typeof data.masterDb === 'number' ? data.masterDb : -Infinity;
  return legacyFaderYToDb(data.faderYPosition ?? 0);
}
