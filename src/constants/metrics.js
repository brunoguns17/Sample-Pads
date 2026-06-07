export const PAD_COUNT = 9;
export const PAD_WIDTH = 75;
export const PAD_HEIGHT = 85;
export const PAD_MARGIN = 8;

export const MASTER_TOTAL_HEIGHT = (PAD_HEIGHT * 3) + (PAD_MARGIN * 4);
export const FADER_TRACK_HEIGHT = MASTER_TOTAL_HEIGHT - 65;
export const KNOB_HEIGHT = 24;
export const FADER_MAX_TRAVEL = FADER_TRACK_HEIGHT - KNOB_HEIGHT;

export const DB_LEVELS = [0, -2, -4, -6, -8, -10, -20, -40, -60, -100];
export const DB_LABELS = ['- 0.0', '- 2.0', '- 4.0', '- 6.0', '- 8.0', '- 10', '- 20', '- 40', '- 60', '- inf'];

export const STORAGE_KEYS = {
  PROJECTS: '@SampleProjects_Monophonic_Final',
  CURRENT_PROJECT: '@CurrentProjectName_Monophonic_Final',
};