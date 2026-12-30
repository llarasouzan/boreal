// Dados musicais e funções puras. Nada aqui toca no DOM nem no áudio.
export const STEPS = 16;
export const ROWS = 8;

export const LAYERS = [
  { id: 'bells', name: 'Sinos', octave: 5, color: '#12875a', glow: '#6ff0ab', rgb: [0.24, 1.0, 0.52], nm: 557.7, label: '557,7 nm', gas: 'Oxigênio, por volta de 100 a 150 km' },
  { id: 'pads', name: 'Cordas', octave: 4, color: '#c5303c', glow: '#ff8f8a', rgb: [1.0, 0.2, 0.24], nm: 630, label: '630,0 nm', gas: 'Oxigênio, acima de 200 km' },
  { id: 'bass', name: 'Baixo', octave: 2, color: '#3352d6', glow: '#93aaff', rgb: [0.22, 0.42, 1.0], nm: 427.8, label: '427,8 nm', gas: 'Nitrogênio ionizado' },
  { id: 'drums', name: 'Batida', octave: 0, color: '#b52a86', glow: '#ff9bdc', rgb: [1.0, 0.3, 0.74], nm: 670, label: 'cerca de 670 nm', gas: 'Nitrogênio, na borda de baixo' },
];

export const NOTES = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si'];
export const DRUMS = ['Bumbo', 'Tambor', 'Caixa', 'Palma', 'Madeira', 'Chimbal', 'Aberto', 'Gelo'];

export const SCALES = [
  { name: 'Pentatônica menor', steps: [0, 3, 5, 7, 10] },
  { name: 'Pentatônica maior', steps: [0, 2, 4, 7, 9] },
  { name: 'Dórica', steps: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Lídia', steps: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Hirajoshi', steps: [0, 2, 3, 7, 8] },
];

/** Nota MIDI de uma linha. A linha 0 é a mais grave. */
export function midiFor(layer, row, root, scale) {
  const { steps } = SCALES[scale];
  const octave = LAYERS[layer].octave + Math.floor(row / steps.length);
  return 12 * (octave + 1) + root + steps[row % steps.length];
}

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function rowName(layer, row, root, scale) {
  return layer === 3 ? DRUMS[row] : NOTES[midiFor(layer, row, root, scale) % 12];
}

/** Compõe uma ideia nova: baixo ancora, cordas sustentam, sinos caminham. */
export function improvise(rand = Math.random) {
  const grid = emptyGrid();
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const put = (layer, row, step) => { grid[layer][row] |= 1 << step; };

  const chord = pick([[0, 2, 4], [0, 3, 5], [1, 3, 5]]);
  chord.forEach((row) => put(1, row, 0));
  chord.forEach((row) => put(1, Math.min(ROWS - 1, row + pick([0, 1])), 8));

  put(2, 0, 0);
  for (const step of [3, 6, 8, 11, 14]) if (rand() < 0.55) put(2, pick([0, 0, 2, 3]), step);

  let row = pick([2, 3, 4]);
  for (let step = 0; step < STEPS; step++) {
    if (rand() < (step % 4 === 0 ? 0.75 : step % 2 === 0 ? 0.5 : 0.22)) {
      put(0, row, step);
      const leap = pick([-2, -1, -1, 1, 1, 2]);
      // Nas bordas a melodia volta, em vez de repetir a mesma nota.
      row += row + leap < 0 || row + leap >= ROWS ? -leap : leap;
    }
  }

  for (const step of pick([[0, 8], [0, 6, 8], [0, 4, 8, 12], [0, 10]])) put(3, 0, step);
  for (const step of [4, 12]) put(3, pick([2, 3]), step);
  for (let step = 2; step < STEPS; step += pick([2, 4])) put(3, 5, step);
  if (rand() < 0.6) put(3, 7, pick([7, 11, 15]));
  return grid;
}

export const emptyGrid = () => LAYERS.map(() => new Array(ROWS).fill(0));
