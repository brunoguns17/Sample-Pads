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
  deleteFile: async (uri) => {
    if (uri?.startsWith(FileSystem.documentDirectory)) {
      try { await FileSystem.deleteAsync(uri); } catch {}
    }
  }
};