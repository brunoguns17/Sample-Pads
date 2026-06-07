import { create } from 'zustand';

export const useStore = create((set) => ({
  pads: Array(9).fill(null),
  padColors: Array(9).fill('#222'),
  playingIndex: null,
  currentProjectName: '',
  faderYPosition: 0, // Adicionado APENAS a posição do fader
  
  setPads: (newPads) => set({ pads: newPads }),
  setPadColors: (newColors) => set({ padColors: newColors }),
  setPlayingIndex: (index) => set({ playingIndex: index }),
  setCurrentProjectName: (name) => set({ currentProjectName: name }),
  setFaderYPosition: (y) => set({ faderYPosition: y }), // Setter da posição
}));