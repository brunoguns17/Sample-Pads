const test = require('node:test');
const assert = require('node:assert/strict');
const { mockModule, load } = require('./setup');

// O motor nativo não existe no Node: a análise é passada aos testes
mockModule('react-native', { Platform: { OS: 'test' } });
mockModule('expo', { requireOptionalNativeModule: () => null });

const { useStore } = load('src/services/store');
const { normalizePad, normalizeAllPads } = load('src/services/normalize');

const peak = (db) => Math.pow(10, db / 20);
const reset = (pads, options = {}) =>
  useStore.setState({ pads, padGains: Array(pads.length).fill(0), normTarget: -14, normLimitPeak: true, ...options });

test('normalizar um pad leva ao alvo em LUFS', async () => {
  reset(['a.wav', null, null]);
  const r = await normalizePad(0, 'a.wav', async () => ({ lufs: -20, peak: peak(-10) }));
  assert.equal(r.gainDb, 6);
  assert.equal(useStore.getState().padGains[0], 6);
});

test('alvo escolhido e limite de pico vêm das opções', async () => {
  reset(['a.wav'], { normTarget: -23 });
  await normalizePad(0, 'a.wav', async () => ({ lufs: -20, peak: peak(-10) }));
  assert.equal(useStore.getState().padGains[0], -3);
  reset(['a.wav'], { normLimitPeak: false });
  await normalizePad(0, 'a.wav', async () => ({ lufs: -24, peak: peak(-3) }));
  assert.equal(useStore.getState().padGains[0], 10);
});

test('pad trocado durante a análise não é alterado', async () => {
  reset(['a.wav', null]);
  const result = await normalizePad(0, 'a.wav', async () => {
    useStore.setState({ pads: ['b.wav', null] });
    return { lufs: -30, peak: 0.1 };
  });
  assert.equal(result, null);
  assert.equal(useStore.getState().padGains[0], 0);
});

test('normalizar todos: só pads com sample, um por vez, conta falhas e limitados', async () => {
  reset(['a.wav', null, 'b.wav', 'erro.wav']);
  const progress = [];
  const analyzed = [];
  const summary = await normalizeAllPads(
    (done, total) => progress.push(`${done}/${total}`),
    async (uri) => {
      analyzed.push(uri);
      if (uri === 'erro.wav') throw new Error('arquivo inválido');
      return uri === 'a.wav' ? { lufs: -10, peak: peak(-1) } : { lufs: -30, peak: peak(-6) };
    }
  );
  assert.deepEqual(analyzed, ['a.wav', 'b.wav', 'erro.wav']);
  const { pads, previousGains, ...counts } = summary;
  assert.deepEqual(counts, { done: 2, failed: 1, limited: 1, total: 3 });
  assert.deepEqual(pads, [
    { index: 0, before: 0, after: -4, limited: false },
    { index: 2, before: 0, after: 5, limited: true },
  ]);
  assert.deepEqual(previousGains, [0, 0, 0, 0], 'volumes de antes, para desfazer');
  assert.deepEqual(progress, ['0/3', '1/3', '2/3', '3/3']);
  const gains = useStore.getState().padGains;
  assert.equal(gains[0], -4);
  assert.equal(gains[1], 0);
  assert.equal(gains[2], 5, 'precisaria +16, o pico (-6 dB) limita a +5');
  assert.equal(gains[3], 0, 'falha não mexe no volume');
});

test('arquivo em silêncio não muda o volume', async () => {
  reset(['mudo.wav']);
  await normalizePad(0, 'mudo.wav', async () => ({ lufs: null, peak: 0 }));
  assert.equal(useStore.getState().padGains[0], 0);
});
