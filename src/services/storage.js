import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { STORAGE_KEYS } from '../constants/metrics';

export const StorageService = {
  saveProjects: async (projects) => {
    await AsyncStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
  },
  getProjects: async () => {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.PROJECTS);
    return data ? JSON.parse(data) : {};
  },
  // Preferência do aparelho (não do projeto): modo MIDI ligado/desligado
  getMidiEnabled: async () => (await AsyncStorage.getItem(STORAGE_KEYS.MIDI_ENABLED)) === 'true',
  setMidiEnabled: async (enabled) => {
    await AsyncStorage.setItem(STORAGE_KEYS.MIDI_ENABLED, enabled ? 'true' : 'false');
  },
  // Pedaleira (do aparelho, não do projeto): quantidade de pedais e o que cada um envia
  getFootswitchConfig: async () => {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.FOOTSWITCH);
    return data ? JSON.parse(data) : null;
  },
  setFootswitchConfig: async (config) => {
    await AsyncStorage.setItem(STORAGE_KEYS.FOOTSWITCH, JSON.stringify(config));
  },
  // Última pedaleira Bluetooth conectada ({ address, name }), para reconectar ao abrir o app
  getBluetoothDevice: async () => {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.BLUETOOTH_DEVICE);
    return data ? JSON.parse(data) : null;
  },
  setBluetoothDevice: async (device) => {
    if (device) await AsyncStorage.setItem(STORAGE_KEYS.BLUETOOTH_DEVICE, JSON.stringify(device));
    else await AsyncStorage.removeItem(STORAGE_KEYS.BLUETOOTH_DEVICE);
  },
  // Normalizar o sample ao adicionar num pad (padrão: ligado)
  getAutoNormalize: async () => (await AsyncStorage.getItem(STORAGE_KEYS.AUTO_NORMALIZE)) !== 'false',
  setAutoNormalize: async (enabled) => {
    await AsyncStorage.setItem(STORAGE_KEYS.AUTO_NORMALIZE, String(enabled));
  },
  // Alvo em LUFS e limite de pico da normalização; null = ainda não escolhido (usa o padrão)
  getNormalizeOptions: async () => {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.NORMALIZE_OPTIONS);
    return data ? JSON.parse(data) : null;
  },
  setNormalizeOptions: async (options) => {
    await AsyncStorage.setItem(STORAGE_KEYS.NORMALIZE_OPTIONS, JSON.stringify(options));
  },
  deleteFile: async (uri) => {
    if (uri?.startsWith(FileSystem.documentDirectory)) {
      try { await FileSystem.deleteAsync(uri); } catch {}
    }
  },
  /**
   * Apaga os samples copiados pelo app (nome "<timestamp>_<pad>.<ext>") que nenhum projeto salvo
   * nem os pads abertos agora usam. getOpenPads é lido depois da listagem, para pegar o estado atual.
   * Arquivos criados depois do início da limpeza nunca são apagados (podem estar sendo copiados).
   */
  cleanupOrphanFiles: async (projects, getOpenPads) => {
    const dir = FileSystem.documentDirectory;
    if (!dir) return;
    // Segurança: sem nenhum projeto salvo (ou leitura vazia por erro), não apaga nada
    if (!projects || Object.keys(projects).length === 0) return;
    const startedAt = Date.now();
    const names = await FileSystem.readDirectoryAsync(dir);

    const inUse = new Set();
    const collect = (uri) => { if (typeof uri === 'string') inUse.add(uri.split('/').pop()); };
    Object.values(projects || {}).forEach((project) => {
      if (Array.isArray(project?.pads)) project.pads.forEach(collect);
    });
    (getOpenPads() || []).forEach(collect);

    for (const name of names) {
      const match = /^(\d+)_\d+\./.exec(name);
      if (!match || inUse.has(name) || Number(match[1]) >= startedAt) continue;
      try { await FileSystem.deleteAsync(dir + name, { idempotent: true }); } catch {}
    }
  }
};