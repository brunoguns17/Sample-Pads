import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Image, Vibration } from 'react-native';
import SilentTouchable from './src/components/SilentTouchable';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as DocumentPicker from 'expo-document-picker';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';

// Componentes Modularizados
import Pad from './src/components/Pad';
import MasterMixer from './src/components/MasterMixer';
import ColorPickerModal from './src/components/ColorPickerModal';
import ProjectModal from './src/components/ProjectModal';
import PadMenuModal from './src/components/PadMenuModal';
import FootswitchModal from './src/components/FootswitchModal';
import PadVolumeModal from './src/components/PadVolumeModal';
import SettingsModal from './src/components/SettingsModal';
import NormalizeNotice from './src/components/NormalizeNotice';
import MainMenu from './src/components/MainMenu';
import { Icon } from './src/components/ui';
import { colors, space, radius, type, TOUCH_MIN } from './src/constants/theme';

// Hooks e Store
import { useAudioEngine } from './src/hooks/useAudioEngine';
import { useProjects } from './src/hooks/useProjects';
import { useMidi } from './src/hooks/useMidi';
import { useBluetoothMidi } from './src/hooks/useBluetoothMidi';
import { useDoNotDisturb } from './src/hooks/useDoNotDisturb';
import { useStore } from './src/services/store';
import { StorageService } from './src/services/storage';
import { assignKeyToPad, unassignKey, getPadForKey, getTriggerKey, describePadMapping } from './src/constants/midi';
import { DEFAULT_FOOTSWITCH_CONFIG, detectPedalboard, normalizeFootswitchConfig } from './src/constants/footswitch';
import { formatPadGain, normalizeLufsTarget } from './src/constants/padGain';
import { STATUS_BAR_HEIGHT, HEADER_HEIGHT, MIDI_ROW_HEIGHT, LOGO_WIDTH, LOGO_HEIGHT, BUTTON_WIDTH, BUTTON_HEIGHT, BUTTON_FONT } from './src/constants/layout';

