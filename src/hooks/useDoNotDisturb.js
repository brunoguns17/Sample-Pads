import { useState, useEffect, useCallback, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { getDndState, setDndAuto, applyDnd, openDndSettings, isAvailable } from '../../modules/sample-audio';
import { useStore } from '../services/store';

/**
 * "Não perturbe" automático (feito no módulo nativo): com o app aberto ou tocando, ligações,
 * notificações, alarmes e sons do sistema não saem no P.A.; ao sair do app volta como estava.
 * Vale só com um projeto aberto que tenha a opção "Silenciar" marcada (salva no projeto).
 * saveSilence(enabled) = grava a opção no projeto aberto (useProjects).
 */
export function useDoNotDisturb(saveSilence) {
  const silence = useStore((state) => state.silence);
  const projectName = useStore((state) => state.currentProjectName);
  const [state, setState] = useState(() => getDndState());
  // Pedido de permissão: no máximo uma vez por abertura do app
  const askedRef = useRef(false);
  const wanted = !!projectName && silence;

  const refresh = useCallback(() => {
    const next = getDndState();
    setState(next);
    return next;
  }, []);

  const requestAccess = useCallback(() => {
    if (!isAvailable) return;
    Alert.alert(
      'Permitir "Não perturbe"',
      'Na próxima tela, ative a permissão para o Sample Pads e volte ao app.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Abrir', onPress: openDndSettings },
      ]
    );
  }, []);

  // Projeto aberto (ou a opção dele) mudou: liga/desliga o modo automático no nativo
  useEffect(() => {
    if (!isAvailable) return;
    const next = setDndAuto(wanted);
    setState(next);
    if (wanted && !next.canChange && !askedRef.current) {
      askedRef.current = true;
      Alert.alert(
        'Silenciar ligações e notificações',
        'Este projeto silencia ligações, notificações e alarmes enquanto o app estiver aberto, para nada tocar no P.A. Para isso, permita o app controlar o "Não perturbe".',
        [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Permitir', onPress: openDndSettings },
        ]
      );
    }
  }, [wanted]);

  // Volta ao app (das configurações, por exemplo): aplica de novo e atualiza a tela
  useEffect(() => {
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active' && isAvailable) setState(applyDnd());
    });
    return () => sub.remove();
  }, []);

  /** Marca/desmarca "Silenciar" no projeto aberto. */
  const setSilence = useCallback((enabled) => {
    saveSilence(enabled);
    if (enabled && isAvailable && !getDndState().canChange) requestAccess();
  }, [saveSilence, requestAccess]);

  return { ...state, silence, hasProject: !!projectName, setSilence, requestAccess, refresh };
}
