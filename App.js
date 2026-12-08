import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Image, Vibration } from 'react-native';
import SilentTouchable from './src/components/SilentTouchable';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as DocumentPicker from 'expo-document-picker';
import { StatusBar } from 'expo-status-bar';

// Componentes Modularizados
import Pad from './src/components/Pad';
import MasterMixer from './src/components/MasterMixer';
import ColorPickerModal from './src/components/ColorPickerModal';
import ProjectModal from './src/components/ProjectModal';
import PadMenuModal from './src/components/PadMenuModal';
import FootswitchModal from './src/components/FootswitchModal';
import SlideToggle from './src/components/SlideToggle';

// Hooks e Store
import { useAudioEngine } from './src/hooks/useAudioEngine';
import { useProjects } from './src/hooks/useProjects';
import { useMidi } from './src/hooks/useMidi';
import { useBluetoothMidi } from './src/hooks/useBluetoothMidi';
import { useStore } from './src/services/store';
import { StorageService } from './src/services/storage';
import { assignKeyToPad, unassignKey, getPadForKey, getTriggerKey, describePadMapping } from './src/constants/midi';
import { DEFAULT_FOOTSWITCH_CONFIG, detectPedalboard, normalizeFootswitchConfig } from './src/constants/footswitch';
import { STATUS_BAR_HEIGHT, HEADER_HEIGHT, MIDI_ROW_HEIGHT, LOGO_WIDTH, LOGO_HEIGHT, BUTTON_WIDTH, BUTTON_HEIGHT, BUTTON_FONT } from './src/constants/layout';

