import { Dimensions, StatusBar } from 'react-native';

/**
 * Tamanhos da tela principal, calculados uma vez pelo tamanho do aparelho (o app é só retrato).
 * A base (escala 1) é o layout original: pad 75x85, margem 4, MASTER com a largura de um pad.
 * A escala é a maior que cabe na largura E na altura, limitada entre 0.7 (celular muito pequeno)
 * e 2 (tablet).
 */
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export const STATUS_BAR_HEIGHT = StatusBar.currentHeight ?? 24;

const BASE_PAD_WIDTH = 75;
const BASE_PAD_HEIGHT = 85;
// Espaço entre os pads (cada lado); menor = pads maiores
const BASE_MARGIN = 4;
const BASE_BUTTON_WIDTH = 100;
const BASE_BUTTON_HEIGHT = 60;
// O MASTER não encolhe abaixo disto: abaixo a escala, os medidores e o botão do fader não cabem
const MIN_MIXER_WIDTH = 75;

// Partes com altura fixa (não escalam): cabeçalho, linha do MIDI CONFIG, nome do projeto,
// status do MIDI, espaço acima dos botões e folga para a barra de navegação do sistema
export const HEADER_HEIGHT = 64;
export const MIDI_ROW_HEIGHT = 46;
const FIXED_HEIGHT = STATUS_BAR_HEIGHT + HEADER_HEIGHT + MIDI_ROW_HEIGHT + 32 + 20 + 20 + 48;

// Altura que escala: 3 linhas de pads + botões
const SCALED_HEIGHT = 3 * (BASE_PAD_HEIGHT + 2 * BASE_MARGIN) + (BASE_BUTTON_HEIGHT + 2 * BASE_MARGIN);
// Largura que escala: 3 pads + MASTER (cada um com margem dos dois lados)
const SCALED_WIDTH = 4 * (BASE_PAD_WIDTH + 2 * BASE_MARGIN);

function computeScale(width, height) {
  const availableWidth = width - 12;
  // Abaixo da escala 1 o MASTER fica com a largura mínima e só os pads encolhem
  const byWidth = availableWidth >= SCALED_WIDTH
    ? availableWidth / SCALED_WIDTH
    : (availableWidth - MIN_MIXER_WIDTH) / (SCALED_WIDTH - BASE_PAD_WIDTH);
  const byHeight = (height - FIXED_HEIGHT) / SCALED_HEIGHT;
  return Math.min(2, Math.max(0.7, Math.min(byWidth, byHeight)));
}

export const SCALE = computeScale(SCREEN_WIDTH, SCREEN_HEIGHT);
const scaled = (value) => Math.round(value * SCALE);

export const PAD_WIDTH = scaled(BASE_PAD_WIDTH);
export const PAD_HEIGHT = scaled(BASE_PAD_HEIGHT);
export const PAD_MARGIN = Math.max(3, scaled(BASE_MARGIN));
export const MIXER_WIDTH = Math.max(MIN_MIXER_WIDTH, PAD_WIDTH);

export const PAD_ICON_FONT = scaled(20);
export const PAD_NUMBER_FONT = Math.max(12, scaled(14));

export const BUTTON_WIDTH = Math.min(scaled(BASE_BUTTON_WIDTH), Math.floor((SCREEN_WIDTH - 12) / 3) - 2 * PAD_MARGIN);
export const BUTTON_HEIGHT = Math.max(48, scaled(BASE_BUTTON_HEIGHT));
export const BUTTON_FONT = Math.max(13, Math.round(14 * Math.min(SCALE, 1.4)));

// Logo (imagem recortada, proporção ~2,16:1)
export const LOGO_HEIGHT = Math.round(Math.min(90, Math.max(44, 54 * SCALE)));
export const LOGO_WIDTH = Math.round(LOGO_HEIGHT * 2.16);

// Fader MASTER: mesma altura das 3 linhas de pads
export const MASTER_TOTAL_HEIGHT = PAD_HEIGHT * 3 + PAD_MARGIN * 4;
export const FADER_TRACK_HEIGHT = MASTER_TOTAL_HEIGHT - 65;
export const KNOB_HEIGHT = 30;
// Largura do botão do fader: cabe na trilha (MASTER menos escala e medidores)
export const KNOB_WIDTH = Math.max(28, Math.min(36, MIXER_WIDTH - 46));
export const FADER_MAX_TRAVEL = FADER_TRACK_HEIGHT - KNOB_HEIGHT;
