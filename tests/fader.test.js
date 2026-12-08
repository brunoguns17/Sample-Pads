const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const fader = load('src/constants/fader');

test('curva: topo 0 dB, fundo -inf, sempre descendo', () => {
  assert.equal(fader.positionToDb(1), 12);
  assert.ok(Math.abs(fader.positionToDb(fader.dbToPosition(0))) < 1e-9, '0 dB tem posição própria');
  assert.equal(fader.positionToDb(0), -Infinity);
  let previous = Infinity;
  for (let p = 1; p >= 0; p -= 0.01) {
    const db = fader.positionToDb(p);
    assert.ok(db <= previous, `não monotônico em ${p.toFixed(2)}`);
    previous = db;
  }
});

test('marcas da escala no lugar certo', () => {
  for (const [p, db] of fader.FADER_CURVE.slice(1)) assert.ok(Math.abs(fader.positionToDb(p) - db) < 1e-9);
});

test('ida e volta dB <-> posição', () => {
  for (const db of [12, 9, 6, 3, 0.5, 0, -0.5, -3, -6, -10, -18, -24, -40, -54, -80]) {
    assert.ok(Math.abs(fader.positionToDb(fader.dbToPosition(db)) - db) < 1e-6, `${db} dB`);
  }
  assert.equal(fader.dbToPosition(-Infinity), 0);
  assert.equal(fader.dbToPosition(20), 1, 'acima de +12 dB fica no topo');
  assert.ok(fader.dbToPosition(0) > 0.7 && fader.dbToPosition(0) < 0.8, '0 dB a ~3/4 do curso');
  assert.equal(fader.positionToDb(1.5), 12, 'posição fora da faixa é limitada');
  assert.equal(fader.positionToDb(-1), -Infinity);
});

test('ganho do player', () => {
  assert.equal(fader.dbToGain(0), 1);
  assert.ok(Math.abs(fader.dbToGain(-6) - 0.501) < 0.001);
  assert.equal(fader.dbToGain(-Infinity), 0);
  assert.ok(Math.abs(fader.dbToGain(12) - 3.981) < 0.001, '+12 dB amplifica de verdade');
  assert.ok(Math.abs(fader.dbToGain(30) - 3.981) < 0.001, 'limitado em +12 dB');
  assert.equal(fader.dbToGain(NaN), 0);
});

test('texto no estilo do Reaper', () => {
  assert.equal(fader.formatDb(0), '0.00dB');
  assert.equal(fader.formatDb(-0.001), '0.00dB');
  assert.equal(fader.formatDb(-6.0206), '-6.02dB');
  assert.equal(fader.formatDb(-Infinity), '-inf');
  assert.equal(fader.formatDb(3.5), '+3.50dB');
});

test('projetos antigos: posição em pixels vira o mesmo volume em dB', () => {
  assert.equal(fader.legacyFaderYToDb(0), 0);
  assert.equal(fader.legacyFaderYToDb(undefined), 0);
  assert.equal(fader.legacyFaderYToDb(99999), -Infinity);
  // Meio do primeiro trecho (0 a -2 dB) da escala antiga
  const { LEGACY_FADER_MAX_TRAVEL: FADER_MAX_TRAVEL } = load('src/constants/metrics');
  assert.ok(Math.abs(fader.legacyFaderYToDb(FADER_MAX_TRAVEL / 9 / 2) - -1) < 1e-9);
});

test('volume salvo no projeto', () => {
  assert.equal(fader.masterDbFromProject(null), 0);
  assert.equal(fader.masterDbFromProject({ masterDb: -6 }), -6);
  // -Infinity salvo em JSON vira null
  assert.equal(fader.masterDbFromProject(JSON.parse(JSON.stringify({ masterDb: -Infinity }))), -Infinity);
  assert.equal(fader.masterDbFromProject({ faderYPosition: 0 }), 0);
  assert.equal(fader.masterDbFromProject({}), 0);
});
