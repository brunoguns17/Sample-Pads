const test = require('node:test');
const assert = require('node:assert/strict');
const { mockModule, load } = require('./setup');

// Pasta de documentos simulada
const DOC = 'file:///data/files/';
let files = [];
let deleted = [];
mockModule('expo-file-system/legacy', {
  documentDirectory: DOC,
  readDirectoryAsync: async () => files.slice(),
  deleteAsync: async (uri) => { deleted.push(uri.slice(DOC.length)); },
});
const memory = {};
mockModule('@react-native-async-storage/async-storage', {
  __esModule: true,
  default: {
    getItem: async (k) => (k in memory ? memory[k] : null),
    setItem: async (k, v) => { memory[k] = v; },
    removeItem: async (k) => { delete memory[k]; },
  },
});

const { StorageService } = load('src/services/storage');

test('limpeza apaga só samples sem uso', async () => {
  const now = Date.now();
  files = [`${now - 5000}_0.wav`, `${now - 4000}_1.wav`, `${now - 3000}_2.mp3`, `${now + 60000}_3.wav`, 'outro-arquivo.json', 'RKStorage'];
  deleted = [];
  const projects = { show: { pads: [DOC + files[0], null] } };
  await StorageService.cleanupOrphanFiles(projects, () => [DOC + files[1]]);
  assert.deepEqual(deleted, [files[2]], 'só o sample que ninguém usa');
});

test('limpeza não apaga nada se não houver projetos (segurança)', async () => {
  files = ['1000_0.wav'];
  deleted = [];
  await StorageService.cleanupOrphanFiles({}, () => []);
  await StorageService.cleanupOrphanFiles(null, () => []);
  assert.deepEqual(deleted, []);
});

test('preferências do aparelho', async () => {
  assert.equal(await StorageService.getMidiEnabled(), false);
  await StorageService.setMidiEnabled(true);
  assert.equal(await StorageService.getMidiEnabled(), true);
  await StorageService.setBluetoothDevice({ address: 'AA:BB', name: 'FootCtrl' });
  assert.deepEqual(await StorageService.getBluetoothDevice(), { address: 'AA:BB', name: 'FootCtrl' });
  await StorageService.setBluetoothDevice(null);
  assert.equal(await StorageService.getBluetoothDevice(), null);
  await StorageService.setFootswitchConfig({ count: 4 });
  assert.deepEqual(await StorageService.getFootswitchConfig(), { count: 4 });
});

test('normalizar ao adicionar: ligado por padrão', async () => {
  assert.equal(await StorageService.getAutoNormalize(), true);
  await StorageService.setAutoNormalize(false);
  assert.equal(await StorageService.getAutoNormalize(), false);
});

test('projetos: salvar e ler', async () => {
  assert.deepEqual(await StorageService.getProjects(), {});
  await StorageService.saveProjects({ a: { pads: [] } });
  assert.deepEqual(await StorageService.getProjects(), { a: { pads: [] } });
});
