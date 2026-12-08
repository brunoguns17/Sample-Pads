import { PAD_COUNT } from './metrics';

// Nota do pad 1 no mapeamento padrão. A maioria dos controladores de pads
// (e o padrão General MIDI de bateria) começa no 36.
export const DEFAULT_MIDI_BASE_NOTE = 36;

/*
 * Chaves do mapa MIDI ({ [chave]: índice do pad }):
 *   "36"   -> nota 36 (formato antigo, mantido para os projetos já salvos)
 *   "cc20" -> Control Change 20 (pedaleiras como a Chocolate, modo CC)
 *   "pc3"  -> Program Change 3 (pedaleiras no modo PC)
 * O canal MIDI é ignorado.
 */

/**
 * Converte uma mensagem MIDI na chave de disparo, ou null se ela não deve disparar nada.
 * - Nota: só o "apertar" (noteOn).
 * - CC: só valor > 0 (pisar). O valor 0 é o "soltar" do footswitch momentâneo.
 * - Program Change: cada mensagem é uma pisada.
 */
export function getTriggerKey(message) {
  switch (message?.type) {
    case 'noteOn': return String(message.data1);
    case 'controlChange': return message.data2 > 0 ? `cc${message.data1}` : null;
    case 'programChange': return `pc${message.data1}`;
    default: return null;
  }
}

/** Texto curto para mostrar a chave ao usuário: "nota 36", "CC 20", "PC 3". */
export function formatTriggerKey(key) {
  if (key === null || key === undefined) return null;
  const k = String(key);
  if (k.startsWith('cc')) return `CC ${k.slice(2)}`;
  if (k.startsWith('pc')) return `PC ${k.slice(2)}`;
  return `nota ${k}`;
}

const hasCustomMap = (midiMap) => !!midiMap && Object.keys(midiMap).length > 0;

/**
 * Texto do mapeamento de um pad no menu do pad: "Pedal 2" (footswitch da pedaleira), "CC 20" /
 * "nota 40" (mapeado direto pelo pad) ou "não mapeado". O mapeamento padrão (notas 36–44, para
 * teclado MIDI) continua valendo, mas não aparece aqui.
 * footswitchKeys: chaves dos footswitches em uso (índice = pedal - 1).
 */
export function describePadMapping(midiMap, footswitchKeys, padIndex) {
  if (!hasCustomMap(midiMap)) return 'não mapeado';
  const key = Object.keys(midiMap).find((k) => midiMap[k] === padIndex);
  if (key === undefined) return 'não mapeado';
  const pedal = (footswitchKeys || []).findIndex((k) => k !== null && k !== undefined && String(k) === key);
  return pedal >= 0 ? `Pedal ${pedal + 1}` : formatTriggerKey(key);
}

const defaultMap = () => {
  const map = {};
  for (let i = 0; i < PAD_COUNT; i++) map[DEFAULT_MIDI_BASE_NOTE + i] = i;
  return map;
};

/** Mapa efetivo: o do projeto, ou o padrão se o projeto ainda não tem um. */
const effectiveMap = (midiMap) => (hasCustomMap(midiMap) ? midiMap : defaultMap());

/** Índice do pad que a chave dispara, ou null. */
export function getPadForKey(midiMap, key) {
  const idx = effectiveMap(midiMap)[key];
  return idx === undefined ? null : idx;
}

/** Chave MIDI ligada ao pad, ou null. */
export function getKeyForPad(midiMap, padIndex) {
  const entry = Object.entries(effectiveMap(midiMap)).find(([, idx]) => idx === padIndex);
  return entry ? entry[0] : null;
}

/** Desliga a chave de qualquer pad. */
export function unassignKey(midiMap, key) {
  const updated = { ...effectiveMap(midiMap) };
  delete updated[key];
  return updated;
}

/** Liga a chave ao pad (MIDI learn): cada pad fica com uma chave e cada chave com um pad. */
export function assignKeyToPad(midiMap, key, padIndex) {
  // Parte do mapa efetivo para que os outros pads não percam o mapeamento padrão
  const updated = { ...effectiveMap(midiMap) };
  Object.keys(updated).forEach((k) => {
    if (updated[k] === padIndex) delete updated[k];
  });
  updated[key] = padIndex;
  return updated;
}
