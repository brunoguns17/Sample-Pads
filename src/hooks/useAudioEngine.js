import { useRef, useCallback, useEffect } from 'react';
import { Alert, Vibration } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { PAD_COUNT } from '../constants/metrics';
import { useStore } from '../services/store';
import { meterStart, meterStop, meterSetLevels } from '../services/meter';
import * as Engine from '../../modules/sample-audio';
import { padGainToLinear } from '../constants/padGain';
import { normalizePad } from '../services/normalize';
import { STOP_FADE_MS } from '../constants/fade';

// Id de cada sample carregado no motor nativo (novo a cada carga: uma carga antiga atrasada
// nunca sobrescreve a nova)
let nextSampleId = 1;

/**
 * Motor de áudio: usa o motor nativo de baixa latência (modules/sample-audio).
 * Cada pad com sample fica decodificado na memória (o começo, ou o arquivo inteiro se for curto);
 * tocar é um comando síncrono que vale no próximo bloco de áudio (alguns milissegundos).
 * O MASTER aplica ganho de verdade, inclusive acima de 0 dB; o motor avisa o nível e o clip.
 * Cada pad tem seu volume (padGains). Parar e trocar de pad usam um fade curto (STOP_FADE_MS):
 * o som anterior some aos poucos enquanto o novo começa no volume cheio; o 2º STOP durante o fade corta.
 */

