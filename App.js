import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Image } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as DocumentPicker from 'expo-document-picker';
import { StatusBar } from 'expo-status-bar';

// Componentes Modularizados
import Pad from './src/components/Pad';
import MasterMixer from './src/components/MasterMixer';
import ColorPickerModal from './src/components/ColorPickerModal';
import ProjectModal from './src/components/ProjectModal';

// Hooks e Store
import { useAudioEngine } from './src/hooks/useAudioEngine';
import { useProjects } from './src/hooks/useProjects';
import { useStore } from './src/services/store';

export default function App() {
  // O único estado que sobrou no App.js são os modais visuais da interface
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [selectedPadIndex, setSelectedPadIndex] = useState(null);
  const [isProjectModalVisible, setProjectModalVisible] = useState(false);
  // Modo edição: tocar num pad abre o menu em vez de tocar o som
  const [isEditMode, setEditMode] = useState(false);

  // Buscando Nomes e Funções Globais da nossa Loja Zustand
  const currentProjectName = useStore((state) => state.currentProjectName);
  const pads = useStore((state) => state.pads);

  // Inicializando nossos "Motores"
  const { handleVolumeChange, stopAllAudio, playAudio, selectAudio, removeAudio } = useAudioEngine();
  const { allProjects, newProjectName, setNewProjectName, saveChanges, handleCreateProject, handleDeleteProject, loadProject } = useProjects(stopAllAudio);

  // Interações de UI
  const openPadMenu = useCallback((idx) => {
    Alert.alert('Opções do Pad', 'Escolha uma ação:', [
      { text: 'Cancelar' },
      { text: '🎨 Selecionar Cor', onPress: () => { setSelectedPadIndex(idx); setColorPickerVisible(true); } },
      { text: '🗑 Remover Música', onPress: () => removeAudio(idx), style: 'destructive' },
    ], { cancelable: true });
  }, [removeAudio]);

  const handlePadPress = useCallback(async (idx) => {
    if (pads[idx]) {
      if (isEditMode) openPadMenu(idx);
      else playAudio(idx);
    } else {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      selectAudio(result, idx);
    }
  }, [pads, isEditMode, openPadMenu, playAudio, selectAudio]);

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
        
        <TouchableOpacity style={styles.menuButton} onPress={() => setProjectModalVisible(true)}>
          <Text style={styles.menuHamburger}>☰</Text>
        </TouchableOpacity>
        
        <Image source={require('./assets/Logo.png')} style={styles.logo} />
        <Text style={styles.projectName}>{currentProjectName || 'Nenhum projeto aberto'}</Text>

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
                    />
                  );
                })}
              </View>
            ))}
          </View>
          
          <MasterMixer onVolumeChange={handleVolumeChange} />
        </View>

        <View style={styles.buttonRow}>
          <TouchableOpacity 
            style={[styles.saveButton, !currentProjectName && styles.disabledButton]} 
            onPress={saveChanges} 
            disabled={!currentProjectName}
          >
            <Text style={styles.buttonText}>SALVAR</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.editButton, isEditMode && styles.editButtonActive]}
            onPress={() => setEditMode(prev => !prev)}
          >
            <Text style={styles.buttonText}>{isEditMode ? 'PRONTO' : 'EDITAR'}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.stopButton} onPress={stopAllAudio}>
            <Text style={styles.buttonText}>STOP</Text>
          </TouchableOpacity>
        </View>

        {/* Modais */}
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
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  logo: { 
    width: 150, 
    height: 150, 
    resizeMode: 'contain', 
    marginTop: -50, 
    marginBottom: 5 
  },
  projectName: { 
    color: 'white', 
    fontSize: 18, 
    fontWeight: 'bold', 
    marginBottom: 30, 
    textAlign: 'center' 
  },
  matrixWrapper: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    alignItems: 'flex-start', 
    marginTop: -20 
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
    marginTop: 30, 
    justifyContent: 'center', 
    width: '100%' 
  },
  saveButton: {
    width: 100,
    height: 60, 
    margin: 8, 
    backgroundColor: '#28B463', 
    justifyContent: 'center', 
    alignItems: 'center', 
    borderRadius: 10 
  },
  editButton: {
    width: 100,
    height: 60,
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
    width: 100,
    height: 60, 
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
    fontSize: 14, 
    fontWeight: 'bold' 
  },
  menuButton: { 
    position: 'absolute', 
    top: 40, 
    left: 10, 
    padding: 10, 
    zIndex: 10 
  },
  menuHamburger: { 
    fontSize: 30, 
    color: '#fff' 
  }
});