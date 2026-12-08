const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const { useStore } = load('src/services/store');

test('clip do MASTER guarda o maior pico e os canais até zerar', () => {
  const s = () => useStore.getState();
  assert.equal(s().clip, null);

  s().reportClip(1.23, true, false);
  assert.deepEqual(s().clip, { db: 1.2, left: true, right: false });

  // Pico menor no mesmo canal: nada muda (nem re-renderiza)
  const before = s().clip;
  s().reportClip(0.5, true, false);
  assert.equal(s().clip, before);

  // Outro canal e pico maior: acumula
  s().reportClip(3.06, false, true);
  assert.deepEqual(s().clip, { db: 3.1, left: true, right: true });

  s().resetClip();
  assert.equal(s().clip, null);
});
