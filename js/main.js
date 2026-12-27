// Bucle principal, cámara, entrada y estados de la partida.
'use strict';
const Game = {
  mode: 'menu', time: 0, thumbs: {}, run: null, shake: 0, camT: 0, countdown: 0,
  init() {
    Save.load();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 2); r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
    this.makeThumbs();
    this.world = new World(this.scene); this.player = new Player(this.scene); this.buildFx(); this.shadows();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    addEventListener('resize', () => this.resize()); this.resize();
    UI.init(); this.bindInput();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); Sound.playing = false; } });
    $('btnPlay').disabled = false; $('btnPlay').textContent = 'Jugar';
    let last = performance.now();
    const loop = t => { requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; this.frame(dt); };
    requestAnimationFrame(loop);
  },
  shadows() { this.renderer.shadowMap.enabled = Save.data.shadows; this.world.sun.castShadow = Save.data.shadows; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); },
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 74 : 58; this.camera.updateProjectionMatrix(); },
  makeThumbs() {
    const c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setSize(224, 224, false);
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 20); cam.position.set(-1.7, 1.7, -3.9); cam.lookAt(0, 1, 0);
    const l = new THREE.DirectionalLight('#fff', 1.35); l.position.set(-3, 5, -4); s.add(l, new THREE.AmbientLight('#f0ecff', 1.85));
    for (const d of DUCKS) { const m = makeDuck(d.id); s.add(m); r.render(s, cam); this.thumbs[d.id] = c.toDataURL(); s.remove(m); }
    r.dispose(); r.forceContextLoss();
  },
  buildFx() {
    this.fx = new Builder().ball(.15, '#ffffff', 0, 0, 0, { seg: 10 }).instanced(MAT.puff, 90); this.scene.add(this.fx); this.parts = Array.from({ length: 90 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); this.fxi = 0;
    this.parts.forEach((_, i) => this.fx.setColorAt(i, new THREE.Color('#fff')));
  },
  burst(n, color, x, y, z, pow = 4) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { const k = this.fxi++ % 90, a = this.parts[k]; a.life = a.max = rnd(.35, .8); a.p.set(x, y, z); a.v.set(rnd(-pow, pow), rnd(1, pow * 1.3), rnd(-pow, pow)); this.fx.setColorAt(k, c); }
    this.fx.instanceColor.needsUpdate = true;
  },

  start() {
    document.activeElement?.blur();
    this.world.reset(); this.player.reset(); this.player.duck.rotation.set(0, 0, 0);
    this.run = { score: 0, corn: 0, banked: 0, time: 0, revives: 0 }; this.speed = 13; this.mode = 'play'; this.camT = this.calm ? 1 : 0; this.countdown = 0; $('count').classList.remove('on');
    UI.pkey = null; UI.show('play'); Sound.playing = true; Sound.play('quack'); this.world.generate(this.speed);
    if (!Save.data.played) { Save.data.played = true; UI.toast(matchMedia('(pointer:coarse)').matches ? 'Desliza el dedo para moverte, saltar y agacharte' : 'Usa las flechas para moverte, saltar y agacharte'); }
  },
  menu() { this.bankCorn(); this.mode = 'menu'; this.world.reset(); this.player.reset(); this.player.chefZ = 5.6; this.run = null; Sound.playing = false; UI.show('menu'); $('btnPlay').focus({ preventScroll: true }); },
  pause() {
    if (this.mode !== 'play') return;
    this.mode = 'pause'; this.countdown = 0; $('count').classList.remove('on'); Sound.playing = false; $('pauseMissions').innerHTML = UI.missionsHTML(); UI.show('pause'); $('btnResume').focus({ preventScroll: true });
  },
  resume() { if (this.mode !== 'pause') return; document.activeElement?.blur(); this.mode = 'play'; this.countdown = 2.4; UI.show('play'); Sound.playing = true; },
  bankCorn() { if (!this.run) return; Save.data.corn += this.run.corn - this.run.banked; this.run.banked = this.run.corn; Save.store(); },
  crash() {
    const p = this.player;
    this.mode = 'dead'; p.dead = 0; Sound.playing = false; Sound.play('crash'); this.shake = .5; this.burst(26, DUCK_LOOK[p.duckId].body, p.x, p.y + 1, -.3, 5);
    this.bankCorn(); const run = this.run, record = run.score > Save.data.best && run.score > 0;
    if (record) Save.data.best = Math.floor(run.score); Save.store();
    setTimeout(() => {
      if (this.mode !== 'dead' || this.run !== run) return;
      const cost = 100 * 2 ** run.revives, b = $('btnRevive');
      $('overTitle').textContent = pick(['¡Al horno!', '¡Cuac!', '¡A la cazuela!']);
      $('newRecord').hidden = !record; $('finalScore').textContent = num(run.score); $('finalDist').textContent = num(this.world.dist) + ' m'; $('finalCorn').textContent = num(run.corn); $('finalBest').textContent = num(Save.data.best);
      b.textContent = `Revivir por ${num(cost)} de maíz`; b.hidden = Save.data.corn < cost; run.cost = cost;
      UI.show('over'); $('btnAgain').focus({ preventScroll: true });
    }, 1100);
  },
  revive() {
    if (this.mode !== 'dead' || Save.data.corn < this.run.cost) return;
    Save.data.corn -= this.run.cost; this.run.revives++; Save.store(); document.activeElement?.blur();
    const p = this.player; this.world.clearAhead(35); p.duck.rotation.set(0, 0, 0); p.duck.position.set(0, 0, 0);
    Object.assign(p, { x: p.lane * LANE, y: 0, vy: 0, air: false, slide: 0, inv: 2, dive: 0, pond: 0, stumble: 0, chase: 1, dead: 0, power: {} });
    this.mode = 'play'; this.countdown = 2.4; Sound.playing = true; UI.show('play');
  },
  collect(kind) {
    const p = this.player, w = this.world, dur = Save.duration(kind);
    p.power[kind] = dur; Sound.play('power'); UI.toast(POWERS[kind].name); Save.progress('power', 1); this.burst(14, POWERS[kind].color, p.x, p.y + 1, -.5);
    if (kind === 'swim') { p.enterPond(); w.pondCorn(p.pond, w.dist + this.speed * .95, w.dist + this.speed * dur - 3); }
  },

  play(dt) {
    if (this.countdown > 0) {
      const a = Math.ceil(this.countdown / .8); this.countdown -= dt; const b = Math.ceil(this.countdown / .8);
      if (a !== b && b > 0) Sound.play('tick'); $('count').textContent = b; $('count').classList.toggle('on', this.countdown > 0); return;
    }
    const w = this.world, p = this.player, run = this.run;
    run.time += dt; this.speed = 13 + 17 * (1 - Math.exp(-w.dist / 1900));
    const n = Math.max(1, Math.ceil(this.speed * dt / .3)), h = dt / n, before = w.dist;
    let hit = null;
    for (let i = 0; i < n && !hit; i++) { w.dist += this.speed * h; hit = p.step(h, w); }
    const ds = w.dist - before; w.dist = before; w.update(dt, this.time, ds); w.generate(this.speed);

    run.score += ds * Save.data.level;
    Save.progress('dist', w.dist);
    const kids = p.has('family') ? p.kids : [], pop = w.pop = p.has('popcorn'), cy = p.y + (p.slide > 0 ? .4 : .8);
    w.corn = w.corn.filter(c => {
      const z = c.d - w.dist;
      const mine = Math.abs(z) < .9 && Math.abs(c.x - p.x) < 1 && Math.abs(c.y - cy) < 1.15;
      if (mine || kids.some(k => Math.abs(z + KID_Z) < .9 && Math.abs(c.x - k.position.x) < 1 && c.y > k.position.y - .6 && c.y < k.position.y + 2.7)) {
        const n = pop ? 2 : 1; run.corn += n; if (pop) run.score += 5 * Save.data.level;
        Sound.play('corn'); this.burst(pop ? 6 : 3, pop ? '#ffffff' : '#ffd93b', c.x, c.y, -z, pop ? 3.4 : 2.4); Save.progress('corn', n); Save.progress('runCorn', run.corn); return false;
      }
      return true;
    });
    w.items = w.items.filter(o => { if (Math.abs(o.d - w.dist) < 1.1 && Math.abs(o.x - p.x) < 1.2 && Math.abs(o.y - cy) < 1.7) { w.release(o); this.collect(o.kind); return false; } return true; });
    const name = w.applyBiome(w.dist); if (name) UI.toast(name);

    if (p.flapped) { p.flapped = false; this.burst(7, '#ffffff', p.x, p.y + .6, .2, 2.6); }
    if (p.splash) { p.splash = false; this.burst(16, '#ffffff', p.x, WATER_Y + .1, 0, 4); this.burst(8, '#8fe6f5', p.x, WATER_Y + .1, 0, 5); }
    if (p.pond && !p.air && (this.foam = (this.foam || 0) - dt) < 0) { this.foam = .06; this.burst(1, '#ffffff', p.x + rnd(-.6, .6), WATER_Y + .05, .6, 1.5); }
    if (hit) {
      if (p.has('ring')) { p.bounce(); this.shake = .2; Sound.play('boing'); this.burst(11, '#e0303c', p.x, p.y + .8, 0, 5); this.burst(11, '#ffffff', p.x, p.y + .8, 0, 5); }
      else if (hit === 'crash' || p.stumble > 0) this.crash();
      else { p.stumble = 5; p.rebound = .3; this.shake = .25; Sound.play('bump'); this.burst(8, DUCK_LOOK[p.duckId].body, p.x, p.y + 1, 0); }
    }
    UI.hud(run, p);
  },

  frame(dt) {
    this.time += dt; const p = this.player, w = this.world;
    if (this.mode === 'pause') { this.renderer.render(this.scene, this.camera); return; }
    const frozen = this.countdown > 0; if (this.mode !== 'play') w.pop = false;
    if (this.mode === 'play') this.play(dt);
    if (this.mode !== 'play' || frozen) w.update(dt, this.time, 0);
    if (!frozen) { p.animate(dt, this.time, this.speed || 13, this.mode); p.animateChef(dt, this.time, this.mode); p.animateKids(dt, this.time, w, this.mode); }
    this.fxStep(dt); this.moveCamera(dt); this.watchFps(dt);
    this.renderer.render(this.scene, this.camera);
  },
  fxStep(dt) {
    const m = w4;
    this.parts.forEach((a, i) => { if (a.life > 0) { a.life -= dt; a.v.y -= 11 * dt; a.p.addScaledVector(a.v, dt); } const s = Math.max(0, a.life / (a.max || 1)); m.makeScale(s, s, s).setPosition(a.p); this.fx.setMatrixAt(i, m); });
    this.fx.instanceMatrix.needsUpdate = true;
  },
  moveCamera(dt) {
    const c = this.camera, p = this.player, menu = this.mode === 'menu', tall = innerWidth < innerHeight;
    this.camT = menu ? 0 : Math.min(1, this.camT + dt / 1.1);
    const e = this.camT * this.camT * (3 - 2 * this.camT);
    // gira alrededor del pato: de frente (menú) a espaldas (carrera)
    const panel = document.body.dataset.screen === 'panel', side = !tall && innerWidth >= 760;
    const off = side ? (panel ? -1.7 : 1.3) : 0, rad = (tall ? 5.2 : 5.4) + (tall ? .9 : .6) * e, ang = Math.PI * (1 - e) - (1 - e) * .35;
    const py = Math.max(p.y, SWIM_Y), fy = py > 2 ? py * .8 : py * .35; this.cy = this.cy === undefined ? fy : this.cy + (fy - this.cy) * Math.min(1, dt * 6);
    this.off = this.off === undefined ? off : this.off + (off - this.off) * Math.min(1, dt * 7);
    const near = this.mode === 'play' && (p.chase > 0 || p.stumble > 0) ? 1 : 0;
    this.back = (this.back || 0) + (near - (this.back || 0)) * Math.min(1, dt * 3);
    const px = p.x * (.78 + .14 * Math.min(1, Math.max(0, Math.abs(p.x) - LANE) / 3)) * e, x = px + Math.sin(ang) * rad + this.off * (1 - e), y = 1.9 + (tall ? 2.9 : 2.4) * e + this.cy + this.back * .7 * e, z = Math.cos(ang) * rad + this.back * 1.3 * e;
    const low = tall ? (panel ? -.75 : .55) : 1.25;
    this.shake = Math.max(0, this.shake - dt); const s = this.calm ? 0 : this.shake * .5;
    c.position.set(x + rnd(-s, s), y + rnd(-s, s), z);
    c.lookAt(px + this.off * (1 - e), low + (1.3 - low) * e + this.cy, -5.5 * e);
    bend.uBend.value.x = this.mode === 'menu' ? 0 : Math.sin(this.world.dist / 170) * .0013 * e;
    this.world.sun.position.z = -9 + 16 * (2 * e - 1); // la luz siempre cae del lado de la cámara
    this.world.sky.position.copy(c.position); this.world.hills.position.set(c.position.x, 0, c.position.z);
  },
  // Si el equipo va justo, baja la resolución.
  watchFps(dt) {
    this.ft = (this.ft || .016) * .97 + dt * .03; this.fc = (this.fc || 0) + 1;
    if (this.fc > 150 && this.ft > .028 && this.ratio > .75) { this.ratio = Math.max(.75, this.ratio * .8); this.fc = 0; this.resize(); }
  },

  bindInput() {
    const keys = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
    const act = a => { if (this.mode === 'play' && this.countdown <= 0) this.player.input(a); };
    addEventListener('keydown', e => {
      if (e.code === 'KeyP' || e.code === 'Escape') { if (document.body.dataset.screen === 'panel') $('btnClose').click(); else if (this.mode === 'play') this.pause(); else if (this.mode === 'pause') this.resume(); return; }
      if (this.mode === 'play' && keys[e.code]) { e.preventDefault(); if (!e.repeat) act(keys[e.code]); }
    });
    let s = null; const v = $('view');
    v.addEventListener('pointerdown', e => { s = { x: e.clientX, y: e.clientY }; try { v.setPointerCapture(e.pointerId); } catch (err) { /* puntero ya suelto */ } });
    v.addEventListener('pointermove', e => {
      if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
      act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); s = null;
    });
    for (const n of ['pointerup', 'pointercancel']) v.addEventListener(n, () => { s = null; });
  },
};
const w4 = new THREE.Matrix4();
try { Game.init(); } catch (e) { console.error(e); $('btnPlay').textContent = 'Tu navegador no admite WebGL'; }
