import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { StorageService } from '../services/storage';
import { PAD_COUNT } from '../constants/metrics';
import { useStore } from '../services/store';

export function useProjects(stopAllAudio) {
  const pads = useStore((state) => state.pads);
  const padColors = useStore((state) => state.padColors);
  const faderYPosition = useStore((state) => state.faderYPosition); // Puxa a posição atual
  
  const setPads = useStore((state) => state.setPads);
  const setPadColors = useStore((state) => state.setPadColors);
  const setFaderYPosition = useStore((state) => state.setFaderYPosition); // Permite mudar a posição
  const currentProjectName = useStore((state) => state.currentProjectName);
  const setCurrentProjectName = useStore((state) => state.setCurrentProjectName);

  const [allProjects, setAllProjects] = useState({});
  const [newProjectName, setNewProjectName] = useState('');

  const loadProject = useCallback(async (projectName, projectsSource) => {
    stopAllAudio();
    const data = projectName ? projectsSource[projectName] : null;
    
    setPads(data?.pads || Array(PAD_COUNT).fill(null));
    setPadColors(data?.padColors || Array(PAD_COUNT).fill('#222'));
    
    // CARREGA A POSIÇÃO ONDE O FADER ESTAVA (ou 0 se for projeto novo)
    setFaderYPosition(data?.faderYPosition ?? 0);
    
    setCurrentProjectName(projectName || '');
    
    const all = await StorageService.getProjects();
    await StorageService.saveProjects({ ...all, '@CurrentProjectName': projectName || '' });
  }, [stopAllAudio, setPads, setPadColors, setFaderYPosition, setCurrentProjectName]);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const projects = await StorageService.getProjects();
        const currentName = projects['@CurrentProjectName'];
        
        const cleanProjects = { ...projects };
        delete cleanProjects['@CurrentProjectName'];
        
        setAllProjects(cleanProjects);
        
        let projectToLoad = currentName;
        if (!projectToLoad || !cleanProjects[projectToLoad]) projectToLoad = Object.keys(cleanProjects)[0] || null;
        loadProject(projectToLoad, cleanProjects);
      } catch (err) { console.error('Erro:', err); }
    };
    loadInitialData();
  }, [loadProject]);

  const saveChanges = useCallback(async () => {
    if (!currentProjectName) return Alert.alert("Atenção", "Crie ou carregue um projeto antes de salvar.");
    try {
      // SALVA A POSIÇÃO JUNTO COM O PROJETO
      const updatedProjects = { 
        ...allProjects, 
        [currentProjectName]: { pads, padColors, faderYPosition } 
      };
      await StorageService.saveProjects({ ...updatedProjects, '@CurrentProjectName': currentProjectName });
      setAllProjects(updatedProjects);
      Alert.alert("Sucesso", "Projeto salvo!");
    } catch (error) { Alert.alert("Erro", "Falha ao salvar."); }
  }, [currentProjectName, pads, padColors, faderYPosition, allProjects]);

  const handleCreateProject = useCallback(async (closeModalCallback) => {
    const trimmedName = newProjectName.trim();
    if (!trimmedName) return Alert.alert("Erro", "O nome não pode ser vazio.");
    if (allProjects[trimmedName]) return Alert.alert("Erro", "Já existe um projeto com este nome.");
    
    // Fader começa no 0 quando cria projeto novo
    const newProjectData = { 
      pads: Array(PAD_COUNT).fill(null), 
      padColors: Array(PAD_COUNT).fill('#222'),
      faderYPosition: 0 
    };
    const updated = { ...allProjects, [trimmedName]: newProjectData };
    
    await StorageService.saveProjects({ ...updated, '@CurrentProjectName': trimmedName });
    setAllProjects(updated);
    setNewProjectName('');
    loadProject(trimmedName, updated);
    if(closeModalCallback) closeModalCallback();
  }, [allProjects, newProjectName, loadProject]);

  const handleDeleteProject = useCallback((projectName) => {
    Alert.alert("Excluir Projeto", `Tem certeza que deseja deletar "${projectName}"?`, [
      { text: "Cancelar" },
      { text: "Deletar", style: "destructive", onPress: async () => {
          const projectToDelete = allProjects[projectName];
          if (projectToDelete?.pads) projectToDelete.pads.forEach(uri => StorageService.deleteFile(uri));
          
          const updated = { ...allProjects };
          delete updated[projectName];
          
          // Só troca o projeto aberto se o projeto excluído for o atual
          const isDeletingCurrent = currentProjectName === projectName;
          const nextProject = isDeletingCurrent ? (Object.keys(updated)[0] || null) : currentProjectName;
          await StorageService.saveProjects({ ...updated, '@CurrentProjectName': nextProject || '' });
          setAllProjects(updated);

          if (isDeletingCurrent) loadProject(nextProject, updated);
        }
      }
    ]);
  }, [allProjects, currentProjectName, loadProject]);

  return {
    allProjects, newProjectName, setNewProjectName,
    saveChanges, handleCreateProject, handleDeleteProject, loadProject
  };
}