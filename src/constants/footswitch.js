// O MIDI não informa quantos pedais uma pedaleira tem: reconhecemos modelos conhecidos pelo nome
// do dispositivo e o usuário ajusta a quantidade manualmente para os demais.
export const KNOWN_PEDALBOARDS = [
  // M-Vave / Cuvave Chocolate (e Chocolate Plus): 4 footswitches. Aparece como "Chocolate" ou "FootCtrl".
  { name: 'M-Vave Chocolate', footswitches: 4, match: /chocolate|footctrl/i },
];

export const MIN_FOOTSWITCHES = 1;
export const MAX_FOOTSWITCHES = 16;
export const DEFAULT_FOOTSWITCHES = 4;

export const DEFAULT_FOOTSWITCH_CONFIG = {
  count: DEFAULT_FOOTSWITCHES,
  // keys[i] = chave MIDI que o pedal i envia ("cc20", "pc3", "36"...), aprendida pisando no pedal
  keys: Array(MAX_FOOTSWITCHES).fill(null),
  // Modelo reconhecido da última vez (para não sobrescrever o ajuste manual a cada conexão)
  model: null,
};

/** Modelo conhecido entre os dispositivos conectados, ou null. */
export function detectPedalboard(devices) {
  for (const device of devices || []) {
    const label = `${device.name || ''} ${device.manufacturer || ''}`;
    const model = KNOWN_PEDALBOARDS.find((m) => m.match.test(label));
    if (model) return model;
  }
  return null;
}

/** Garante o formato da configuração salva (versões antigas, dados incompletos). */
export function normalizeFootswitchConfig(config) {
  const count = Math.min(MAX_FOOTSWITCHES, Math.max(MIN_FOOTSWITCHES, Number(config?.count) || DEFAULT_FOOTSWITCHES));
  const keys = Array.from({ length: MAX_FOOTSWITCHES }, (_, i) => config?.keys?.[i] ?? null);
  return { count, keys, model: config?.model ?? null };
}
