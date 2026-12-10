import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { StorageService } from '../services/storage';
import { PAD_COUNT } from '../constants/metrics';
import { useStore } from '../services/store';
import { masterDbFromProject } from '../constants/fader';
import { padGainsFromProject } from '../constants/padGain';

// Chave especial guardada junto com os projetos (não pode ser usada como nome de projeto)
const CURRENT_PROJECT_KEY = '@CurrentProjectName';

// Projetos antigos podem ter outra quantidade de pads (ex.: 15) ou listas incompletas:
// ajusta sempre para PAD_COUNT posições
const fitToPadCount = (list, fill) =>
  Array.from({ length: PAD_COUNT }, (_, i) => (Array.isArray(list) && list[i] != null ? list[i] : fill));

export function useProjects(stopAllAudio) {
  const pads = useStore((state) => state.pads);
  const padColors = useStore((state) => state.padColors);
  const padGains = useStore((state) => state.padGains);
  const setPadGains = useStore((state) => state.setPadGains);
  const masterDb = useStore((state) => state.masterDb);
  
  const setPads = useStore((state) => state.setPads);
  const setPadColors = useStore((state) => state.setPadColors);
  const setMasterDb = useStore((state) => state.setMasterDb);
  const midiMap = useStore((state) => state.midiMap);
  const silence = useStore((state) => state.silence);
  const setSilence = useStore((state) => state.setSilence);
  const setMidiMap = useStore((state) => state.setMidiMap);
  const currentProjectName = useStore((state) => state.currentProjectName);
  const setCurrentProjectName = useStore((state) => state.setCurrentProjectName);

  const [allProjects, setAllProjects] = useState({});
  const [newProjectName, setNewProjectName] = useState('');

  const loadProject = useCallback(async (projectName, projectsSource) => {
    stopAllAudio();
    const data = projectName ? projectsSource[projectName] : null;
    
    setPads(fitToPadCount(data?.pads, null));
    setPadColors(fitToPadCount(data?.padColors, '#222'));
    setPadGains(padGainsFromProject(data));
    
    // CARREGA A POSIÇÃO ONDE O FADER ESTAVA (ou 0 se for projeto novo)
    setMasterDb(masterDbFromProject(data));
    setMidiMap(data?.midiMap || {});
    // Só silencia se o projeto tiver a opção marcada (desligada por padrão; projetos antigos não têm)
    setSilence(data?.silence === true);

    setCurrentProjectName(projectName || '');

    const all = await StorageService.getProjects();
    await StorageService.saveProjects({ ...all, [CURRENT_PROJECT_KEY]: projectName || '' });
  }, [stopAllAudio, setPads, setPadColors, setPadGains, setMasterDb, setMidiMap, setSilence, setCurrentProjectName]);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const projects = await StorageService.getProjects();
        const currentName = projects[CURRENT_PROJECT_KEY];
        
        const cleanProjects = { ...projects };
        delete cleanProjects[CURRENT_PROJECT_KEY];
        
        setAllProjects(cleanProjects);
        
        let projectToLoad = currentName;
        if (!projectToLoad || !cleanProjects[projectToLoad]) projectToLoad = Object.keys(cleanProjects)[0] || null;
        await loadProject(projectToLoad, cleanProjects);

        // Apaga samples que ficaram sem uso (trocados/removidos e não salvos, ou de versões antigas)
        StorageService.cleanupOrphanFiles(cleanProjects, () => useStore.getState().pads)
          .catch((err) => console.warn('Falha ao limpar arquivos sem uso:', err?.message));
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
        [currentProjectName]: { pads, padColors, padGains, masterDb, midiMap, silence }
      };
      await StorageService.saveProjects({ ...updatedProjects, [CURRENT_PROJECT_KEY]: currentProjectName });
      setAllProjects(updatedProjects);
      Alert.alert("Sucesso", "Projeto salvo!");
    } catch (error) { Alert.alert("Erro", "Falha ao salvar."); }
  }, [currentProjectName, pads, padColors, padGains, masterDb, midiMap, silence, allProjects]);

  // "Silenciar" do projeto: muda na hora e já fica salvo (só essa opção; o resto continua pelo SALVAR)
  const saveProjectSilence = useCallback(async (enabled) => {
    setSilence(enabled);
    if (!currentProjectName || !allProjects[currentProjectName]) return;
    const updatedProjects = { ...allProjects, [currentProjectName]: { ...allProjects[currentProjectName], silence: enabled } };
    setAllProjects(updatedProjects);
    try {
      await StorageService.saveProjects({ ...updatedProjects, [CURRENT_PROJECT_KEY]: currentProjectName });
    } catch (error) { Alert.alert("Erro", "Falha ao salvar a opção no projeto."); }
  }, [currentProjectName, allProjects, setSilence]);

  const handleCreateProject = useCallback(async (closeModalCallback) => {
    const trimmedName = newProjectName.trim();
    if (!trimmedName) return Alert.alert("Erro", "O nome não pode ser vazio.");
    if (trimmedName === CURRENT_PROJECT_KEY) return Alert.alert("Erro", "Este nome é reservado. Escolha outro.");
    if (Object.prototype.hasOwnProperty.call(allProjects, trimmedName)) return Alert.alert("Erro", "Já existe um projeto com este nome.");
    
    // Fader começa no 0 quando cria projeto novo
    const newProjectData = { 
      pads: Array(PAD_COUNT).fill(null), 
      padColors: Array(PAD_COUNT).fill('#222'),
      padGains: Array(PAD_COUNT).fill(0),
      masterDb: 0,
      midiMap: {},
      silence: false
    };
    const updated = { ...allProjects, [trimmedName]: newProjectData };
    
    try {
      await StorageService.saveProjects({ ...updated, [CURRENT_PROJECT_KEY]: trimmedName });
    } catch (error) { return Alert.alert("Erro", "Falha ao criar o projeto."); }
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
          
          const updated = { ...allProjects };
          delete updated[projectName];
          
          // Só troca o projeto aberto se o projeto excluído for o atual
          const isDeletingCurrent = currentProjectName === projectName;
          const nextProject = isDeletingCurrent ? (Object.keys(updated)[0] || null) : currentProjectName;
          try {
            await StorageService.saveProjects({ ...updated, [CURRENT_PROJECT_KEY]: nextProject || '' });
          } catch (error) { return Alert.alert("Erro", "Falha ao deletar o projeto."); }
          setAllProjects(updated);

          // Só apaga os arquivos depois que a exclusão foi salva (se falhar, o projeto continua íntegro)
          if (projectToDelete?.pads) projectToDelete.pads.forEach(uri => StorageService.deleteFile(uri));

          if (isDeletingCurrent) loadProject(nextProject, updated);
        }
      }
    ]);
  }, [allProjects, currentProjectName, loadProject]);

  return {
    allProjects, newProjectName, setNewProjectName,
    saveChanges, saveProjectSilence, handleCreateProject, handleDeleteProject, loadProject
  };
}