const fadeMs = () => STOP_FADE_MS;
const padGainOf = (index) => padGainToLinear(useStore.getState().padGains[index] ?? 0);
export function useAudioEngine() {
  const pads = useStore((state) => state.pads);
  const padGains = useStore((state) => state.padGains);
  const setPlayingIndex = useStore((state) => state.setPlayingIndex);
  const setPads = useStore((state) => state.setPads);

  // índice do pad -> { uri, id, loaded, ready } ; "ready" resolve true quando o sample está no motor
  const loadedRef = useRef({});
  // Pad tocando agora. Ref (e não só estado) para dois toques rápidos não tocarem juntos.
  const playingIndexRef = useRef(null);
  // Fim do fade do último STOP: um 2º STOP antes disso corta na hora
  const stopFadeUntilRef = useRef(0);

  const setPlaying = useCallback((index) => {
    playingIndexRef.current = index;
    if (index === null) meterStop();
    else meterStart();
    setPlayingIndex(index);
  }, [setPlayingIndex]);

  useEffect(() => {
    if (!Engine.isAvailable) console.warn('Motor de áudio nativo indisponível neste aparelho/build');
    const ended = Engine.addEndedListener(({ id }) => {
      const index = playingIndexRef.current;
      if (index !== null && loadedRef.current[index]?.id === id) setPlaying(null);
    });
    const levels = Engine.addLevelsListener(({ l, r, clipL, clipR }) => {
      meterSetLevels(l, r);
      if (clipL || clipR) useStore.getState().reportClip(20 * Math.log10(Math.max(l, r)), clipL, clipR);
    });
    return () => {
      ended.remove();
      levels.remove();
      Engine.stop(0);
      Object.values(loadedRef.current).forEach((entry) => Engine.unload(entry.id));
      loadedRef.current = {};
    };
  }, [setPlaying]);

  // Carrega (ou reaproveita) o sample de um pad no motor. Se falhar, a entrada é descartada
  // e o próximo toque tenta carregar de novo.
  const loadPad = useCallback((index, uri) => {
    const existing = loadedRef.current[index];
    if (existing && existing.uri === uri) return existing;
    if (existing) Engine.unload(existing.id);
    const entry = { uri, id: nextSampleId++, loaded: false, ready: null };
    entry.ready = Engine.load(entry.id, uri)
      .then(() => {
        // O pad pode ter sido trocado enquanto carregava
        if (loadedRef.current[index] !== entry) {
          Engine.unload(entry.id);
          return false;
        }
        entry.loaded = true;
        Engine.setSampleGain(entry.id, padGainOf(index));
        return true;
      })
      .catch((error) => {
        console.warn(`Falha ao carregar o sample do pad ${index + 1}:`, error?.message);
        if (loadedRef.current[index] === entry) delete loadedRef.current[index];
        return false;
      });
    loadedRef.current[index] = entry;
    return entry;
  }, []);

  const unloadPad = (index) => {
    const entry = loadedRef.current[index];
    if (!entry) return;
    delete loadedRef.current[index];
    Engine.unload(entry.id);
  };

  // Mantém carregado o sample de cada pad; descarta os de pads esvaziados ou trocados
  useEffect(() => {
    const visiblePads = pads.slice(0, PAD_COUNT);

    Object.keys(loadedRef.current).forEach((key) => {
      const index = Number(key);
      if (visiblePads[index] !== loadedRef.current[index].uri) {
        if (playingIndexRef.current === index) {
          Engine.stop(0);
          setPlaying(null);
        }
        unloadPad(index);
      }
    });

    visiblePads.forEach((uri, index) => {
      if (uri) loadPad(index, uri);
    });
  }, [pads, setPlaying, loadPad]);

  // Volume de cada pad: aplica na hora (inclusive no pad que está tocando)
  useEffect(() => {
    Object.entries(loadedRef.current).forEach(([key, entry]) => {
      if (entry.loaded) Engine.setSampleGain(entry.id, padGainToLinear(padGains[Number(key)] ?? 0));
    });
  }, [padGains]);

  // Ganho linear do MASTER (0..~4 = até +12 dB); o motor faz a rampa, então pode chamar a cada quadro
  const handleVolumeChange = useCallback((gain) => {
    Engine.setGain(gain);
  }, []);

  // Para tudo na hora, sem vibrar (ao abrir projeto, inclusive na inicialização do app)
  const stopAllSounds = useCallback(() => {
    Engine.stop(0);
    setPlaying(null);
  }, [setPlaying]);

  // Botão STOP: vibra de propósito como confirmação. Para com fade; apertar de novo durante o
  // fade corta na hora (emergência).
  const stopAllAudio = useCallback(async () => {
    Vibration.vibrate(50);
    const now = Date.now();
    if (now < stopFadeUntilRef.current) {
      Engine.stop(0);
      stopFadeUntilRef.current = 0;
    } else {
      const ms = fadeMs();
      Engine.stop(ms);
      stopFadeUntilRef.current = ms > 0 ? now + ms : 0;
    }
    setPlaying(null);
  }, [setPlaying]);

  const playAudio = useCallback(async (index) => {
    const uri = useStore.getState().pads[index];
    if (!uri) return;

    // Tocar de novo no pad que está tocando: para com fade (modo monofônico)
    if (playingIndexRef.current === index) {
      Engine.stop(fadeMs());
      setPlaying(null);
      return;
    }
    stopFadeUntilRef.current = 0;

    // Caminho rápido: sample pronto -> o comando nativo sai antes de qualquer atualização de tela
    // (o pad anterior sai sozinho, com o fade escolhido: crossfade)
    const entry = loadPad(index, uri);
    if (entry.loaded && Engine.play(entry.id, fadeMs())) {
      setPlaying(index);
      return;
    }

    // Ainda carregando: tira o anterior (com fade) e toca assim que ficar pronto
    Engine.stop(fadeMs());
    setPlaying(index);
    if (await entry.ready) {
      if (playingIndexRef.current !== index) return; // outro pad foi tocado enquanto carregava
      if (Engine.play(entry.id, 0)) return;
    }
    if (playingIndexRef.current !== index) return;

    // Falhou: recarrega uma vez e tenta de novo
    unloadPad(index);
    const fresh = loadPad(index, uri);
    if (await fresh.ready) {
      if (playingIndexRef.current !== index) return;
      if (Engine.play(fresh.id, 0)) return;
    }
    if (playingIndexRef.current === index) setPlaying(null);
    Alert.alert("Erro", "Falha na reprodução deste sample.");
  }, [setPlaying, loadPad]);

  const selectAudio = useCallback(async (result, index) => {
    try {
      if (result.canceled || !result.assets?.length) return;
      // O arquivo antigo NÃO é apagado aqui: o projeto salvo pode ainda usá-lo (se o usuário não
      // salvar a troca). Arquivos sem uso são apagados na limpeza da inicialização (useProjects).

      const asset = result.assets[0];
      const newFileName = `${Date.now()}_${index}.${asset.name.split('.').pop()}`;
      const destinationUri = FileSystem.documentDirectory + newFileName;

      await FileSystem.copyAsync({ from: asset.uri, to: destinationUri });
      // A cópia temporária do seletor (no cache) não é mais necessária; sem isso cada sample ocupa o dobro
      if (FileSystem.cacheDirectory && asset.uri?.startsWith(FileSystem.cacheDirectory)) {
        FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => {});
      }

      const state = useStore.getState();
      state.setPads(state.pads.map((p, i) => (i === index ? destinationUri : p)));
      state.setPadColors(state.padColors.map((c, i) => (i === index ? '#5DADE2' : c)));
      state.setPadGain(index, 0); // sample novo começa no volume original
    } catch (e) {
      Alert.alert("Erro", "Falha ao carregar arquivo.");
      return;
    }
    // Opção "Normalizar ao adicionar": mede o pico em segundo plano e ajusta o volume do pad
    if (useStore.getState().normEnabled && useStore.getState().autoNormalize) {
      const uri = useStore.getState().pads[index];
      normalizePad(index, uri)
        .then((result) => {
          // Aviso na tela (com "Desfazer"): sample novo começa em 0 dB
          if (result) useStore.getState().setNormalizeNotice({ index, before: 0, after: result.gainDb, limited: result.limited || result.clamped });
        })
        .catch((err) => console.warn(`Falha ao normalizar o pad ${index + 1}:`, err?.message));
    }
  }, []);

  const removeAudio = useCallback(async (index) => {
    const state = useStore.getState();
    if (playingIndexRef.current === index) {
      Engine.stop(0);
      setPlaying(null);
    }

    setPads(state.pads.map((p, i) => (i === index ? null : p)));
    state.setPadColors(state.padColors.map((c, i) => (i === index ? '#222' : c)));
    state.setPadGain(index, 0);
    // O arquivo NÃO é apagado aqui: o projeto salvo pode ainda usá-lo (ver selectAudio)
  }, [setPads, setPlaying]);

  return { handleVolumeChange, stopAllAudio, stopAllSounds, playAudio, selectAudio, removeAudio };
}