export default function App() {
  // O único estado que sobrou no App.js são os modais visuais da interface
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [selectedPadIndex, setSelectedPadIndex] = useState(null);
  const [isProjectModalVisible, setProjectModalVisible] = useState(false);
  // Modo edição: tocar num pad abre o menu em vez de tocar o som
  const [isEditMode, setEditMode] = useState(false);
  const isEditModeRef = useRef(false);
  isEditModeRef.current = isEditMode;
  // Pad com o menu de opções aberto (null = fechado)
  const [padMenuIndex, setPadMenuIndex] = useState(null);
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

  // Inicializando nossos "Motores"
  const { handleVolumeChange, stopAllAudio, stopAllSounds, playAudio, selectAudio, removeAudio } = useAudioEngine();
  // Ao abrir projeto (inclusive na inicialização) para tudo sem vibrar; só o botão STOP vibra
  const { allProjects, newProjectName, setNewProjectName, saveChanges, handleCreateProject, handleDeleteProject, loadProject } = useProjects(stopAllSounds);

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
        <StatusBar style="light" backgroundColor="#000" />
        
        {/* Cabeçalho: menu, logo e chave MIDI na mesma linha (no fluxo da tela, nada fica por cima) */}
        <View style={styles.header}>
          <View style={styles.headerSide}>
            <SilentTouchable style={styles.menuButton} onPress={() => setProjectModalVisible(true)}>
              <Text style={styles.menuHamburger}>☰</Text>
            </SilentTouchable>
          </View>
          <Image source={require('./assets/logo-header.png')} style={styles.logo} />
          <View style={[styles.headerSide, styles.headerSideRight]}>
            {midiSupported && (
              <View style={styles.midiToggleRow}>
                <Text style={styles.midiToggleText}>MIDI</Text>
                <SlideToggle value={isMidiEnabled} onValueChange={toggleMidi} />
              </View>
            )}
          </View>
        </View>

        {/* Linha do atalho de configuração, logo abaixo da chave; o espaço fica reservado para os pads
            não pularem quando o MIDI liga/desliga */}
        {midiSupported && (
          <View style={styles.midiConfigRow}>
            {midiActive && (
              <SilentTouchable style={styles.midiConfigButton} onPress={() => setFootswitchModalVisible(true)}>
                <Text style={styles.midiConfigText}>⚙  MIDI CONFIG</Text>
              </SilentTouchable>
            )}
          </View>
        )}

        <View style={styles.content}>
        <Text style={styles.projectName} numberOfLines={1}>{currentProjectName || 'Nenhum projeto aberto'}</Text>
        <Text style={[styles.midiStatus, bluetoothMidi.reconnecting && styles.midiStatusWarning]} numberOfLines={1}>
          {!midiActive
            ? ' '
            : bluetoothMidi.reconnecting
              ? `Reconectando ${bluetoothMidi.saved?.name || 'pedaleira'}…`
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

          <SilentTouchable style={styles.stopButton} onPress={stopAllAudio}>
            <Text style={styles.buttonText}>STOP</Text>
          </SilentTouchable>
        </View>
        </View>

        {midiLearnPadIndex !== null && (
          <View style={styles.midiLearnBanner}>
            <Text style={styles.midiLearnText}>
              Pise no pedal (ou toque uma nota) para o pad {midiLearnPadIndex + 1}
            </Text>
            <SilentTouchable onPress={() => setMidiLearnPadIndex(null)}>
              <Text style={styles.midiLearnCancel}>Cancelar</Text>
            </SilentTouchable>
          </View>
        )}

        {/* Modais */}
        <PadMenuModal
          padIndex={padMenuIndex}
          midiNote={padMenuIndex !== null ? describePadMapping(midiMap, footswitch.keys.slice(0, footswitch.count), padMenuIndex) : null}
          midiSupported={midiActive}
          onClose={closePadMenu}
          onSelectColor={() => { setSelectedPadIndex(padMenuIndex); closePadMenu(); setColorPickerVisible(true); }}
          onMidiLearn={() => { setMidiLearnPadIndex(padMenuIndex); closePadMenu(); }}
          onRemove={() => { removeAudio(padMenuIndex); closePadMenu(); }}
        />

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
  container: { 
    flex: 1, 
    backgroundColor: '#000', 
    paddingTop: STATUS_BAR_HEIGHT,
  },
  header: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  // Os dois lados com a mesma largura mantêm o logo centralizado
  headerSide: {
    flex: 1,
    alignItems: 'flex-start',
  },
  headerSideRight: {
    alignItems: 'flex-end',
    paddingRight: 5,
  },
  logo: { 
    width: LOGO_WIDTH, 
    height: LOGO_HEIGHT, 
    resizeMode: 'contain', 
  },
  midiConfigRow: {
    height: MIDI_ROW_HEIGHT,
    alignItems: 'flex-end',
    paddingRight: 15,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  projectName: { 
    color: 'white', 
    fontSize: 18, 
    fontWeight: 'bold',
    marginBottom: 8,
    maxWidth: '90%',
    textAlign: 'center'
  },
  // Altura fixa para o layout não pular quando um controlador conecta/desconecta
  midiStatus: {
    color: '#888',
    fontSize: 12,
    height: 18,
    marginBottom: 2,
    maxWidth: '80%',
    textAlign: 'center'
  },
  midiStatusWarning: {
    color: '#F39C12'
  },
  midiLearnBanner: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: '#F39C12',
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  midiLearnText: {
    color: '#000',
    fontWeight: 'bold',
    flex: 1,
    marginRight: 10
  },
  midiLearnCancel: {
    color: '#000',
    textDecorationLine: 'underline'
  },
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
  saveButton: {
    width: BUTTON_WIDTH,
    height: BUTTON_HEIGHT, 
    margin: 8, 
    backgroundColor: '#28B463', 
    justifyContent: 'center', 
    alignItems: 'center', 
    borderRadius: 10 
  },
  editButton: {
    width: BUTTON_WIDTH,
    height: BUTTON_HEIGHT,
    margin: 8,
    backgroundColor: '#555',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10
  },
  editButtonActive: {
    backgroundColor: '#F39C12'
  },
  stopButton: {
    width: BUTTON_WIDTH,
    height: BUTTON_HEIGHT, 
    margin: 8, 
    backgroundColor: 'red', 
    justifyContent: 'center', 
    alignItems: 'center', 
    borderRadius: 10 
  },
  disabledButton: { 
    backgroundColor: '#596c60' 
  },
  buttonText: { 
    color: '#fff', 
    fontSize: BUTTON_FONT, 
    fontWeight: 'bold' 
  },
  menuButton: { 
    padding: 10, 
  },
  midiToggleRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  midiToggleText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
    marginRight: 8
  },
  midiConfigButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#333'
  },
  midiConfigText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold'
  },
  menuHamburger: {
    fontSize: 30, 
    color: '#fff' 
  }
});