export default function App() {
  // O único estado que sobrou no App.js são os modais visuais da interface
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [selectedPadIndex, setSelectedPadIndex] = useState(null);
  const [isProjectModalVisible, setProjectModalVisible] = useState(false);
  const [isSettingsVisible, setSettingsVisible] = useState(false);
  // Menu do botão ☰ (projetos, ajustes, pedaleira)
  const [isMainMenuVisible, setMainMenuVisible] = useState(false);
  // Modo edição: tocar num pad abre o menu em vez de tocar o som
  const [isEditMode, setEditMode] = useState(false);
  const isEditModeRef = useRef(false);
  isEditModeRef.current = isEditMode;
  // Pad com o menu de opções aberto (null = fechado)
  const [padMenuIndex, setPadMenuIndex] = useState(null);
  // Pad com a janela de volume aberta
  const [padVolumeIndex, setPadVolumeIndex] = useState(null);
  // Pad aguardando uma nota do controlador (MIDI learn); null = desligado
  const [midiLearnPadIndex, setMidiLearnPadIndex] = useState(null);
  // Modo MIDI: desligado por padrão; a escolha fica salva no aparelho
  const [isMidiEnabled, setMidiEnabled] = useState(false);

  // Pedaleira: quantidade de footswitches e o que cada pedal envia (salvo no aparelho)
  const [isFootswitchModalVisible, setFootswitchModalVisible] = useState(false);
  const [footswitch, setFootswitch] = useState(DEFAULT_FOOTSWITCH_CONFIG);
  const footswitchRef = useRef(DEFAULT_FOOTSWITCH_CONFIG);
  const [footswitchLoaded, setFootswitchLoaded] = useState(false);
  // Pedal aguardando ser pisado para aprender o que ele envia; null = nenhum
  const [footswitchLearnIndex, setFootswitchLearnIndex] = useState(null);
  const footswitchLearnIndexRef = useRef(null);
  footswitchLearnIndexRef.current = footswitchLearnIndex;

  const updateFootswitch = useCallback((changes) => {
    const next = normalizeFootswitchConfig({ ...footswitchRef.current, ...changes });
    footswitchRef.current = next;
    setFootswitch(next);
    StorageService.setFootswitchConfig(next).catch(() => {});
  }, []);

  useEffect(() => {
    StorageService.getMidiEnabled().then(setMidiEnabled).catch(() => {});
    StorageService.getFootswitchConfig()
      .then((saved) => {
        if (!saved) return;
        const config = normalizeFootswitchConfig(saved);
        footswitchRef.current = config;
        setFootswitch(config);
      })
      .catch(() => {})
      .finally(() => setFootswitchLoaded(true));
  }, []);

  const toggleMidi = useCallback(() => {
    const next = !isMidiEnabled;
    setMidiEnabled(next);
    StorageService.setMidiEnabled(next).catch(() => {});
    if (!next) { setMidiLearnPadIndex(null); setFootswitchLearnIndex(null); }
  }, [isMidiEnabled]);

  // Buscando Nomes e Funções Globais da nossa Loja Zustand
  const currentProjectName = useStore((state) => state.currentProjectName);
  const pads = useStore((state) => state.pads);
  const midiMap = useStore((state) => state.midiMap);
  const padGains = useStore((state) => state.padGains);

  // Tela sempre ligada com o app aberto: não apaga nem bloqueia no meio da apresentação
  useKeepAwake();

  // Normalizar ao adicionar sample: preferência do app
  const setAutoNormalize = useStore((state) => state.setAutoNormalize);
  useEffect(() => {
    StorageService.getAutoNormalize().then(setAutoNormalize).catch(() => {});
    // Alvo em LUFS e limite de pico da normalização
    StorageService.getNormalizeOptions()
      .then((saved) => {
        if (!saved) return;
        const { setNormTarget, setNormLimitPeak, setNormEnabled } = useStore.getState();
        // Desligada por padrão: só liga se o usuário ligou
        setNormEnabled(saved.enabled === true);
        setNormTarget(normalizeLufsTarget(saved.target));
        setNormLimitPeak(saved.limitPeak !== false);
      })
      .catch(() => {});
  }, [setAutoNormalize]);


  // Inicializando nossos "Motores"
  const { handleVolumeChange, stopAllAudio, stopAllSounds, playAudio, selectAudio, removeAudio } = useAudioEngine();
  // Ao abrir projeto (inclusive na inicialização) para tudo sem vibrar; só o botão STOP vibra
  const { allProjects, newProjectName, setNewProjectName, saveChanges, saveProjectSilence, handleCreateProject, handleDeleteProject, loadProject } = useProjects(stopAllSounds);
  // "Não perturbe" automático: liga com o app aberto se o projeto tiver "Silenciar" marcado
  const dnd = useDoNotDisturb(saveProjectSilence);

  // Ref do MIDI learn: duas notas quase juntas chegam antes do re-render e veriam o valor antigo
  const midiLearnPadIndexRef = useRef(null);
  midiLearnPadIndexRef.current = midiLearnPadIndex;

  // MIDI: nota, CC ou Program Change do controlador dispara o pad mapeado (ou é aprendida, no MIDI learn).
  // Disparar o pad que já está tocando para esse pad (mesmo comportamento do toque na tela).
  const handleMidiMessage = (message) => {
    const key = getTriggerKey(message);
    if (key === null) return;
    const { midiMap: currentMap, setMidiMap, pads: currentPads } = useStore.getState();

    // Configurando a pedaleira: o pedal pisado passa a ser reconhecido por esta mensagem
    const learnPedal = footswitchLearnIndexRef.current;
    if (learnPedal !== null) {
      footswitchLearnIndexRef.current = null;
      const keys = footswitchRef.current.keys.map((k) => (k === key ? null : k)); // uma mensagem = um pedal
      const previousKey = footswitchRef.current.keys[learnPedal];
      keys[learnPedal] = key;
      updateFootswitch({ keys });
      // Se o pedal já disparava um pad, o mesmo pad continua ligado a ele
      const previousPad = previousKey !== null ? getPadForKey(currentMap, previousKey) : null;
      if (previousPad !== null && previousKey !== key) setMidiMap(assignKeyToPad(currentMap, key, previousPad));
      setFootswitchLearnIndex(null);
      Vibration.vibrate(30);
      return;
    }

    const learnPadIndex = midiLearnPadIndexRef.current;
    if (learnPadIndex !== null) {
      midiLearnPadIndexRef.current = null;
      setMidiMap(assignKeyToPad(currentMap, key, learnPadIndex));
      setMidiLearnPadIndex(null);
      Vibration.vibrate(30);
      return;
    }

    const idx = getPadForKey(currentMap, key);
    if (idx !== null && currentPads[idx]) playAudio(idx);
  };
  const { midiSupported, devices: midiDevices } = useMidi(handleMidiMessage, isMidiEnabled);
  const midiActive = midiSupported && isMidiEnabled;
  const bluetoothMidi = useBluetoothMidi(midiActive);

  // Pedaleira conhecida conectada (ex.: Chocolate = 4 pedais): ajusta a quantidade uma vez por modelo;
  // depois disso vale o ajuste manual do usuário
  const detectedPedalboard = detectPedalboard(midiDevices);
  useEffect(() => {
    if (footswitchLoaded && detectedPedalboard && footswitchRef.current.model !== detectedPedalboard.name) {
      updateFootswitch({ count: detectedPedalboard.footswitches, model: detectedPedalboard.name });
    }
  }, [footswitchLoaded, detectedPedalboard, updateFootswitch]);

  const assignPedalToPad = useCallback((pedal, padIndex) => {
    const key = footswitchRef.current.keys[pedal];
    if (key === null) return;
    const { midiMap: currentMap, setMidiMap } = useStore.getState();
    setMidiMap(padIndex === null ? unassignKey(currentMap, key) : assignKeyToPad(currentMap, key, padIndex));
  }, []);

  // Interações de UI
  const openPadMenu = useCallback((idx) => setPadMenuIndex(idx), []);
  const closePadMenu = useCallback(() => setPadMenuIndex(null), []);

  // Lê o estado atual na hora do toque (store + ref), para o pad nunca usar uma versão antiga
  const handlePadPress = useCallback(async (idx) => {
    if (useStore.getState().pads[idx]) {
      if (isEditModeRef.current) openPadMenu(idx);
      else playAudio(idx);
    } else {
      // Dois toques rápidos num pad vazio: o segundo seletor é rejeitado ("picking in progress")
      let result;
      try {
        result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      } catch (e) {
        return;
      }
      selectAudio(result, idx);
    }
  }, [openPadMenu, playAudio, selectAudio]);

  const applyColor = useCallback((color) => {
    if (selectedPadIndex === null) return;
    const currentColors = useStore.getState().padColors;
    useStore.getState().setPadColors(currentColors.map((c, i) => i === selectedPadIndex ? color : c));
    setColorPickerVisible(false);
  }, [selectedPadIndex]);

  return (
    // O GestureHandlerRootView é OBRIGATÓRIO por fora de tudo para o fader funcionar a 120 FPS
    <GestureHandlerRootView style={{ flex: 1 }}>
      <View style={styles.container}>
        <StatusBar style="light" backgroundColor={colors.background} />
        
        {/* Cabeçalho: menu, logo e chave MIDI na mesma linha (no fluxo da tela, nada fica por cima) */}
        <View style={styles.header}>
          <View style={styles.headerSide}>
            <SilentTouchable
              testID="menu-button"
              style={styles.menuButton}
              onPress={() => setMainMenuVisible(true)}
              activeOpacity={0.5}
              accessibilityRole="button"
              accessibilityLabel="Menu"
            >
              <Icon name="menu" size={28} />
            </SilentTouchable>
          </View>
          <Image source={require('./assets/logo-header.png')} style={styles.logo} />
          <View style={[styles.headerSide, styles.headerSideRight]}>
            {/* Aviso de MIDI ligado (a chave e o MIDI CONFIG ficam no menu ☰) */}
            {midiActive && (
              <View style={styles.midiBadge} accessibilityRole="text" accessibilityLabel="MIDI ligado">
                <View style={styles.midiBadgeDot} />
                <Text style={styles.midiBadgeText}>MIDI ligado</Text>
              </View>
            )}
          </View>
        </View>

        {/* Espaço abaixo do cabeçalho (o MIDI CONFIG agora fica no menu ☰); mantido para os pads
            não mudarem de tamanho */}
        {midiSupported && <View style={styles.midiConfigRow} />}

        <View style={styles.content}>
        <Text style={[styles.projectName, !currentProjectName && styles.projectNameEmpty]} numberOfLines={1} accessibilityRole="header">
          {currentProjectName || 'Nenhum projeto aberto'}
        </Text>
        <Text style={[styles.midiStatus, bluetoothMidi.reconnecting && styles.midiStatusWarning]} numberOfLines={1}>
          {!midiActive
            ? ' '
            : bluetoothMidi.reconnecting
              ? `Reconectando ${bluetoothMidi.saved?.name || 'controlador MIDI'}…`
              : midiDevices.length > 0
                ? `MIDI: ${midiDevices.map(d => d.name).join(', ')}`
                : 'Nenhum MIDI conectado'}
        </Text>

        <View style={styles.matrixWrapper}>
          <View style={styles.leftPadsBlock}>
            {[0, 1, 2].map(row => (
              <View key={row} style={styles.originalRow}>
                {[0, 1, 2].map(col => {
                  const idx = row * 3 + col;
                  return (
                    <Pad 
                      key={idx} 
                      idx={idx} 
                      displayNum={idx + 1} 
                      onPadPress={handlePadPress}
                      isEditMode={isEditMode}
                      midiActive={midiActive}
                    />
                  );
                })}
              </View>
            ))}
          </View>
          
          <MasterMixer onVolumeChange={handleVolumeChange} />
        </View>

        <View style={styles.buttonRow}>
          <SilentTouchable 
            style={[styles.saveButton, !currentProjectName && styles.disabledButton]} 
            onPress={saveChanges} 
            disabled={!currentProjectName}
          >
            <Text style={styles.buttonText}>SALVAR</Text>
          </SilentTouchable>

          <SilentTouchable
            style={[styles.editButton, isEditMode && styles.editButtonActive]}
            onPress={() => setEditMode(prev => !prev)}
          >
            <Text style={styles.buttonText}>{isEditMode ? 'PRONTO' : 'EDITAR'}</Text>
          </SilentTouchable>

          {/* STOP: para com fade curto (0,3 s); um 2º STOP durante o fade corta na hora */}
          <SilentTouchable style={styles.stopButton} onPress={stopAllAudio} accessibilityRole="button">
            <Text style={styles.buttonText}>STOP</Text>
          </SilentTouchable>
        </View>
        </View>

        {midiLearnPadIndex !== null && (
          <View style={styles.midiLearnBanner} accessibilityLiveRegion="polite">
            <Icon name="radio" size={22} color={colors.warning} style={styles.midiLearnIcon} />
            <Text style={styles.midiLearnText}>
              Pise no footswitch (ou toque uma nota) para o pad {midiLearnPadIndex + 1}
            </Text>
            <SilentTouchable
              style={styles.midiLearnCancel}
              onPress={() => setMidiLearnPadIndex(null)}
              accessibilityRole="button"
            >
              <Text style={styles.midiLearnCancelText}>Cancelar</Text>
            </SilentTouchable>
          </View>
        )}

        {/* Aviso de sample normalizado ao adicionar (com Desfazer) */}
        <NormalizeNotice />

        {/* Modais */}
        <MainMenu
          visible={isMainMenuVisible}
          onClose={() => setMainMenuVisible(false)}
          items={[
            { key: 'projects', icon: 'folder', label: 'Projetos', detail: 'Abrir, criar e excluir', onPress: () => setProjectModalVisible(true) },
            { key: 'settings', icon: 'settings', label: 'Ajustes', detail: 'Normalização e interrupções', onPress: () => setSettingsVisible(true) },
            ...(midiSupported
              ? [{ key: 'midi', icon: 'midi-port', iconFamily: 'mci', label: 'MIDI', detail: isMidiEnabled ? 'Ligado' : 'Desligado', toggle: { value: isMidiEnabled, onValueChange: toggleMidi } }]
              : []),
            ...(midiActive
              ? [{ key: 'midi-config', icon: 'sliders', label: 'MIDI CONFIG', detail: 'Conexão e configuração MIDI', onPress: () => setFootswitchModalVisible(true) }]
              : []),
          ]}
        />

        <PadMenuModal
          padIndex={padMenuIndex}
          midiNote={padMenuIndex !== null ? describePadMapping(midiMap, footswitch.keys.slice(0, footswitch.count), padMenuIndex) : null}
          padGainText={padMenuIndex !== null ? formatPadGain(padGains[padMenuIndex] ?? 0) : null}
          onVolume={() => { setPadVolumeIndex(padMenuIndex); closePadMenu(); }}
          midiSupported={midiActive}
          onClose={closePadMenu}
          onSelectColor={() => { setSelectedPadIndex(padMenuIndex); closePadMenu(); setColorPickerVisible(true); }}
          onMidiLearn={() => { setMidiLearnPadIndex(padMenuIndex); closePadMenu(); }}
          onRemove={() => { removeAudio(padMenuIndex); closePadMenu(); }}
        />

        <PadVolumeModal padIndex={padVolumeIndex} onClose={() => setPadVolumeIndex(null)} />

        <SettingsModal visible={isSettingsVisible} onClose={() => setSettingsVisible(false)} dnd={dnd} />

        <FootswitchModal
          visible={isFootswitchModalVisible && midiActive}
          onClose={() => { setFootswitchLearnIndex(null); bluetoothMidi.stopScan(); setFootswitchModalVisible(false); }}
          devices={midiDevices}
          detectedModel={detectedPedalboard}
          config={footswitch}
          midiMap={midiMap}
          pads={pads}
          learningIndex={footswitchLearnIndex}
          onChangeCount={(count) => { setFootswitchLearnIndex(null); updateFootswitch({ count }); }}
          onLearn={(pedal) => { setMidiLearnPadIndex(null); setFootswitchLearnIndex(pedal); }}
          onCancelLearn={() => setFootswitchLearnIndex(null)}
          onAssignPad={assignPedalToPad}
          bluetooth={bluetoothMidi}
        />

        <ColorPickerModal
          visible={colorPickerVisible} 
          onClose={() => setColorPickerVisible(false)} 
          onApplyColor={applyColor} 
        />
        
        <ProjectModal 
          visible={isProjectModalVisible} 
          onClose={() => setProjectModalVisible(false)}
          allProjects={allProjects} 
          newProjectName={newProjectName} 
          setNewProjectName={setNewProjectName}
          handleCreateProject={() => handleCreateProject(() => setProjectModalVisible(false))} 
          handleLoadProject={(name) => { loadProject(name, allProjects); setProjectModalVisible(false); }} 
          handleDeleteProject={handleDeleteProject}
        />
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingTop: STATUS_BAR_HEIGHT },
  header: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  // Os dois lados com a mesma largura mantêm o logo centralizado
  headerSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  headerSideRight: { justifyContent: 'flex-end', paddingRight: space.xs },
  // Logo um pouco abaixo do centro do cabeçalho (só desloca o desenho, os pads não se movem)
  logo: { width: LOGO_WIDTH, height: LOGO_HEIGHT, resizeMode: 'contain', transform: [{ translateY: 14 }] },
  midiConfigRow: { height: MIDI_ROW_HEIGHT, alignItems: 'flex-end', paddingRight: space.lg },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  projectName: { ...type.title, marginBottom: space.sm, maxWidth: '90%', textAlign: 'center' },
  // Altura fixa para o layout não pular quando um controlador conecta/desconecta
  midiStatus: { ...type.caption, color: colors.textMuted, fontSize: 12, height: 18, marginBottom: 2, maxWidth: '80%', textAlign: 'center' },
  midiStatusWarning: { color: colors.warning },
  midiLearnBanner: { position: 'absolute', bottom: space.xxl + space.sm, left: space.lg, right: space.lg, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.warning, borderRadius: radius.md, paddingVertical: space.sm, paddingLeft: space.lg, paddingRight: space.xs, flexDirection: 'row', alignItems: 'center', elevation: 8 },
  midiLearnText: { ...type.label, fontSize: 15, flex: 1, marginRight: space.sm },
  midiLearnCancel: { minHeight: TOUCH_MIN, paddingHorizontal: space.md, justifyContent: 'center' },
  matrixWrapper: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    alignItems: 'flex-start'
  },
  leftPadsBlock: { 
    flexDirection: 'column' 
  },
  originalRow: { 
    flexDirection: 'row', 
    justifyContent: 'center' 
  },
  buttonRow: { 
    flexDirection: 'row', 
    marginTop: 20, 
    justifyContent: 'center', 
    width: '100%' 
  },
  saveButton: { width: BUTTON_WIDTH, height: BUTTON_HEIGHT, margin: space.sm, backgroundColor: colors.success, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md },
  editButton: { width: BUTTON_WIDTH, height: BUTTON_HEIGHT, margin: space.sm, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md },
  editButtonActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  stopButton: { width: BUTTON_WIDTH, height: BUTTON_HEIGHT, margin: space.sm, backgroundColor: colors.danger, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md },
  disabledButton: { opacity: 0.4 },
  buttonText: { color: colors.onColor, fontSize: BUTTON_FONT, fontWeight: '800', letterSpacing: 1 },
  menuButton: { width: TOUCH_MIN + 4, height: TOUCH_MIN + 4, alignItems: 'center', justifyContent: 'center' },
  projectNameEmpty: { color: colors.textMuted },
  midiBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, paddingHorizontal: space.sm + 2, borderRadius: radius.pill, backgroundColor: colors.successSoft, borderWidth: 1, borderColor: colors.success },
  midiBadgeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success, marginRight: 5 },
  midiBadgeText: { ...type.label, fontSize: 12, color: colors.success },
  midiLearnIcon: { marginRight: space.md },
  midiLearnCancelText: { ...type.label, fontSize: 15, color: colors.warning },
});
