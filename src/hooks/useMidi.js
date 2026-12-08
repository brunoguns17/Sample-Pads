import { useEffect, useRef, useState } from 'react';
import {
  isMidiSupported,
  getMidiDevices,
  openMidiDevice,
  closeMidiDevice,
  addMidiMessageListener,
  addMidiDevicesListener,
} from '../../modules/sample-midi';

// Controladores sendo abertos agora. Evita abrir o mesmo duas vezes (ex.: aviso de conexão chegando
// durante a abertura): cada abertura extra duplica as notas e, no modo monofônico, a nota repetida
// para o som que a primeira acabou de começar.
const openingIds = new Set();

/**
 * Com enabled = true, conecta automaticamente todo controlador MIDI disponível (inclusive os
 * plugados depois) e chama onMessage a cada mensagem recebida. Com enabled = false, desconecta
 * tudo e ignora o MIDI. Retorna os dispositivos conectados.
 */
export function useMidi(onMessage, enabled) {
  const [devices, setDevices] = useState([]);

  // Sempre chama a versão mais recente do callback, sem reinscrever o listener
  const onMessageRef = useRef(onMessage);
  useEffect(() => { onMessageRef.current = onMessage; });

  useEffect(() => {
    if (!enabled || !isMidiSupported()) {
      setDevices([]);
      return undefined;
    }
    let active = true;

    const connectAll = async (list) => {
      for (const device of list) {
        if (device.outputPortCount > 0 && !device.isOpen && !openingIds.has(device.id)) {
          openingIds.add(device.id);
          try {
            await openMidiDevice(device.id);
          } catch (error) {
            console.warn(`MIDI: falha ao conectar "${device.name}":`, error?.message);
          } finally {
            openingIds.delete(device.id);
          }
        }
      }
      if (active) setDevices(getMidiDevices().filter((d) => d.isOpen));
    };

    connectAll(getMidiDevices());
    const devicesSub = addMidiDevicesListener(({ devices: list }) => connectAll(list));
    const messageSub = addMidiMessageListener((message) => onMessageRef.current?.(message));

    return () => {
      active = false;
      devicesSub.remove();
      messageSub.remove();
      // Ao desligar o MIDI, libera os controladores
      getMidiDevices().filter((d) => d.isOpen).forEach((d) => closeMidiDevice(d.id));
    };
  }, [enabled]);

  return { midiSupported: isMidiSupported(), devices };
}
