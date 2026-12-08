const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const { useStore } = load('src/services/store');

test('"Silenciar" vem marcado por padrão e muda pelo projeto', () => {
  assert.equal(useStore.getState().silence, true);
  useStore.getState().setSilence(false);
  assert.equal(useStore.getState().silence, false);
  useStore.getState().setSilence(true);
  assert.equal(useStore.getState().silence, true);
});
