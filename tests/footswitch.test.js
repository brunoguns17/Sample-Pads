const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const fs = load('src/constants/footswitch');

test('reconhece a Chocolate pelo nome', () => {
  assert.equal(fs.detectPedalboard([{ name: 'M-VAVE Chocolate' }])?.footswitches, 4);
  assert.equal(fs.detectPedalboard([{ name: 'FootCtrl' }])?.footswitches, 4);
  assert.equal(fs.detectPedalboard([{ name: 'Teclado', manufacturer: 'Cuvave Chocolate' }])?.footswitches, 4);
  assert.equal(fs.detectPedalboard([{ name: 'Launchpad' }]), null);
  assert.equal(fs.detectPedalboard([]), null);
  assert.equal(fs.detectPedalboard(undefined), null);
});

test('configuração salva é normalizada', () => {
  const empty = fs.normalizeFootswitchConfig(null);
  assert.equal(empty.count, 4);
  assert.equal(empty.keys.length, fs.MAX_FOOTSWITCHES);
  assert.equal(fs.normalizeFootswitchConfig({ count: 0 }).count, 4, '0/inválido volta ao padrão');
  assert.equal(fs.normalizeFootswitchConfig({ count: 99 }).count, fs.MAX_FOOTSWITCHES);
  assert.equal(fs.normalizeFootswitchConfig({ count: -3 }).count, fs.MIN_FOOTSWITCHES);
  const kept = fs.normalizeFootswitchConfig({ count: 2, keys: ['cc20', 'pc1'], model: 'X' });
  assert.deepEqual(kept.keys.slice(0, 3), ['cc20', 'pc1', null]);
  assert.equal(kept.model, 'X');
});
