import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, Modal,
  Vibration, Image, ScrollView, TextInput, Button
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import * as FileSystem from 'expo-file-system';

// --- Constantes para organização ---
const PAD_COUNT = 15;
const STORAGE_KEYS = {
  PROJECTS: '@SampleProjects_Monophonic_Final',
  CURRENT_PROJECT: '@CurrentProjectName_Monophonic_Final',
};

export default function App() {
  // --- Estados que controlam a UI ---
  const [pads, setPads] = useState(Array(PAD_COUNT).fill(null));
  const [padColors, setPadColors] = useState(Array(PAD_COUNT).fill('#222'));
  const [playingIndex, setPlayingIndex] = useState(null);
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [selectedPadIndex, setSelectedPadIndex] = useState(null);

  // --- Estados de gerenciamento de projetos ---
  const [isProjectModalVisible, setProjectModalVisible] = useState(false);
  const [allProjects, setAllProjects] = useState({});
  const [currentProjectName, setCurrentProjectName] = useState('');
  const [newProjectName, setNewProjectName] = useState('');

  // --- useRef para os objetos de som ---
  const soundsRef = useRef(Array(PAD_COUNT).fill(null));

  const colorOptions = [
    '#FF5733', '#FFC300', '#28B463', '#00BFFF', '#AF7AC5', '#F39C12', '#2ECC71', '#E74C3C',
    '#00C37D', '#B400FF', '#2F93F6', '#FF690D', '#9400D3', '#1F618D', '#FF4500', '#B7950B',
    '#6E2C00', '#4B0082', '#0E6655', '#800000', '#00FF00', '#F7DC6F', '#0000FF', '#0000CD',
    '#C0392B', '#008000', '#2980B9', '#F1C40F', '#C71585', '#D8BFD8', '#FFD700', '#FF0000',
    '#E67E22', '#95A5A6', '#FF1493', '#DC143C', '#FF00FF', '#ffffff', '#8B0000', '#7CFC00',
    '#483D8B',"#B0C4DE",'#006400',
  ];

  const stopAllAudio = useCallback(async () => {
    Vibration.vibrate(50);
    await Promise.all(soundsRef.current.map(sound => sound && sound.unloadAsync()));
    soundsRef.current = Array(PAD_COUNT).fill(null);
    setPlayingIndex(null);
  }, []);

  const loadProject = useCallback((projectName, projectsSource) => {
    stopAllAudio();
    const projectData = projectName ? projectsSource[projectName] : null;
    if (projectData) {
      setPads(projectData.pads || Array(PAD_COUNT).fill(null));
      setPadColors(projectData.padColors || Array(PAD_COUNT).fill('#222'));
      setCurrentProjectName(projectName);
      AsyncStorage.setItem(STORAGE_KEYS.CURRENT_PROJECT, projectName);
    } else {
      setPads(Array(PAD_COUNT).fill(null));
      setPadColors(Array(PAD_COUNT).fill('#222'));
      setCurrentProjectName('');
      AsyncStorage.setItem(STORAGE_KEYS.CURRENT_PROJECT, '');
    }
  }, [stopAllAudio]);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const savedProjectsData = await AsyncStorage.getItem(STORAGE_KEYS.PROJECTS);
        const projects = savedProjectsData ? JSON.parse(savedProjectsData) : {};
        setAllProjects(projects);
        let projectToLoad = await AsyncStorage.getItem(STORAGE_KEYS.CURRENT_PROJECT);
        if (!projectToLoad || !projects[projectToLoad]) {
          projectToLoad = Object.keys(projects)[0] || null;
        }
        loadProject(projectToLoad, projects);
      } catch (err) { console.error('Erro ao carregar dados iniciais:', err); }
    };
    loadInitialData();
    return () => {
      soundsRef.current.forEach(sound => sound && sound.unloadAsync());
    };
  }, [loadProject]);

  const saveChanges = useCallback(async () => {
    if (!currentProjectName) return Alert.alert("Nenhum projeto selecionado", "Crie ou carregue um projeto antes de salvar.");
    try {
      const updatedProjects = { ...allProjects, [currentProjectName]: { pads, padColors } };
      await AsyncStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(updatedProjects));
      setAllProjects(updatedProjects);
      Alert.alert("Sucesso", `Projeto "${currentProjectName}" salvo!`);
    } catch (error) { Alert.alert("Erro", "Não foi possível salvar as modificações."); }
  }, [currentProjectName, pads, padColors, allProjects]);

  const handleCreateProject = useCallback(async () => {
    const trimmedName = newProjectName.trim();
    if (!trimmedName) return Alert.alert("Erro", "O nome do projeto não pode ser vazio.");
    if (allProjects[trimmedName]) return Alert.alert("Erro", "Já existe um projeto com este nome.");
    const newProjectData = { pads: Array(PAD_COUNT).fill(null), padColors: Array(PAD_COUNT).fill('#222') };
    const updatedProjects = { ...allProjects, [trimmedName]: newProjectData };
    await AsyncStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(updatedProjects));
    setAllProjects(updatedProjects);
    setNewProjectName('');
    loadProject(trimmedName, updatedProjects);
    setProjectModalVisible(false);
    Alert.alert("Sucesso", `Projeto "${trimmedName}" criado e carregado!`);
  }, [allProjects, newProjectName, loadProject]);

  const handleDeleteProject = useCallback((projectName) => {
    Alert.alert("Confirmar Exclusão", `Tem certeza que deseja deletar o projeto "${projectName}"?`,
      [{ text: "Cancelar" }, {
        text: "Deletar", style: "destructive",
        onPress: async () => {
          const projectToDelete = allProjects[projectName];
          if (projectToDelete && projectToDelete.pads) {
            projectToDelete.pads.forEach(async (padUri) => {
              if (padUri && padUri.startsWith(FileSystem.documentDirectory)) {
                try { await FileSystem.deleteAsync(padUri); } catch (e) { console.error("Falha ao deletar arquivo de áudio:", e); }
              }
            });
          }
          const updatedProjects = { ...allProjects };
          delete updatedProjects[projectName];
          await AsyncStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(updatedProjects));
          setAllProjects(updatedProjects);
          if (currentProjectName === projectName) {
            const firstAvailable = Object.keys(updatedProjects)[0] || null;
            loadProject(firstAvailable, updatedProjects);
          }
        },
      },
      ]
    );
  }, [allProjects, currentProjectName, loadProject]);

  const handleLoadProject = useCallback((projectName) => {
    loadProject(projectName, allProjects);
    setProjectModalVisible(false);
  }, [allProjects, loadProject]);

  const selectAudio = useCallback(async (index) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const oldUri = pads[index];
      if (oldUri && oldUri.startsWith(FileSystem.documentDirectory)) {
        await FileSystem.deleteAsync(oldUri);
      }

      const asset = result.assets[0];
      const sourceUri = asset.uri;
      const fileExtension = asset.name.split('.').pop();
      const newFileName = `${Date.now()}_${index}.${fileExtension}`;
      const destinationUri = FileSystem.documentDirectory + newFileName;

      await FileSystem.copyAsync({ from: sourceUri, to: destinationUri });

      setPads(prev => { const updated = [...prev]; updated[index] = destinationUri; return updated; });
      setPadColors(prev => { const updated = [...prev]; updated[index] = '#5DADE2'; return updated; });
    } catch (error) {
      console.error("Erro ao selecionar áudio:", error);
      Alert.alert("Erro", "Não foi possível carregar o arquivo de áudio.");
    }
  }, [pads]);

  const playAudio = useCallback(async (index) => {
    if (!pads[index]) return;
    const lastPlayingIndex = playingIndex;
    if (lastPlayingIndex !== null && soundsRef.current[lastPlayingIndex]) {
      try { await soundsRef.current[lastPlayingIndex].unloadAsync(); } catch (e) { /* Ignorar */ }
      soundsRef.current[lastPlayingIndex] = null;
    }
    if (lastPlayingIndex === index) {
      setPlayingIndex(null);
      return;
    }
    try {
      const { sound } = await Audio.Sound.createAsync({ uri: pads[index] });
      soundsRef.current[index] = sound;
      setPlayingIndex(index);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          setPlayingIndex(null);
          soundsRef.current[index] = null;
          sound.unloadAsync();
        }
      });
      await sound.playAsync();
    } catch (error) {
      console.error("Erro ao reproduzir áudio:", error);
      Alert.alert("Erro de Áudio", "Não foi possível reproduzir este arquivo.");
      setPlayingIndex(null);
    }
  }, [pads, playingIndex]);

  const removeAudio = useCallback(async (index) => {
    const padUriToDelete = pads[index];
    if (playingIndex === index && soundsRef.current[index]) {
      await soundsRef.current[index].unloadAsync();
      soundsRef.current[index] = null;
      setPlayingIndex(null);
    }
    setPads(prev => { const updated = [...prev]; updated[index] = null; return updated; });
    setPadColors(prev => { const updated = [...prev]; updated[index] = '#222'; return updated; });

    if (padUriToDelete && padUriToDelete.startsWith(FileSystem.documentDirectory)) {
      try { await FileSystem.deleteAsync(padUriToDelete); } catch (error) { console.error('Erro ao deletar arquivo:', error); }
    }
  }, [playingIndex, pads]);

  const openColorPicker = useCallback((index) => {
    setSelectedPadIndex(index);
    setColorPickerVisible(true);
  }, []);

  const applyColor = useCallback((color) => {
    if (selectedPadIndex === null) return;
    setPadColors(prev => { const updated = [...prev]; updated[selectedPadIndex] = color; return updated; });
    setColorPickerVisible(false);
  }, [selectedPadIndex]);

  const darkenColor = (color) => {
    if (!color || !color.startsWith('#') || color.length !== 7) return color;
    const num = parseInt(color.slice(1), 16);
    const r = Math.max(0, ((num >> 16) & 255) - 60);
    const g = Math.max(0, ((num >> 8) & 255) - 60);
    const b = Math.max(0, (num & 255) - 60);
    return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" backgroundColor="#FF007F" />
      <TouchableOpacity style={styles.menuButton} onPress={() => setProjectModalVisible(true)}>
        <Text style={styles.menuHamburger}>☰</Text>
      </TouchableOpacity>
      <Image source={require('./assets/Logo.png')} style={styles.logo} />
      <Text style={styles.projectName}>
        {currentProjectName || 'Nenhum projeto aberto'}
      </Text>
      <View style={styles.padContainer}>
        {pads.map((pad, index) => {
          const isPlaying = index === playingIndex;
          const bgColor = isPlaying ? darkenColor(padColors[index]) : padColors[index];
          return (
            <TouchableOpacity key={index} style={[styles.pad, { backgroundColor: bgColor }]}
              onPress={() => (pad ? playAudio(index) : selectAudio(index))}
              onLongPress={() => {
                if (!pad) return;
                Alert.alert('Opções do Pad', 'Escolha uma ação:', [
                  { text: 'Cancelar' },
                  { text: '🎨 Selecionar Cor', onPress: () => openColorPicker(index) },
                  { text: '🗑 Remover Música', onPress: () => removeAudio(index), style: 'destructive' },
                ], { cancelable: true });
              }}>
              <Text style={styles.padText}>{pad ? '🎵' : '+'}</Text>
              <Text style={styles.padNumber}>{index + 1}</Text>
            </TouchableOpacity>
          );
        })}
        <View style={styles.buttonRow}>
          <TouchableOpacity style={[styles.saveButton, !currentProjectName && styles.disabledButton]} onPress={saveChanges} disabled={!currentProjectName}>
            <Text style={styles.buttonText}>SALVAR</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.stopButton} onPress={stopAllAudio}>
            <Text style={styles.buttonText}>STOP</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={colorPickerVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.colorPicker}>
            <Text style={styles.modalTitle}>Escolha uma Cor</Text>
            <View style={styles.colorGrid}>
              {colorOptions.map((color, idx) => (<TouchableOpacity key={idx} style={[styles.colorOption, { backgroundColor: color }]} onPress={() => applyColor(color)} />))}
            </View>
            <TouchableOpacity onPress={() => setColorPickerVisible(false)}>
              <Text style={styles.cancelButton}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={isProjectModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.projectModalContent}>
            <Text style={styles.modalTitle}>Gerenciar Projetos</Text>
            {Object.keys(allProjects).length === 0 && (<Text style={styles.noProjectsText}>Nenhum projeto salvo. Crie um novo abaixo.</Text>)}
            <ScrollView style={styles.projectList}>
              {Object.keys(allProjects).map(name => (
                <View key={name} style={styles.projectItem}>
                  <Text style={styles.projectItemText}>{name}</Text>
                  <View style={styles.projectItemButtons}>
                    <TouchableOpacity style={styles.loadButton} onPress={() => handleLoadProject(name)}><Text style={styles.projectButtonText}>Carregar</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteProject(name)}><Text style={styles.projectButtonText}>Deletar</Text></TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={styles.createProjectSection}>
              <TextInput style={styles.input} placeholder="Nome do Novo Projeto" placeholderTextColor="#999" value={newProjectName} onChangeText={setNewProjectName} />
              <Button title="Criar Novo Projeto" onPress={handleCreateProject} color="#28B463" />
            </View>
            <TouchableOpacity style={styles.modalCloseButton} onPress={() => setProjectModalVisible(false)}>
              <Text style={styles.modalCloseButtonText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  // Layout principal
  container: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 180,
    height: 180,
    resizeMode: 'contain',
    marginBottom: 10,
  },
  projectName: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  padContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  pad: {
    width: 75,
    height: 85,
    margin: 8,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  padText: {
    fontSize: 20,
    color: '#fff',
  },
  buttonRow: {
    flexDirection: 'row',
    marginTop: 15,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  saveButton: {
    width: 110,
    height: 60,
    margin: 8,
    backgroundColor: '#28B463',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  stopButton: {
    width: 110,
    height: 60,
    margin: 8,
    backgroundColor: 'red',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  disabledButton: {
    backgroundColor: '#596c60',
  },
  menuButton: {
    position: 'absolute',
    top: 40,
    left: 10,
    padding: 10,
    zIndex: 10,
  },
  menuHamburger: {
    fontSize: 30,
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#000000bb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
    color: '#fff',
    textAlign: 'center',
  },
  // Este estilo agora é usado APENAS pelo botão "Cancelar" do color picker
  cancelButton: {
    marginTop: 20,
    color: '#007BFF',
    fontSize: 16,
    padding: 10, // Adicionei um padding para facilitar o toque nele também
  },
  colorPicker: {
    backgroundColor: '#333',
    padding: 20,
    borderRadius: 10,
    alignItems: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  colorOption: {
    width: 35,
    height: 35,
    margin: 5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#555',
  },
  projectModalContent: {
    backgroundColor: '#2c2c2c',
    padding: 20,
    borderRadius: 10,
    width: '90%',
    maxHeight: '80%',
  },
  projectList: {
    maxHeight: '50%',
    marginBottom: 20,
  },
  noProjectsText: {
    color: '#ccc',
    marginBottom: 10,
    textAlign: 'center',
  },
  projectItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#444',
  },
  projectItemText: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  projectItemButtons: {
    flexDirection: 'row',
  },
  loadButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  deleteButton: {
    backgroundColor: '#E74C3C',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 5,
  },
  projectButtonText: {
    color: '#fff',
    fontSize: 12,
  },
  createProjectSection: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#444',
    paddingTop: 15,
  },
  input: {
    backgroundColor: '#555',
    color: '#fff',
    padding: 10,
    borderRadius: 5,
    marginBottom: 10,
  },
  padNumber: {
    position: 'absolute',
    bottom: 4,
    right: 6,
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    opacity: 0.8,
  },

  // <<< MODIFICAÇÃO 2 DE 2: Novos estilos para o botão "Fechar", garantindo que ele não ocupe a tela toda.
  modalCloseButton: {
    marginTop: 20,
    alignSelf: 'center', // A propriedade mais importante: centraliza o botão e ajusta sua largura ao conteúdo.
    paddingVertical: 10,
    paddingHorizontal: 25,
    borderRadius: 8,
    backgroundColor: '#E74C3C' // Adicionei um fundo sutil para definir melhor a área de clique
  },
  modalCloseButtonText: {
    color: '#ffff', // Cor do texto
    fontSize: 16,
    fontWeight: 'bold',
  },
});

