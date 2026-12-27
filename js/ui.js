// Menús, tienda, HUD y mensajes.
'use strict';
const $ = id => document.getElementById(id);
const num = n => Math.floor(n).toLocaleString('es');
const UI = {
  tab: null, confirmReset: false,
  show(s) { document.body.dataset.screen = s; this.bank(); },
  bank() { document.querySelectorAll('[data-bank]').forEach(e => { e.textContent = num(Save.data.corn); }); $('best').textContent = num(Save.data.best); },
  toast(t) {
    $('toast').textContent = t; $('toast').classList.add('on');
    clearTimeout(this.tt); this.tt = setTimeout(() => $('toast').classList.remove('on'), 2200);
  },
  open(tab) {
    this.tab = tab; this.confirmReset = false; this.show('panel');
    $('panelTitle').textContent = { shop: 'Patos', upgrades: 'Mejoras', missions: 'Misiones', settings: 'Ajustes', help: 'Cómo jugar' }[tab];
    this.render(); $('panelBody').scrollTop = 0; $('btnClose').focus({ preventScroll: true });
  },
  missionsHTML() {
    return Save.missions().map(m => `<div class="mission ${m.done ? 'done' : ''}"><span>${m.done ? 'Hecha' : num(m.value) + ' / ' + num(m.goal)}</span>${m.label}<div class="bar"><i style="width:${m.value / m.goal * 100}%"></i></div></div>`).join('');
  },
  render() {
    const S = Save.data, el = $('panelBody'); this.bank();
    if (this.tab === 'shop') el.innerHTML = '<div class="ducks">' + DUCKS.map(d => {
      const own = S.owned.includes(d.id), on = S.duck === d.id;
      return `<div class="duck ${on ? 'on' : ''}"><img src="${Game.thumbs[d.id]}" alt=""><b>${d.name}</b><button data-duck="${d.id}" class="${own ? '' : 'buy'}" ${on || (!own && S.corn < d.price) ? 'disabled' : ''}>${on ? 'Elegido' : own ? 'Elegir' : num(d.price) + ' maíz'}</button></div>`;
    }).join('') + '</div>';
    if (this.tab === 'upgrades') el.innerHTML = Object.entries(POWERS).map(([k, p]) => {
      const n = S.up[k] || 0, cost = UPGRADE_COST[n];
      return `<div class="row">${powerIcon(k)}<div><b>${p.name}</b><p>${p.text}. Dura ${Save.duration(k)} s.</p><div class="pips">${UPGRADE_COST.map((_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div></div>
      <button data-up="${k}" class="${cost ? 'buy' : ''}" ${!cost || S.corn < cost ? 'disabled' : ''}>${cost ? num(cost) + ' maíz' : 'Al máximo'}</button></div>`;
    }).join('');
    if (this.tab === 'missions') el.innerHTML = `<p>Tu multiplicador es <b>x${S.level}</b>. Completa las tres misiones para subirlo a x${S.level + 1} y ganar ${100 + 50 * S.level} de maíz.</p>` + this.missionsHTML();
    if (this.tab === 'settings') el.innerHTML = `
      <div class="set"><label for="setMusic">Música</label><input id="setMusic" type="range" min="0" max="1" step=".05" value="${S.music}"></div>
      <div class="set"><label for="setSfx">Efectos</label><input id="setSfx" type="range" min="0" max="1" step=".05" value="${S.sfx}"></div>
      <div class="set"><label for="setShadows">Sombras (quítalas si va lento)</label><input id="setShadows" type="checkbox" ${S.shadows ? 'checked' : ''}></div>
      <div class="set"><span>Borrar todo el progreso</span><button id="setReset">${this.confirmReset ? '¿Seguro? Borrar' : 'Borrar'}</button></div>`;
    if (this.tab === 'help') el.innerHTML = `<p>Huye del cocinero por el muelle y recoge todo el maíz que puedas.</p><br><div class="help">
      <kbd>← →</kbd><span>o desliza a los lados para cambiar de carril</span><kbd>↑</kbd><span>o desliza hacia arriba para saltar troncos y cajas</span>
      <kbd>↓</kbd><span>o desliza hacia abajo para pasar por debajo de los carteles</span><kbd>P</kbd><span>para hacer una pausa</span></div>
      <p>También valen WASD y la barra espaciadora. Con las rampas te subes a los carros de heno. Si rozas algo de lado tropiezas: el cocinero se acerca y, si vuelves a tropezar antes de que se aleje, te atrapa.</p><br><b>Potenciadores</b>` +
      Object.entries(POWERS).map(([k, p]) => `<div class="row" style="grid-template-columns:52px minmax(0,1fr)">${powerIcon(k)}<div><b>${p.name}</b><p>${p.text}.</p></div></div>`).join('');
  },
  hud(run, player) {
    $('score').textContent = num(run.score); $('runCorn').textContent = num(run.corn);
    $('mult').textContent = 'x' + Save.data.level * (player.has('double') ? 2 : 1);
    const on = Object.keys(POWERS).filter(k => player.has(k)), key = on.join();
    if (key !== this.pkey) { this.pkey = key; $('powers').innerHTML = on.map(k => `<div class="pw" style="--c:${POWERS[k].color}">${powerIcon(k)}<div class="bar"><i id="pw-${k}"></i></div></div>`).join(''); }
    for (const k of on) $('pw-' + k).style.width = Math.min(100, player.power[k] / Save.duration(k) * 100) + '%';
  },
  init() {
    const S = Save.data, click = (id, f) => $(id).addEventListener('click', () => { Sound.init(); Sound.play('click'); f(); });
    click('btnPlay', () => Game.start()); click('btnClose', () => { this.tab = null; this.show('menu'); });
    click('btnPause', () => Game.pause()); click('btnResume', () => Game.resume()); click('btnRestart', () => Game.start()); click('btnQuit', () => Game.menu());
    click('btnAgain', () => Game.start()); click('btnMenu', () => Game.menu()); click('btnRevive', () => Game.revive());
    document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { Sound.init(); Sound.play('click'); this.open(b.dataset.open); }));
    $('panelBody').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.duck) {
        const d = DUCKS.find(x => x.id === b.dataset.duck);
        if (!S.owned.includes(d.id)) { if (S.corn < d.price) return; S.corn -= d.price; S.owned.push(d.id); Sound.play('power'); }
        S.duck = d.id; Game.player.setDuck(d.id); Sound.play('quack');
      } else if (b.dataset.up) {
        const k = b.dataset.up, n = S.up[k] || 0, c = UPGRADE_COST[n]; if (!c || S.corn < c) return;
        S.corn -= c; S.up[k] = n + 1; Sound.play('power');
      } else if (b.id === 'setReset') { if (this.confirmReset) { Save.reset(); Game.player.setDuck('patito'); this.toast('Progreso borrado'); } this.confirmReset = !this.confirmReset; }
      Save.store(); this.render();
    });
    $('panelBody').addEventListener('input', e => {
      if (e.target.id === 'setMusic') S.music = +e.target.value; if (e.target.id === 'setSfx') S.sfx = +e.target.value;
      if (e.target.id === 'setShadows') { S.shadows = e.target.checked; Game.shadows(); }
      Sound.init(); Sound.volumes(); Save.store();
    });
    this.bank();
  },
};
