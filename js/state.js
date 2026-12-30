// Estado da música, presets e o formato de texto usado no link e no armazenamento local.
import { LAYERS, ROWS, SCALES, emptyGrid } from './theory.js';

/** Converte { linha: [passos] } em máscaras de 16 bits. */
function rows(spec) {
  const out = new Array(ROWS).fill(0);
  for (const [row, steps] of Object.entries(spec)) for (const s of steps) out[row] |= 1 << s;
  return out;
}

const song = (options, layers) => ({
  bpm: 92, root: 9, scale: 0, swing: 0, space: 45, volumes: [75, 60, 75, 65],
  ...options, grid: layers.map(rows),
});

export const PRESETS = [
  { name: 'Primeira luz', make: () => song({ bpm: 88, root: 9, scale: 0 }, [
    { 2: [0, 10], 4: [3, 13], 5: [6], 6: [8], 3: [14] },
    { 0: [0], 2: [0, 8], 3: [0], 4: [8] },
    { 0: [0, 6], 2: [8], 3: [11] },
    { 0: [0, 8], 2: [4, 12], 5: [2, 6, 10, 14], 7: [15] },
  ]) },
  { name: 'Neve em Tromsø', make: () => song({ bpm: 68, root: 2, scale: 3, space: 75 }, [
    { 1: [6], 3: [2], 4: [0, 9], 6: [4, 12], 7: [14] },
    { 0: [0], 2: [0], 4: [0], 1: [8], 3: [8], 5: [8] },
    { 0: [0], 4: [8] },
    { 0: [0], 7: [6, 13] },
  ]) },
  { name: 'Tempestade solar', make: () => song({ bpm: 126, root: 4, scale: 0, space: 30 }, [
    { 0: [0, 3, 8, 11], 2: [2, 10], 3: [5, 13], 5: [6, 14], 6: [7], 7: [15] },
    { 0: [0], 2: [0], 3: [0], 1: [8], 4: [8] },
    { 0: [0, 2, 3, 8, 10, 11], 2: [6], 3: [14] },
    { 0: [0, 4, 8, 12], 3: [4, 12], 5: [2, 6, 10], 6: [14], 1: [15] },
  ]) },
  { name: 'Trem para Kiruna', make: () => song({ bpm: 104, root: 7, scale: 2, swing: 32 }, [
    { 2: [0, 7], 4: [2, 10], 5: [3], 6: [5, 12], 3: [14] },
    { 0: [0], 2: [0], 4: [0], 1: [10], 3: [10], 5: [10] },
    { 0: [0, 3], 4: [6, 14], 3: [8], 2: [11] },
    { 0: [0, 7, 8], 2: [4, 12], 4: [3, 11], 5: [0, 2, 4, 6, 8, 10, 12, 14] },
  ]) },
];

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function encode(s) {
  const head = [1, s.bpm, s.root, s.scale, s.swing, s.space, ...s.volumes].join('.');
  const body = s.grid.flat().map((mask) => mask.toString(16).padStart(4, '0')).join('');
  return `${head}.${body}`;
}

/** Devolve null quando o texto não é uma música válida. */
export function decode(text) {
  const parts = String(text ?? '').split('.');
  if (parts.length !== 11 || parts[0] !== '1') return null;
  const nums = parts.slice(1, 10).map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  const body = parts[10];
  if (nums.some(Number.isNaN) || !new RegExp(`^[0-9a-f]{${LAYERS.length * ROWS * 4}}$`).test(body)) return null;
  const grid = emptyGrid();
  for (let i = 0; i < LAYERS.length * ROWS; i++) grid[Math.floor(i / ROWS)][i % ROWS] = parseInt(body.slice(i * 4, i * 4 + 4), 16);
  const [bpm, root, scale, swing, space, ...volumes] = nums;
  return {
    bpm: clamp(bpm, 50, 160), root: clamp(root, 0, 11), scale: clamp(scale, 0, SCALES.length - 1),
    swing: clamp(swing, 0, 60), space: clamp(space, 0, 100), volumes: volumes.map((v) => clamp(v, 0, 100)), grid,
  };
}
