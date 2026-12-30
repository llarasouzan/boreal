import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRESETS, decode, encode } from '../js/state.js';
import { LAYERS, ROWS, SCALES, improvise, midiFor, midiToHz } from '../js/theory.js';
import { encodeWav } from '../js/wav.js';

test('todo preset sobrevive à ida e volta pelo link', () => {
  for (const preset of PRESETS) {
    const song = preset.make();
    assert.deepEqual(decode(encode(song)), song, preset.name);
  }
});

test('links inválidos são recusados', () => {
  const good = encode(PRESETS[0].make());
  for (const bad of ['', null, 'oi', good.slice(0, -1), `2${good.slice(1)}`, good.replace('88', 'xx')]) assert.equal(decode(bad), null);
});

test('valores fora da faixa são limitados', () => {
  const song = decode(encode({ ...PRESETS[0].make(), bpm: 999, scale: 99, root: 50 }));
  assert.deepEqual([song.bpm, song.scale, song.root], [160, SCALES.length - 1, 11]);
});

test('linhas mais altas são sempre mais agudas', () => {
  SCALES.forEach((_, scale) => {
    for (let row = 1; row < ROWS; row++) assert.ok(midiFor(0, row, 0, scale) > midiFor(0, row - 1, 0, scale));
  });
});

test('Lá 4 fica em 440 Hz', () => assert.equal(midiToHz(69), 440));

test('improviso preenche todas as camadas com máscaras de 16 bits', () => {
  for (let i = 0; i < 200; i++) {
    const grid = improvise();
    assert.equal(grid.length, LAYERS.length);
    for (const layer of grid) {
      assert.equal(layer.length, ROWS);
      assert.ok(layer.some(Boolean));
      assert.ok(layer.every((mask) => mask >= 0 && mask <= 0xffff));
    }
  }
});

test('WAV tem cabeçalho correto e não estoura', () => {
  const view = new DataView(encodeWav([new Float32Array([0, 2]), new Float32Array([-2, 0.5])], 44100));
  assert.equal(view.byteLength, 52);
  assert.equal(view.getUint32(40, true), 8);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getInt16(46, true), -32768);
  assert.equal(view.getInt16(48, true), 32767);
});
