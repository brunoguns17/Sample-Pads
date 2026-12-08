const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const g = load('src/constants/padGain');
const fade = load('src/constants/fade');

test('volume do pad fica entre -24 e +12 dB, em passos de 0,1', () => {
  assert.equal(g.clampPadGain(3.14159), 3.1);
  assert.equal(g.clampPadGain(40), 12);
  assert.equal(g.clampPadGain(-99), -24);
  assert.equal(g.clampPadGain('abc'), 0);
  assert.equal(g.clampPadGain(undefined), 0);
  assert.equal(g.padGainToLinear(0), 1);
  assert.ok(Math.abs(g.padGainToLinear(-6) - 0.501) < 0.001);
});

const peak = (db) => Math.pow(10, db / 20);

test('LUFS: leva o sample ao alvo', () => {
  // -20 LUFS com pico em -10 dB, alvo -14: sobe 6 dB (pico vai a -4, sem limite)
  assert.deepEqual(g.loudnessGainDb({ lufs: -20, peak: peak(-10) }, -14, true), { gainDb: 6, limited: false, clamped: false });
  // Sample alto: desce
  assert.equal(g.loudnessGainDb({ lufs: -8, peak: peak(-0.5) }, -14, true).gainDb, -6);
});

test('LUFS: limite de pico em -1 dB segura o ganho', () => {
  // -24 LUFS com pico em -3 dB: para -14 precisaria +10, mas o pico iria a +7 dB -> só +2
  assert.deepEqual(g.loudnessGainDb({ lufs: -24, peak: peak(-3) }, -14, true), { gainDb: 2, limited: true, clamped: false });
  // Sem o limite: +10 (vai clipar no motor)
  assert.deepEqual(g.loudnessGainDb({ lufs: -24, peak: peak(-3) }, -14, false), { gainDb: 10, limited: false, clamped: false });
});

test('LUFS: limite do volume do pad e silêncio', () => {
  // Muito baixo (-50 LUFS), sem limite de pico: precisaria +36, o pad vai até +12
  assert.deepEqual(g.loudnessGainDb({ lufs: -50, peak: peak(-40) }, -14, false), { gainDb: 12, limited: false, clamped: true });
  assert.deepEqual(g.loudnessGainDb({ lufs: null, peak: 0 }, -14, true), { gainDb: 0, limited: false, clamped: false });
});

test('alvos de LUFS do mercado', () => {
  assert.deepEqual(g.LUFS_TARGETS.map((t) => t.value), [-23, -18, -16, -14, -11, -9]);
  assert.equal(g.DEFAULT_LUFS_TARGET, -14);
  assert.equal(g.normalizeLufsTarget(-16), -16);
  assert.equal(g.normalizeLufsTarget(-15), -14, 'valor fora da lista volta ao padrão');
  assert.equal(g.formatLufs(-14), '-14 LUFS');
  assert.equal(g.formatLufs(-21.34), '-21.3 LUFS');
  assert.equal(g.formatLufs(null), 'silêncio');
});

test('volumes dos pads no projeto (projetos antigos não têm)', () => {
  assert.deepEqual(g.padGainsFromProject(null), Array(9).fill(0));
  assert.deepEqual(g.padGainsFromProject({ pads: [] }), Array(9).fill(0));
  const gains = g.padGainsFromProject({ padGains: [3, -6, null, 50] });
  assert.deepEqual(gains.slice(0, 4), [3, -6, 0, 12]);
  assert.equal(gains.length, 9);
});

test('texto do volume', () => {
  assert.equal(g.formatPadGain(3), '+3.0 dB');
  assert.equal(g.formatPadGain(0), '0.0 dB');
  assert.equal(g.formatPadGain(-6.5), '-6.5 dB');
});

test('STOP e troca de pad usam fade fixo de 0,3 s', () => {
  assert.equal(fade.STOP_FADE_MS, 300);
});
