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
  family: { name: 'Patitos ayudantes', text: 'Dos patitos corren a tu lado y recogen el maíz de los otros carriles', color: '#ff8c8c', dur: 8, step: 2,
    icon: '<circle cx="14" cy="21" r="8" fill="#e59a00"/><circle cx="18" cy="11" r="7" fill="#ffc91f"/><path d="M23 10l7 3-7 3z" fill="#e0560a"/><circle cx="20" cy="9" r="1.8" fill="#222"/>' },
  flap: { name: 'Aleteo', text: 'Salta otra vez en el aire, hasta dos veces, y cae más despacio', color: '#8fe07a', dur: 8, step: 2,
    icon: '<path d="M27 4C13 4 6 12 7 24c12 1 20-6 20-20z" fill="#fff"/><path d="M4 29L22 10M11 21l1-7M14 18l7-1" stroke="#237a2b" stroke-width="2.4" stroke-linecap="round" fill="none"/>' },
  ring: { name: 'Flotador', text: 'Si chocas, rebotas por encima del obstáculo', color: '#a9e6ff', dur: 12, step: 3,
    icon: '<circle cx="16" cy="16" r="9.5" fill="none" stroke="#fff" stroke-width="7"/><circle cx="16" cy="16" r="9.5" fill="none" stroke="#e0303c" stroke-width="7" stroke-dasharray="7.46"/>' },
  swim: { name: '¡Al agua!', text: 'Saltas al estanque y nadas junto al muelle siguiendo el maíz', color: '#6fd6f2', dur: 6, step: 1,
    icon: '<path d="M2 13c5-6 9-6 14 0s9 6 14 0v15H2z" fill="#0b78b8"/><path d="M2 21c5-5 9-5 14 0s9 5 14 0" stroke="#fff" stroke-width="2.6" fill="none"/>' },
  popcorn: { name: 'Palomitas', text: 'Cada maíz vale por dos y da puntos extra', color: '#d8b8ff', dur: 10, step: 2,
    icon: '<circle cx="10" cy="10" r="5" fill="#fff3c0"/><circle cx="22" cy="10" r="5" fill="#fff3c0"/><circle cx="16" cy="7" r="5.5" fill="#fff"/><path d="M6 13h20l-3 16H9z" fill="#e0303c"/><path d="M12 13h3v16h-2zM18 13h3l-1 16h-2z" fill="#fff"/>' },
};
// Potenciadores antiguos: sus mejoras compradas pasan al que los sustituye.
const RENAMED = { magnet: 'family', boots: 'flap', bubble: 'ring', wings: 'swim', double: 'popcorn' };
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
    const up = this.data.up; for (const k in RENAMED) if (up[k]) { up[RENAMED[k]] = Math.max(up[RENAMED[k]] || 0, up[k]); delete up[k]; }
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
