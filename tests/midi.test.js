const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./setup');

const midi = load('src/constants/midi');

test('mensagens que disparam pad', () => {
  assert.equal(midi.getTriggerKey({ type: 'noteOn', data1: 36, data2: 100 }), '36');
  assert.equal(midi.getTriggerKey({ type: 'noteOff', data1: 36, data2: 0 }), null);
  // Footswitch momentâneo em CC: pisar (127) dispara, soltar (0) não
  assert.equal(midi.getTriggerKey({ type: 'controlChange', data1: 20, data2: 127 }), 'cc20');
  assert.equal(midi.getTriggerKey({ type: 'controlChange', data1: 20, data2: 0 }), null);
  assert.equal(midi.getTriggerKey({ type: 'programChange', data1: 3, data2: 0 }), 'pc3');
  assert.equal(midi.getTriggerKey({ type: 'clock' }), null);
  assert.equal(midi.getTriggerKey(null), null);
});

test('mapeamento padrão: notas 36 a 44 nos pads 1 a 9', () => {
  for (let pad = 0; pad < 9; pad++) assert.equal(midi.getPadForKey({}, String(36 + pad)), pad);
  assert.equal(midi.getPadForKey({}, '45'), null);
  assert.equal(midi.getKeyForPad({}, 0), '36');
});

test('aprender pedal mantém o resto do mapa padrão', () => {
  let map = midi.assignKeyToPad({}, 'cc20', 0);
  assert.equal(midi.getPadForKey(map, 'cc20'), 0);
  assert.equal(midi.getPadForKey(map, '36'), null, 'a nota antiga do pad 1 sai');
  assert.equal(midi.getPadForKey(map, '37'), 1, 'os outros pads continuam');
  // Mesma chave em outro pad: muda de pad (uma chave dispara um pad só)
  map = midi.assignKeyToPad(map, 'cc20', 4);
  assert.equal(midi.getPadForKey(map, 'cc20'), 4);
  assert.equal(Object.values(map).filter((p) => p === 0).length, 0);
  // Cada pad com uma chave só
  map = midi.assignKeyToPad(map, 'pc1', 4);
  assert.equal(midi.getPadForKey(map, 'cc20'), null);
  assert.equal(midi.getKeyForPad(map, 4), 'pc1');
});

test('desligar pedal de um pad', () => {
  const map = midi.unassignKey(midi.assignKeyToPad({}, 'cc20', 0), 'cc20');
  assert.equal(midi.getPadForKey(map, 'cc20'), null);
});

test('projetos antigos com chaves numéricas continuam funcionando', () => {
  assert.equal(midi.getPadForKey({ 36: 0, 40: 1 }, '40'), 1);
});

test('texto da chave', () => {
  assert.equal(midi.formatTriggerKey('36'), 'nota 36');
  assert.equal(midi.formatTriggerKey('cc20'), 'CC 20');
  assert.equal(midi.formatTriggerKey('pc3'), 'PC 3');
  assert.equal(midi.formatTriggerKey(null), null);
});

test('menu do pad mostra o pedal que dispara o pad', () => {
  const { describePadMapping } = midi;
  // Sem mapeamento próprio: as notas padrão (36–44) não aparecem
  assert.equal(describePadMapping({}, [], 0), 'não mapeado');
  // Pedal 2 da pedaleira manda CC 21 e dispara o pad 1
  const map = { cc20: 2, cc21: 0, '40': 5 };
  const pedals = ['cc20', 'cc21', null, null];
  assert.equal(describePadMapping(map, pedals, 0), 'Pedal 2');
  assert.equal(describePadMapping(map, pedals, 2), 'Pedal 1');
  // Mapeado direto pelo pad (sem pedal): mostra a mensagem MIDI
  assert.equal(describePadMapping(map, pedals, 5), 'nota 40');
  // Nenhuma chave para o pad
  assert.equal(describePadMapping(map, pedals, 8), 'não mapeado');
});
