import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Opcional: no Expo Go, no iOS e na web o módulo não existe e o app segue sem MIDI.
const SampleMidi = Platform.OS === 'android' ? requireOptionalNativeModule('SampleMidi') : null;

/** true se o app tem o módulo nativo e o aparelho suporta MIDI. */
export function isMidiSupported() {
  try {
    return !!SampleMidi && SampleMidi.isSupported();
  } catch {
    return false;
  }
}

/** Lista de dispositivos: { id, name, manufacturer, type, outputPortCount, isOpen } */
export function getMidiDevices() {
  return isMidiSupported() ? SampleMidi.getDevices() : [];
}

export function openMidiDevice(id) {
  return SampleMidi.openDevice(id);
}

export function closeMidiDevice(id) {
  SampleMidi?.closeDevice(id);
}

/**
 * Recebe { type: 'noteOn'|'noteOff'|'controlChange'|'programChange',
 *          channel (1-16), data1, data2, deviceId, timestamp }
 */
export function addMidiMessageListener(listener) {
  return SampleMidi ? SampleMidi.addListener('onMidiMessage', listener) : { remove() {} };
}

/** Recebe { devices } sempre que um controlador é conectado ou desconectado. */
export function addMidiDevicesListener(listener) {
  return SampleMidi ? SampleMidi.addListener('onDevicesChanged', listener) : { remove() {} };
}

// --- Bluetooth LE (pedaleiras sem fio) ---

// Chama uma função nativa só se ela existir (app nativo antigo, sem Bluetooth, não quebra)
const callNative = (name, ...args) =>
  (SampleMidi && typeof SampleMidi[name] === 'function' ? SampleMidi[name](...args) : undefined);

export function isBluetoothMidiAvailable() {
  try {
    return isMidiSupported() && !!callNative('isBluetoothAvailable');
  } catch {
    return false;
  }
}

export function isBluetoothEnabled() {
  try {
    return !!callNative('isBluetoothEnabled');
  } catch {
    return false;
  }
}

/**
 * Pede as permissões de Bluetooth necessárias (Android 12+: busca e conexão; antes: localização).
 * Retorna true se todas foram concedidas.
 */
export async function requestBluetoothPermissions() {
  if (Platform.OS !== 'android') return false;
  const { PermissionsAndroid } = require('react-native');
  const permissions = Platform.Version >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
}

/** Retorna null se a busca começou, ou o motivo: 'unavailable' | 'disabled' | 'permission'. */
export function startBluetoothScan(timeoutMs = 15000) {
  return isBluetoothMidiAvailable() ? callNative('startBluetoothScan', timeoutMs) ?? null : 'unavailable';
}

export function stopBluetoothScan() {
  callNative('stopBluetoothScan');
}

/** Conecta ao endereço Bluetooth; resolve com o id do dispositivo MIDI. */
export function connectBluetoothDevice(address) {
  return SampleMidi.connectBluetoothDevice(address);
}

export function disconnectBluetoothDevice(address) {
  callNative('disconnectBluetoothDevice', address);
}

export function getConnectedBluetoothAddresses() {
  try {
    return callNative('getConnectedBluetoothAddresses') || [];
  } catch {
    return [];
  }
}

/** Recebe { address, name, rssi } para cada dispositivo BLE-MIDI encontrado na busca. */
export function addBluetoothDeviceFoundListener(listener) {
  return SampleMidi ? SampleMidi.addListener('onBluetoothDeviceFound', listener) : { remove() {} };
}

export function addBluetoothScanStoppedListener(listener) {
  return SampleMidi ? SampleMidi.addListener('onBluetoothScanStopped', listener) : { remove() {} };
}
