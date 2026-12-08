export const PAD_COUNT = 9;
// Tamanhos de tela ficam em layout.js (calculados pelo tamanho do aparelho).

// Fader antigo (posição em pixels, curso fixo de 198 dp). Só usado para converter projetos salvos
// antes do fader novo; NÃO depende do tamanho da tela, porque é o valor gravado nos projetos.
export const LEGACY_FADER_MAX_TRAVEL = 198;
export const LEGACY_DB_LEVELS = [0, -2, -4, -6, -8, -10, -20, -40, -60, -100];

export const STORAGE_KEYS = {
  PROJECTS: '@SampleProjects_Monophonic_Final',
  CURRENT_PROJECT: '@CurrentProjectName_Monophonic_Final',
  MIDI_ENABLED: '@SamplePads_MidiEnabled',
  FOOTSWITCH: '@SamplePads_Footswitch',
  BLUETOOTH_DEVICE: '@SamplePads_BluetoothMidiDevice',
  AUTO_NORMALIZE: '@SamplePads_AutoNormalize',
  NORMALIZE_OPTIONS: '@SamplePads_NormalizeOptions',
  WAVEFORMS: '@SamplePads_Waveforms',
};