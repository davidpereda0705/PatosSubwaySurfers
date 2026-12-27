// Datos del jugador, catálogo y misiones.
'use strict';
const KEY = 'pato-a-la-fuga-v1';

const DUCKS = [
  { id: 'patito', name: 'Patito', price: 0 },
  { id: 'real', name: 'Ánade real', price: 300 },
  { id: 'pirata', name: 'Pata de Palo', price: 800 },
  { id: 'ninja', name: 'Cuac Ninja', price: 1500 },
  { id: 'astro', name: 'Astropato', price: 3000 },
  { id: 'rey', name: 'Su Majestad', price: 5000 },
];

// dur = segundos en nivel 0; cada mejora suma "step".
const POWERS = {
  magnet: { name: 'Imán', text: 'Atrae el maíz cercano', color: '#ff8c8c', dur: 8, step: 2,
    icon: '<path d="M6 4v9a10 10 0 0 0 20 0V4h-7v9a3 3 0 0 1-6 0V4z" fill="#c8202c"/><path d="M6 4h7v5H6zM19 4h7v5h-7z" fill="#fff"/>' },
  boots: { name: 'Botas de agua', text: 'Saltas mucho más alto', color: '#8fe07a', dur: 8, step: 2,
    icon: '<path d="M9 3h10v15l8 4v6H9z" fill="#237a2b"/><path d="M9 3h10v4H9zM9 26h18v3H9z" fill="#fff"/>' },
  bubble: { name: 'Burbuja', text: 'Te salva de un golpe', color: '#a9e6ff', dur: 12, step: 3,
    icon: '<circle cx="16" cy="16" r="12" fill="#5cc3ee"/><path d="M9 14a8 8 0 0 1 6-6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>' },
  wings: { name: '¡A volar!', text: 'Vuelas sobre todo el muelle', color: '#ffe27a', dur: 6, step: 1,
    icon: '<path d="M4 8c10-5 22-2 24 6-3 0-4 1-5 3-3-1-4 0-5 3-3-1-5 0-6 3C6 22 3 15 4 8z" fill="#e06a00"/>' },
  double: { name: 'Doble', text: 'Multiplica tus puntos por dos', color: '#d8b8ff', dur: 10, step: 2,
    icon: '<text x="16" y="24" text-anchor="middle" font-family="Titan One,Arial Black,sans-serif" font-size="20" fill="#5a2a9c">x2</text>' },
};
const powerIcon = k => `<span class="ico" style="--c:${POWERS[k].color}"><svg viewBox="0 0 32 32" aria-hidden="true">${POWERS[k].icon}</svg></span>`;
const UPGRADE_COST = [150, 400, 900, 1800, 3500];

const MISSIONS = [
  { key: 'corn', text: n => `Recoge ${n} granos de maíz`, base: 80, inc: 60 },
  { key: 'jump', text: n => `Salta ${n} veces`, base: 20, inc: 12 },
  { key: 'dist', text: n => `Corre ${n} m en una partida`, base: 500, inc: 200, single: true },
  { key: 'slide', text: n => `Deslízate ${n} veces`, base: 15, inc: 10 },
  { key: 'power', text: n => `Usa ${n} potenciadores`, base: 4, inc: 2 },
  { key: 'runCorn', text: n => `Consigue ${n} de maíz en una partida`, base: 100, inc: 40, single: true },
  { key: 'top', text: n => `Súbete a ${n} carros de heno`, base: 3, inc: 2 },
];

const Save = {
  data: { corn: 0, best: 0, owned: ['patito'], duck: 'patito', up: {}, level: 1, prog: [0, 0, 0], music: .5, sfx: .8, shadows: true, played: false },
  load() {
    try { Object.assign(this.data, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* sin almacenamiento: se juega igual */ }
  },
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* idem */ } },
  reset() {
    const { music, sfx, shadows } = this.data;
    Object.assign(this.data, { corn: 0, best: 0, owned: ['patito'], duck: 'patito', up: {}, level: 1, prog: [0, 0, 0], music, sfx, shadows, played: false });
    this.store();
  },
  duration(k) { return POWERS[k].dur + POWERS[k].step * (this.data.up[k] || 0); },
  missions() {
    const { level, prog } = this.data;
    return [0, 1, 2].map(i => {
      const m = MISSIONS[((level - 1) * 3 + i) % MISSIONS.length], goal = m.base + m.inc * (level - 1);
      return { ...m, goal, value: Math.min(goal, Math.floor(prog[i])), done: prog[i] >= goal, label: m.text(goal) };
    });
  },
  // Suma progreso (o fija el máximo en misiones de una sola partida).
  progress(key, n) {
    this.missions().forEach((m, i) => {
      if (m.key !== key || m.done) return;
      this.data.prog[i] = m.single ? Math.max(this.data.prog[i], n) : this.data.prog[i] + n;
      if (this.data.prog[i] >= m.goal) UI.toast('Misión cumplida: ' + m.label);
    });
    if (this.missions().every(m => m.done)) {
      const prize = 100 + 50 * this.data.level;
      this.data.level++; this.data.prog = [0, 0, 0]; this.data.corn += prize;
      Sound.play('power');
      UI.toast(`¡Multiplicador x${this.data.level}! +${prize} de maíz`);
      this.store();
    }
  },
};
