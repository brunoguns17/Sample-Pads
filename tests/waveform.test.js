const test = require('node:test');
const assert = require('node:assert/strict');
const { mockModule, load } = require('./setup');

mockModule('react-native', { Platform: { OS: 'test' } });
mockModule('expo', { requireOptionalNativeModule: () => null });
const memory = {};
mockModule('@react-native-async-storage/async-storage', {
  __esModule: true,
  default: {
    getItem: async (k) => (k in memory ? memory[k] : null),
    setItem: async (k, v) => { memory[k] = v; },
  },
});

const wf = load('src/services/waveform');

test('forma de onda é calculada uma vez por arquivo (cache)', async () => {
  let calls = 0;
  const compute = async (uri, points) => {
    calls++;
    assert.equal(points, wf.WAVEFORM_POINTS);
    return [0.1, 0.5, 1.2, -0.3];
  };
  const [a, b] = await Promise.all([wf.loadWaveform('x.wav', compute), wf.loadWaveform('x.wav', compute)]);
  assert.deepEqual(a, [0.1, 0.5, 1, 0], 'valores entre 0 e 1');
  assert.equal(b, a);
  assert.deepEqual(await wf.loadWaveform('x.wav', compute), a);
  assert.equal(calls, 1);
  assert.deepEqual(wf.cachedWaveform('x.wav'), a);
});

test('arquivo que não abre: sem desenho', async () => {
  assert.equal(await wf.loadWaveform('ruim.wav', async () => { throw new Error('x'); }), null);
  assert.equal(await wf.loadWaveform(null), null);
});

test('alturas das barras: o maior pico vira o topo; silêncio fica plano', () => {
  assert.deepEqual(wf.barHeights([0.25, 0.5, 0.125]), [0.5, 1, 0.25]);
  assert.deepEqual(wf.barHeights([0, 0]), [0, 0]);
  assert.deepEqual(wf.barHeights(null), []);
  // Agrupa em menos barras pelo maior pico de cada grupo
  assert.deepEqual(wf.barHeights([0.1, 0.4, 0.2, 0.8], 2), [0.5, 1]);
});
