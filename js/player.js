// Movimiento, físicas, choques y animación del pato y del cocinero.
'use strict';
const GRAV = 40, JUMP = 13, SUPER = 18, FLY_Y = 6.1;

class Player {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 18), bubbleMaterial('#7fdcff'));
    this.bubble.position.y = 1; this.group.add(this.bubble);
    this.chef = makeChef(); scene.add(this.chef);
    this.setDuck(Save.data.duck); this.reset();
  }
  setDuck(id) { if (this.duck) this.group.remove(this.duck); this.duck = makeDuck(id); this.group.add(this.duck); this.duckId = id; }
  reset() {
    Object.assign(this, { lane: 0, prev: 0, x: 0, y: 0, vy: 0, air: false, slide: 0, buffer: 0, want: false, inv: 0, stumble: 0, rebound: 0, chase: 2.2, power: {}, dead: 0, onCart: false, phase: 0, chefZ: 3.4, squash: 0, wasAir: false });
  }
  has(k) { return this.power[k] > 0; }

  input(a) {
    if (a === 'left' || a === 'right') {
      const l = this.lane + (a === 'left' ? -1 : 1);
      if (l < -1 || l > 1) return;
      this.prev = this.lane; this.lane = l; Sound.play('lane');
    } else if (a === 'up') this.buffer = .16;
    else if (a === 'down' && !this.has('wings')) {
      if (this.air) { this.vy = -26; this.want = true; } else this.startSlide();
    }
  }
  startSlide() { this.slide = .72; this.want = false; Sound.play('slide'); Save.progress('slide', 1); }

  // Altura del suelo bajo el pato: muelle, rampa o techo de carro.
  floor(world) {
    let h = 0; this.overCart = false;
    for (const o of world.obs) {
      if (!(o.spec.ramp || o.spec.solidTop) || Math.abs(this.x - o.x) > o.spec.hw + .25) continue;
      const t = world.dist - o.d; if (t < -.35 || t > o.spec.len + .3) continue;
      const top = o.spec.ramp ? 2.2 * Math.max(0, Math.min(1, (t + .3) / o.spec.len)) : o.spec.y1;
      if (this.y >= top - .6 && top > h) { h = top; if (o.spec.solidTop) this.overCart = true; }
    }
    return h;
  }

  // Devuelve 'crash', 'bump' o null.
  step(dt, world) {
    for (const k in this.power) if (this.power[k] > 0) { this.power[k] -= dt; if (this.power[k] <= 0 && k === 'wings') { this.inv = 1.2; this.vy = 0; this.air = true; } }
    this.inv = Math.max(0, this.inv - dt); this.stumble = Math.max(0, this.stumble - dt); this.chase = Math.max(0, this.chase - dt);
    this.buffer -= dt; this.rebound -= dt;
    const tx = this.lane * LANE, dx = tx - this.x; this.x += Math.sign(dx) * Math.min(Math.abs(dx), 14.5 * dt);
    this.slide = Math.max(0, this.slide - dt);

    if (this.has('wings')) { this.y += (FLY_Y - this.y) * Math.min(1, dt * 5); this.air = true; this.vy = 0; this.slide = 0; return null; }
    const g = this.floor(world);
    if (!this.air) {
      if (this.y > g + .35) { this.air = true; this.vy = 0; } else this.y = g;
      if (this.buffer > 0) {
        this.buffer = 0; this.air = true; this.slide = 0; this.want = false; this.vy = this.has('boots') ? SUPER : JUMP;
        Sound.play('jump'); if (Math.random() < .35) Sound.play('quack'); Save.progress('jump', 1);
      }
    }
    if (this.air) {
      this.vy -= GRAV * dt; this.y += this.vy * dt;
      if (this.y <= g && this.vy <= 0) { this.y = g; this.air = false; this.vy = 0; if (this.want) this.startSlide(); }
    }
    const cart = this.overCart && !this.air;
    if (cart && !this.onCart) Save.progress('top', 1);
    this.onCart = cart || (this.onCart && this.air && this.y > 1.5);

    const h = this.slide > 0 ? .85 : 1.55, lo = this.y + .15, hi = this.y + h;
    for (const o of world.obs) {
      const s = o.spec, t = world.dist - o.d;
      if (t < -.4 || t > s.len + .3 || Math.abs(this.x - o.x) > s.hw + .3 || lo > s.y1 || hi < s.y0) continue;
      if (s.ramp && Math.abs(this.lane * LANE - o.x) < .1) continue; // por delante se sube
      if (s.solidTop && this.y >= s.y1 - .6) continue;
      if (this.rebound > 0 && this.lane !== o.lane) continue; // ya se está apartando
      if (this.inv > 0) { this.inv = Math.max(this.inv, .1); continue; }
      const side = Math.abs(this.x - o.x) > .9 && t > .5 && this.lane !== this.prev;
      if (side) { const l = this.prev; this.prev = this.lane; this.lane = o.lane === this.lane ? l : this.lane; return 'bump'; }
      return 'crash';
    }
    return null;
  }

  animate(dt, time, speed, mode) {
    const d = this.duck, run = mode === 'play', fly = this.has('wings');
    this.group.position.set(this.x, this.y, 0);
    this.phase += dt * (run ? 7 + speed * .42 : 3);
    const p = this.phase, k = Math.min(1, dt * 14), to = (o, a, v) => { o[a] += (v - o[a]) * k; };
    const lean = this.lane * LANE - this.x;
    this.bubble.visible = this.has('bubble') || this.inv > .3 && mode === 'play' && !fly;
    this.bubble.scale.setScalar(1 + Math.sin(time * 6) * .03);
    d.legs.forEach(l => { l.boot.visible = this.has('boots'); });
    if (mode === 'dead') {
      this.dead += dt; const f = Math.min(1, this.dead * 3.2);
      d.rotation.set(1.5 * f, 0, 0); d.position.set(0, .35 * f + Math.sin(f * Math.PI) * .8, .7 * f); d.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * 1.4 * f; });
      return;
    }
    d.position.set(0, 0, 0);
    d.visible = !(this.inv > 0 && !fly && run && Math.sin(time * 40) > .5);
    if (!run) { // menú: respira y mira
      to(d.rotation, 'x', 0); to(d.rotation, 'z', 0); to(d.rotation, 'y', Math.sin(time * .7) * .25);
      d.rig.position.y = Math.sin(time * 3) * .025; d.rig.rotation.z = 0; d.head.rotation.set(0, Math.sin(time * .9) * .35, Math.sin(time * 1.4) * .08);
      const flap = Math.max(0, Math.sin(time * .8) - .85) * 6 * Math.abs(Math.sin(time * 16));
      d.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (.05 + flap); }); d.legs.forEach(l => { l.rotation.x = 0; }); d.scale.set(1, 1, 1); return;
    }
    to(d.rotation, 'y', -lean * .35); to(d.rotation, 'z', -lean * .13);
    const sl = this.slide > 0;
    to(d.rotation, 'x', fly ? -.55 : sl ? -.2 : this.air ? this.vy * .022 : -.12);
    // estirar en el aire y aplastar al caer
    if (this.wasAir && !this.air) this.squash = 1; this.wasAir = this.air; this.squash = Math.max(0, this.squash - dt * 6);
    const st = this.air && !fly ? Math.min(.22, Math.abs(this.vy) * .017) : -this.squash * .3;
    to(d.scale, 'y', sl ? .48 : 1 + st); to(d.scale, 'x', sl ? 1.18 : 1 - st * .6); to(d.scale, 'z', sl ? 1 : 1 - st * .4);
    d.rig.rotation.z = this.air || sl ? 0 : Math.sin(p) * .15; d.rig.position.y = this.air || sl ? 0 : Math.abs(Math.cos(p)) * .1;
    d.head.rotation.set(sl ? .1 : fly ? .4 : 0, 0, -d.rig.rotation.z * .8);
    const flap = fly ? .7 + Math.sin(time * 17) * .75 : this.air ? .8 + Math.sin(time * 32) * .6 : .12 + Math.abs(Math.sin(p)) * .15;
    d.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * flap; });
    d.legs.forEach((l, i) => { l.rotation.x = sl || fly ? 1.2 : this.air ? .5 : Math.sin(p + i * Math.PI) * .95; });
  }

  animateChef(dt, time, mode) {
    const c = this.chef, near = this.chase > 0 || this.stumble > 0;
    const goal = mode === 'dead' ? 1.7 : mode === 'play' ? (near ? 1.9 : 11) : 5.6;
    this.chefZ += (goal - this.chefZ) * Math.min(1, dt * (goal < this.chefZ ? 5 : 1.1));
    // al lado del pato, nunca delante: no debe tapar la pista
    if (mode === 'play' && Math.abs(this.x) > 1) this.chefSide = this.x > 0 ? -1 : 1;
    const side = this.chefSide || 1, tx = mode === 'menu' ? -1.6 : this.x + side * (mode === 'dead' ? 1.3 : 1.55);
    c.scale.setScalar(c.scale.x + ((mode === 'menu' ? 1 : .72) - c.scale.x) * Math.min(1, dt * 5));
    c.position.x += (tx - c.position.x) * Math.min(1, dt * 5); c.position.z = this.chefZ; c.visible = this.chefZ < 9;
    const p = time * (mode === 'play' ? 13 : 3), sw = mode === 'play' ? .9 : 0;
    c.position.y = mode === 'play' ? Math.abs(Math.sin(p)) * .14 : 0; c.rotation.y = mode === 'play' ? 0 : .25; c.rotation.z = Math.sin(p) * .05;
    c.legs.forEach((l, i) => { l.rotation.x = Math.sin(p + i * Math.PI) * sw; });
    c.arms[0].rotation.x = mode === 'play' ? Math.sin(p) * .8 : .2; c.arms[1].rotation.x = mode === 'dead' ? 1 + Math.sin(time * 6) * .3 : mode === 'menu' ? .35 + Math.sin(p) * .08 : 1.1 + Math.sin(p) * .35;
  }
}
