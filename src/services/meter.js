import { makeMutable } from 'react-native-reanimated';

/*
 * Estado do medidor do MASTER, compartilhado com a thread de interface (Reanimated).
 * O motor nativo manda o pico real da saída (já com o ganho do fader) ~30 vezes por segundo;
 * o medidor anima sozinho a cada quadro (subida instantânea, descida suave), sem trabalho no JS.
 */
export const meterState = {
  left: makeMutable(0), // pico linear da saída, canal esquerdo (1 = 0 dBFS; acima = clip)
  right: makeMutable(0),
  playing: makeMutable(false),
};

export function meterSetLevels(left, right) {
  meterState.left.value = left;
  meterState.right.value = right;
}

export function meterStart() {
  meterState.playing.value = true;
}

export function meterStop() {
  meterState.playing.value = false;
}
