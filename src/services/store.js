import { create } from 'zustand';
import { DEFAULT_LUFS_TARGET } from '../constants/padGain';

export const useStore = create((set) => ({
  pads: Array(9).fill(null),
  padColors: Array(9).fill('#222'),
  padGains: Array(9).fill(0), // volume de cada pad em dB (0 = original), salvo no projeto
  // Projeto aberto silencia ligações/notificações ("Não perturbe" automático); salvo no projeto
  silence: false, // "Silenciar ligações e notificações" do projeto: desligado por padrão
  autoNormalize: true, // normaliza o sample ao adicionar num pad (preferência do app)
  normEnabled: false, // normalização (preferência do app): desligada por padrão; desligada, nada é normalizado
  normTarget: DEFAULT_LUFS_TARGET, // alvo da normalização em LUFS (preferência do app)
  normLimitPeak: true, // normalização não deixa o pico passar de -1 dB (preferência do app)
  playingIndex: null,
  currentProjectName: '',
  masterDb: 0, // volume do fader MASTER em dB (0 = volume original do sample; -Infinity = mudo)
  midiMap: {}, // { [nota MIDI]: índice do pad }; vazio = mapeamento padrão (notas 36-44)
  // Clip do MASTER (estilo Reaper): maior pico acima de 0 dBFS desde o último reset e em quais canais
  clip: null, // { db, left, right } | null

  setPads: (newPads) => set({ pads: newPads }),
  setMidiMap: (map) => set({ midiMap: map }),
  setPadColors: (newColors) => set({ padColors: newColors }),
  setPadGains: (gains) => set({ padGains: gains }),
  setPadGain: (index, db) => set((state) => ({ padGains: state.padGains.map((g, i) => (i === index ? db : g)) })),
  setSilence: (enabled) => set({ silence: enabled }),
  setAutoNormalize: (enabled) => set({ autoNormalize: enabled }),
  setNormEnabled: (enabled) => set({ normEnabled: enabled }),
  // Aviso de pad normalizado ao adicionar sample: { index, before, after, limited } | null
  normalizeNotice: null,
  setNormalizeNotice: (notice) => set({ normalizeNotice: notice }),
  setNormTarget: (lufs) => set({ normTarget: lufs }),
  setNormLimitPeak: (enabled) => set({ normLimitPeak: enabled }),
  setPlayingIndex: (index) => set({ playingIndex: index }),
  setCurrentProjectName: (name) => set({ currentProjectName: name }),
  setMasterDb: (db) => set({ masterDb: db }),
  reportClip: (db, left, right) => set((state) => {
    const c = state.clip;
    const rounded = Math.round(db * 10) / 10;
    // Nada novo: não re-renderiza
    if (c && c.db >= rounded && (c.left || !left) && (c.right || !right)) return state;
    return { clip: { db: Math.max(rounded, c?.db ?? 0), left: left || !!c?.left, right: right || !!c?.right } };
  }),
  resetClip: () => set({ clip: null }),
}));