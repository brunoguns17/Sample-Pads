import { useRef, useCallback, useEffect } from 'react';
import { Alert, Vibration } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { PAD_COUNT } from '../constants/metrics';
import { useStore } from '../services/store';

export function useAudioEngine() {
  // Conectando com a Store do Zustand
  const pads = useStore((state) => state.pads);
  const setPads = useStore((state) => state.setPads);
  const setPadColors = useStore((state) => state.setPadColors);
  const playingIndex = useStore((state) => state.playingIndex);
  const setPlayingIndex = useStore((state) => state.setPlayingIndex);

  const volumeRef = useRef(1.0);
  const soundsRef = useRef(Array(PAD_COUNT).fill(null));
  const lastRenderRef = useRef(0);

  useEffect(() => {
    Audio.setAudioModeAsync({ staysActiveInBackground: true, playsInSilentModeIOS: true });
    return () => soundsRef.current.forEach(s => s && s.unloadAsync());
  }, []);

  const handleVolumeChange = useCallback((safeVolume) => {
    volumeRef.current = safeVolume;
    const now = Date.now();
    if (now - lastRenderRef.current > 40) {
      soundsRef.current.forEach((sound) => {
        if (sound) sound.setVolumeAsync(safeVolume).catch(() => {});
      });
      lastRenderRef.current = now;
    }
  }, []);

  const stopAllAudio = useCallback(async () => {
    Vibration.vibrate(50);
    for (let sound of soundsRef.current) {
      if (sound) { try { await sound.stopAsync(); await sound.unloadAsync(); } catch {} }
    }
    soundsRef.current = Array(PAD_COUNT).fill(null);
    setPlayingIndex(null);
  }, [setPlayingIndex]);

  const playAudio = useCallback(async (index) => {
    if (!pads[index]) return;
    if (playingIndex !== null && soundsRef.current[playingIndex]) {
      try { await soundsRef.current[playingIndex].stopAsync(); await soundsRef.current[playingIndex].unloadAsync(); } catch {}
      soundsRef.current[playingIndex] = null;
    }
    if (playingIndex === index) { setPlayingIndex(null); return; }

    try {
      const { sound } = await Audio.Sound.createAsync({ uri: pads[index] }, { shouldPlay: true, volume: volumeRef.current });
      soundsRef.current[index] = sound;
      setPlayingIndex(index);
      sound.setOnPlaybackStatusUpdate(s => { if (s.didJustFinish) { setPlayingIndex(null); sound.unloadAsync(); } });
    } catch (e) { Alert.alert("Erro", "Falha na reprodução."); setPlayingIndex(null); }
  }, [pads, playingIndex, setPlayingIndex]);

  const selectAudio = useCallback(async (result, index) => {
    try {
      if (result.canceled || !result.assets?.length) return;
      const oldUri = pads[index];
      if (oldUri?.startsWith(FileSystem.documentDirectory)) await FileSystem.deleteAsync(oldUri);
      
      const asset = result.assets[0];
      const newFileName = `${Date.now()}_${index}.${asset.name.split('.').pop()}`;
      const destinationUri = FileSystem.documentDirectory + newFileName;
      
      await FileSystem.copyAsync({ from: asset.uri, to: destinationUri });
      
      // Atualizando a Store diretamente
      setPads(pads.map((p, i) => i === index ? destinationUri : p));
      useStore.getState().setPadColors(useStore.getState().padColors.map((c, i) => i === index ? '#5DADE2' : c));
    } catch (e) { Alert.alert("Erro", "Falha ao carregar arquivo."); }
  }, [pads, setPads]);

  const removeAudio = useCallback(async (index) => {
    const padUri = pads[index];
    if (playingIndex === index && soundsRef.current[index]) {
      await soundsRef.current[index].unloadAsync();
      soundsRef.current[index] = null;
      setPlayingIndex(null);
    }
    
    setPads(pads.map((p, i) => i === index ? null : p));
    useStore.getState().setPadColors(useStore.getState().padColors.map((c, i) => i === index ? '#222' : c));
    
    if (padUri?.startsWith(FileSystem.documentDirectory)) try { await FileSystem.deleteAsync(padUri); } catch {}
  }, [playingIndex, pads, setPads, setPlayingIndex]);

  return { handleVolumeChange, stopAllAudio, playAudio, selectAudio, removeAudio };
}