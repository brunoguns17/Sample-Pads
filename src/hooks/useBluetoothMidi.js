import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  isBluetoothMidiAvailable,
  isBluetoothEnabled,
  requestBluetoothPermissions,
  startBluetoothScan,
  stopBluetoothScan,
  connectBluetoothDevice,
  disconnectBluetoothDevice,
  getConnectedBluetoothAddresses,
  addBluetoothDeviceFoundListener,
  addBluetoothScanStoppedListener,
  addMidiDevicesListener,
} from '../../modules/sample-midi';
import { StorageService } from '../services/storage';

const SCAN_TIMEOUT_MS = 15000;
// Reconexão automática: intervalo entre tentativas e tempo máximo de cada tentativa
const RECONNECT_INTERVAL_MS = 5000;
const CONNECT_TIMEOUT_MS = 20000;

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('tempo esgotado')), ms)),
]);

const ERROR_MESSAGES = {
  disabled: 'Ligue o Bluetooth do celular e tente de novo.',
  permission: 'Permita o acesso ao Bluetooth (dispositivos próximos) para procurar o controlador MIDI.',
  unavailable: 'Este aparelho não tem Bluetooth.',
};

/** Permissões já concedidas? (sem abrir o pedido; usado na reconexão automática) */
async function hasBluetoothPermissions() {
  if (Platform.OS !== 'android') return false;
  const permissions = Platform.Version >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const results = await Promise.all(permissions.map((p) => PermissionsAndroid.check(p)));
  return results.every(Boolean);
}

/**
 * Pedaleiras MIDI por Bluetooth LE. Com enabled (modo MIDI ligado), mantém a última pedaleira usada
 * conectada: se ela cair (bateria, distância), tenta reconectar a cada poucos segundos.
 * USB continua automático no useMidi; este hook só cuida do Bluetooth.
 */
export function useBluetoothMidi(enabled) {
  const available = isBluetoothMidiAvailable();
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState([]); // [{ address, name, rssi }]
  const [connecting, setConnecting] = useState(null); // endereço
  const [connected, setConnected] = useState([]); // endereços
  const [error, setError] = useState(null);
  // Última pedaleira conectada ({ address, name }); é ela que a reconexão automática procura manter
  const [saved, setSaved] = useState(null);
  const attemptingRef = useRef(false);
  const scanningRef = useRef(false);
  scanningRef.current = scanning;

  const refreshConnected = useCallback(() => setConnected(getConnectedBluetoothAddresses()), []);

  const connect = useCallback(async (address, name, { silent = false } = {}) => {
    setError(null);
    setConnecting(address);
    try {
      await withTimeout(connectBluetoothDevice(address), CONNECT_TIMEOUT_MS);
      const device = { address, name };
      setSaved(device);
      await StorageService.setBluetoothDevice(device);
    } catch (e) {
      if (!silent) setError(`Não foi possível conectar a "${name || address}". Verifique se o controlador está ligado e perto.`);
    } finally {
      setConnecting(null);
      refreshConnected();
    }
  }, [refreshConnected]);

  // Eventos da busca e mudanças de conexão
  useEffect(() => {
    if (!available) return undefined;
    const foundSub = addBluetoothDeviceFoundListener((device) => {
      setFound((list) => {
        const others = list.filter((d) => d.address !== device.address);
        return [...others, device].sort((a, b) => b.rssi - a.rssi);
      });
    });
    const stoppedSub = addBluetoothScanStoppedListener(() => setScanning(false));
    const devicesSub = addMidiDevicesListener(() => refreshConnected());
    return () => { foundSub.remove(); stoppedSub.remove(); devicesSub.remove(); };
  }, [available, refreshConnected]);

  // Carrega a última pedaleira ao ligar o MIDI
  useEffect(() => {
    if (!enabled || !available) {
      stopBluetoothScan();
      setScanning(false);
      setConnected([]);
      return;
    }
    StorageService.getBluetoothDevice().then(setSaved).catch(() => {});
  }, [enabled, available]);

  // Reconexão automática: enquanto o MIDI estiver ligado e a pedaleira salva não estiver conectada,
  // tenta de novo a cada poucos segundos (sem pedir permissão nem mostrar erro)
  useEffect(() => {
    if (!enabled || !available || !saved?.address) return undefined;
    let cancelled = false;

    const tick = async () => {
      if (cancelled || attemptingRef.current || scanningRef.current) return;
      if (getConnectedBluetoothAddresses().includes(saved.address)) {
        refreshConnected();
        return;
      }
      if (!isBluetoothEnabled() || !(await hasBluetoothPermissions())) return;
      if (cancelled) return;
      attemptingRef.current = true;
      try {
        await withTimeout(connectBluetoothDevice(saved.address), CONNECT_TIMEOUT_MS);
      } catch {
        // pedaleira desligada ou fora de alcance: tenta de novo no próximo ciclo
      } finally {
        attemptingRef.current = false;
        if (!cancelled) refreshConnected();
      }
    };

    tick();
    const timer = setInterval(tick, RECONNECT_INTERVAL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [enabled, available, saved, refreshConnected]);

  const startScan = useCallback(async () => {
    setError(null);
    if (!(await requestBluetoothPermissions())) {
      setError(ERROR_MESSAGES.permission);
      return;
    }
    setFound([]);
    const failure = startBluetoothScan(SCAN_TIMEOUT_MS);
    if (failure) {
      setError(ERROR_MESSAGES[failure] || 'Não foi possível procurar dispositivos Bluetooth.');
      return;
    }
    setScanning(true);
  }, []);

  const stopScan = useCallback(() => {
    stopBluetoothScan();
    setScanning(false);
  }, []);

  const disconnect = useCallback(async (address) => {
    // Desconectado de propósito: para a reconexão automática
    setSaved(null);
    disconnectBluetoothDevice(address);
    await StorageService.setBluetoothDevice(null).catch(() => {});
    refreshConnected();
  }, [refreshConnected]);

  // Pedaleira salva fora do ar (a reconexão automática está tentando)
  const reconnecting = enabled && available && !!saved?.address && !connected.includes(saved.address);

  return {
    available, scanning, found, connecting, connected, error, saved, reconnecting,
    startScan, stopScan, connect, disconnect,
  };
}
