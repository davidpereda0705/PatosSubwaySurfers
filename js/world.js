// Muelle, estanque, decorado, ambientes y generación de la pista.
'use strict';
const WATER_Y = -.85, POND = [5.4, 7.2]; // superficie del estanque y calles para nadar a cada lado del muelle
const LANE = 2.4, CHUNK = 40, CHUNKS = 5, BIOME_LEN = 500;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];

const BIOMES = [
  { name: 'El estanque', top: '#35b0f5', low: '#c4f1fb', grass: '#97dd45', leaf: '#74d043', water: '#4be3f2', wood: '#ffffff', sun: '#fff3d6', sunI: 1.35, amb: 1.85, hill: '#7fc79a', glow: '#fff0b0', bits: '#ffffff', fall: -.3 },
  { name: 'Otoño', top: '#e2703a', low: '#ffd9a0', grass: '#d9b04a', leaf: '#ff8a2a', water: '#c98a6a', wood: '#ffdcb8', sun: '#ffc27a', sunI: 1.5, amb: 1.7, hill: '#c9764a', glow: '#ffe08a', bits: '#ff7a1a', fall: -1.6 },
  { name: 'Noche de luciérnagas', night: true, top: '#0c1445', low: '#3a4a8c', grass: '#3f7a5a', leaf: '#3a7a68', water: '#23407a', wood: '#9aa4d8', sun: '#a9bcff', sunI: 1.1, amb: 1.7, hill: '#26356b', glow: '#ffd95a', bits: '#f4ff7a', fall: .35 },
  { name: 'Invierno', top: '#6fa8dc', low: '#eef6fb', grass: '#f4f8ff', leaf: '#dfeefa', water: '#8cc4dc', wood: '#e8eef8', sun: '#ffffff', sunI: 1.05, amb: 1.95, hill: '#c4d8ea', glow: '#fff0b0', bits: '#ffffff', fall: -2.2 },
];
const COLOR_KEYS = ['top', 'low', 'grass', 'leaf', 'water', 'wood', 'sun', 'hill', 'glow', 'bits'];
const WHITE = new THREE.Color('#ffffff');
for (const b of BIOMES) for (const k of COLOR_KEYS) b[k] = new THREE.Color(b[k]);

class World {
  constructor(scene) {
    this.scene = scene;
    this.track = new THREE.Group(); scene.add(this.track);
    this.dist = 0;
    this.obs = []; this.corn = []; this.items = []; this.pool = {};
    scene.fog = new THREE.Fog('#ffffff', 45, 125);

    this.hemi = new THREE.AmbientLight('#f0ecff', 1.8); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffffff', 2.5);
    sun.position.set(-9, 17, 7); sun.target.position.set(0, 0, -9); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 26, bottom: -18, near: 1, far: 60 });
    scene.add(sun, sun.target);

    this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top, low; varying vec3 dir; void main(){ vec3 d = normalize(dir); float a = atan(d.x, d.z), h = (d.y + .012 * sin(a * 9.) + .006 * sin(a * 23.)) * 13., s = floor(h), w = fwidth(h); h = s + smoothstep(1. - w, 1., h - s); gl_FragColor = vec4(mix(low, top, clamp(h / 5., 0., 1.)),1.);\n#include <colorspace_fragment>\n}' });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), this.skyMat); scene.add(this.sky);
    this.buildClouds(); this.buildHills(); this.buildWater(); this.buildBits();

    this.chunks = Array.from({ length: CHUNKS }, (_, i) => { const g = this.buildChunk(i); this.track.add(g); return g; });
    this.cornMesh = cornModel().instanced(MAT.corn, 260); this.cornMesh.castShadow = true; scene.add(this.cornMesh);
    this.popMesh = popcornModel().instanced(MAT.puff, 260); this.popMesh.castShadow = true; scene.add(this.popMesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
    this.reset();
  }

  buildClouds() { // sol y nubes pintados, fijos en el cielo
    const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }); };
    const put = (mat, a, y, r, w, h, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(Math.sin(a) * r, y, -Math.cos(a) * r); m.rotation.y = -a; m.renderOrder = order; this.sky.add(m); };
    this.sunMat = paint(256, 256, g => {
      g.translate(128, 128); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = INK; g.fillStyle = '#ffffff';
      g.beginPath(); for (let i = 0; i < 28; i++) { const r = i % 2 ? 86 : 116, a = i / 28 * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill();
      g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill();
    });
    this.moonMat = paint(256, 256, g => {
      const path = () => { g.beginPath(); g.arc(128, 128, 92, -.9, 2.47, false); g.quadraticCurveTo(150, 150, 128 + Math.cos(-.9) * 92, 128 + Math.sin(-.9) * 92); g.closePath(); };
      g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = INK; path(); g.stroke(); g.fillStyle = '#fff3c0'; g.fill();
    });
    this.cloudMats = [[[70, 118, 42], [130, 84, 60], [200, 74, 66], [262, 100, 52], [318, 124, 38]], [[64, 120, 36], [122, 92, 54], [186, 108, 44], [250, 88, 56], [312, 122, 36]]].map(blobs => paint(384, 192, g => {
      const shape = grow => { g.beginPath(); for (const [x, y, r] of blobs) { g.moveTo(x + r + grow, y); g.arc(x, y, r + grow, 0, 7); } g.rect(66 - grow, 118, 252 + grow * 2, 44 + grow); g.fill(); };
      g.fillStyle = INK; shape(6); g.fillStyle = '#c9ddf2'; shape(0);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#ffffff'; g.translate(-7, -17);
      g.beginPath(); for (const [x, y, r] of blobs) { g.moveTo(x + r - 5, y); g.arc(x, y, r - 5, 0, 7); } g.fill();
    }));
    put(this.sunMat, .42, 62, 285, 62, 62, 1); put(this.moonMat, .36, 52, 285, 50, 50, 1);
    [[-.62, 58, 88], [-.2, 74, 64], [.2, 50, 74], [.74, 66, 92], [1.3, 60, 90], [2, 66, 100], [2.6, 52, 84], [3.15, 78, 96], [3.7, 56, 92], [4.3, 70, 100], [5, 60, 90]].forEach(([a, y, w], i) => put(this.cloudMats[i % 2], a, y, 262, w, w / 2, 2));
  }

  buildHills() {
    this.hills = new THREE.Group(); this.scene.add(this.hills);
    this.hillMats = [.0, .35].map(() => new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide }));
    this.ridgeMats = this.hillMats.map(m => m.clone()); // línea de tinta sobre la cresta
    [[230, 30, 5], [190, 19, 8]].forEach(([r, h, f], k) => {
      const n = 120, p = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, y = h * (.55 + .28 * Math.sin(a * f + k) + .17 * Math.sin(a * (f * 2 + 3)));
        p.push(Math.cos(a) * r, -60, Math.sin(a) * r, Math.cos(a) * r, y - 6, Math.sin(a) * r);
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
      const ridge = new THREE.Mesh(g, this.ridgeMats[k]); ridge.position.y = 1.1 - k * .15; ridge.scale.set(1.004, 1, 1.004);
      this.hills.add(new THREE.Mesh(g, this.hillMats[k]), ridge);
    });
  }

  buildWater() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, 256, 256); g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const x = rnd(20, 200), y = rnd(10, 246), w = rnd(14, 44);
      g.strokeStyle = i % 3 ? '#ffffff' : '#aeb6c0'; g.lineWidth = rnd(5, 8);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 7, x + w, y); g.stroke();
    }
    const t = this.waterTex = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 24); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
    this.waterMat = toon({ map: t });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(200, 240, 1, 60), this.waterMat);
    w.rotation.x = -Math.PI / 2; w.position.y = WATER_Y; w.receiveShadow = true; w.frustumCulled = false; this.scene.add(w);
  }

  buildBits() { // pelusas, hojas, luciérnagas o nieve
    const n = 160; this.bitPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.bitPos.set([rnd(-22, 22), rnd(0, 14), rnd(-50, 12)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.bitPos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 14, 0, 7); x.fill();
    this.bitMat = new THREE.PointsMaterial({ size: .17, map: new THREE.CanvasTexture(c), transparent: true, opacity: .85, depthWrite: false });
    this.bits = new THREE.Points(g, this.bitMat); this.bits.frustumCulled = false; this.scene.add(this.bits);
  }

  buildChunk(k) {
    const wood = new Builder(), grass = new Builder(), leaf = new Builder(), solid = new Builder(), glow = new Builder();
    const tones = [['#d79a5c', '#cd8f52', '#dda468'], ['#e6b378', '#dfaa6e', '#ecbb82']];
    wood.box(7.4, .04, CHUNK, '#6b3d22', 0, -.2, -CHUNK / 2, { ink: 0 }); // fondo oscuro: las juntas parecen líneas dibujadas
    for (let i = 0; i < CHUNK; i++) for (let l = -1; l <= 1; l++)
      wood.box(LANE - .1, .2, .93, pick(tones[l ? 0 : 1]), l * LANE, -.1, -i - .5, { ink: 0 });
    for (const s of [-1, 1]) {
      wood.box(.22, .34, CHUNK, '#8f5a2c', s * 3.72, -.06, -CHUNK / 2).box(.1, .1, CHUNK, '#6e4220', s * 1.2, -.13, -CHUNK / 2, { ink: 0 });
      for (let z = 2.5; z < CHUNK; z += 5) {
        wood.cyl(.17, .19, 1.7, '#8f5a2c', s * 3.95, -.1, -z, { seg: 8 }).cyl(.2, .2, .1, '#fff4dc', s * 3.95, .78, -z, { seg: 8 });
      }
      const lz = s > 0 ? 10 : 30; // farolas alternas
      solid.cyl(.09, .13, 4, '#2f4a50', s * 4.35, 1.4, -lz, { seg: 8 }).box(.9, .09, .09, '#2f4a50', s * 4.0, 3.4, -lz).cone(.36, .26, '#2f4a50', s * 3.65, 3.3, -lz, { seg: 8 });
      glow.ball(.23, '#ffffff', s * 3.65, 3.06, -lz, { seg: 10 });
      // orilla
      grass.box(70, 1.4, CHUNK, '#e6f2dc', s * 46.4, -.55, -CHUNK / 2, { ink: 0 }).box(2.4, 1, CHUNK, '#f0dca0', s * 11, -.75, -CHUNK / 2, { rz: s * .3, ink: 0 });
      for (let i = 0; i < 9; i++) grass.cyl(1, 1, .02, '#c6e3b4', s * rnd(14, 34), .155, -rnd(3, CHUNK - 3), { sx: rnd(1, 2.6), sz: rnd(.6, 1.4), ink: 0 }); // manchas planas de hierba
      for (let i = 0; i < 9; i++) this.plant(s, i, leaf, solid);
      for (let i = 0; i < 7; i++) { // nenúfares
        const x = s * rnd(5.2, 9.4), z = -rnd(1, CHUNK - 1), r = rnd(.35, .7);
        leaf.cyl(r, r, .05, pick(['#bfe8a0', '#a5dc88']), x, -.8, z, { seg: 14, ink: .4 });
        if (Math.random() < .45) for (let p = 0; p < 6; p++) solid.ball(.13, p % 2 ? '#ff9ac0' : '#ffc4da', x + Math.cos(p * 1.05) * .13, -.66, z + Math.sin(p * 1.05) * .13, { sy: 1.5, seg: 8 });
      }
      for (let i = 0; i < 5; i++) { // juncos
        const x = s * rnd(9.2, 10.2), z = -rnd(1, CHUNK - 1);
        for (let j = 0; j < 4; j++) { const h = rnd(1.1, 2), dx = rnd(-.35, .35), dz = rnd(-.35, .35); leaf.cyl(.03, .05, h, '#c8e0a0', x + dx, h / 2 - .85, z + dz, { rz: dx * .3, seg: 5 }); solid.cyl(.085, .085, .4, '#6e3f1c', x + dx, h - .85, z + dz, { seg: 7 }); }
      }
      if (Math.random() < .7) { // familia de patos nadando
        const x = s * rnd(8.5, 8.9), z = -rnd(6, CHUNK - 6);
        for (let i = 0; i < 4; i++) { const r = i ? .2 : .36, zz = z + i * .75 + (i ? .3 : 0), c = i ? '#ffd23f' : '#f4f1e6';
          solid.ball(r, c, x, -.75 + r * .4, zz, { sz: 1.4, seg: 10 }).ball(r * .62, c, x, -.75 + r * 1.4, zz - r * .8, { seg: 10 }).ball(r * .3, '#ff7a1a', x, -.75 + r * 1.3, zz - r * 1.5, { sy: .5, seg: 8 }); }
      }
    }
    if (k % 2 === 0) this.house(solid, glow, k % 4 ? -1 : 1);
    const g = new THREE.Group();
    g.add(wood.mesh(MAT.wood, false), grass.mesh(MAT.grass, false), leaf.mesh(MAT.leaf), solid.mesh(), glow.mesh(MAT.glow, false));
    g.traverse(m => { m.frustumCulled = false; });
    return g;
  }

  plant(s, i, leaf, solid) {
    const x = s * rnd(13.5, i % 3 ? 24 : 36), z = -(i + rnd(.1, .9)) * CHUNK / 9, k = rnd(.85, 1.4), tone = pick(['#ffffff', '#e2f2d4', '#cfe6c0']);
    const type = Math.random();
    if (type < .5) { // árbol redondo
      solid.cyl(.22 * k, .34 * k, 2.6 * k, '#7a4c2a', x, 1.3 * k, z, { seg: 8 });
      leaf.ball(1.6 * k, tone, x, 3.6 * k, z, { seg: 12 }).ball(1.15 * k, tone, x + .95 * k, 3 * k, z + .5, { seg: 10 }).ball(1.1 * k, '#c4dfb2', x - .9 * k, 3.1 * k, z - .3, { seg: 10 });
    } else if (type < .75) { // pino
      solid.cyl(.2 * k, .28 * k, 1.4 * k, '#6b4226', x, .7 * k, z, { seg: 8 });
      for (let j = 0; j < 3; j++) leaf.cone((1.55 - j * .38) * k, 1.8 * k, j % 2 ? tone : '#b8d8a8', x, (1.9 + j * 1.05) * k, z, { seg: 10 });
    } else { // arbusto con flores
      leaf.ball(.9 * k, tone, x, .6, z, { sy: .8, seg: 10 }).ball(.7 * k, '#cfe6c0', x + .8 * k, .5, z + .2, { sy: .8, seg: 10 });
      const c = pick(['#ff6f91', '#ffd23f', '#ffffff']); for (let j = 0; j < 6; j++) solid.ball(.12, c, x + Math.cos(j * 1.05) * .8 * k, .9 + (j % 3) * .15, z + Math.sin(j * 1.05) * .7 * k, { seg: 6 });
    }
  }

  house(solid, glow, s) {
    const x = s * 16.5, z = -20, c = pick(['#f7f0de', '#ffd3b8', '#cfe8f0']);
    solid.box(5, 3.4, 6, c, x, 1.7, z).box(.12, 1.9, 1.1, '#8a4a22', x - s * 2.52, .95, z)
      .box(3.9, .28, 6.9, '#c8432f', x - s * 1.45, 4.35, z, { rz: s * .7 }).box(3.9, .28, 6.9, '#a93424', x + s * 1.45, 4.35, z, { rz: -s * .7 })
      .cone(2.5, 2, c, x, 4.35, z, { seg: 4, ry: Math.PI / 4, sz: 1.6 }).box(.7, 1.8, .7, '#b0664a', x + s * .8, 5.4, z + 1.5);
    for (const dz of [-1.9, 1.9]) { glow.box(.1, 1, 1, '#ffffff', x - s * 2.53, 1.9, z + dz); solid.box(.14, .1, 1.2, '#fff', x - s * 2.55, 1.9, z + dz).box(.14, 1.2, .1, '#fff', x - s * 2.55, 1.9, z + dz); }
  }

  reset() {
    for (const o of this.obs) this.release(o); for (const o of this.items) this.release(o);
    this.obs = []; this.items = []; this.corn = [];
    this.pop = false;
    this.dist = 0; this.chunks.forEach((c, i) => { c.d = -80 + i * CHUNK; c.position.z = -c.d; });
    this.nextRow = 42; this.safe = 0; this.busy = [0, 0, 0]; this.hot = [0, 0, 0]; this.powerAt = 130; this.rows = 0;
    this.biome = -1; this.applyBiome(0);
  }

  get(type, make) {
    const m = this.pool[type]?.pop() || make(); m.visible = true; this.track.add(m); return m;
  }
  release(o) { this.track.remove(o.mesh); (this.pool[o.type] ||= []).push(o.mesh); }

  addOb(type, lane, d) {
    const o = { type, lane, x: lane * LANE, base: d, d, spec: OBST[type], mesh: this.get(type, OBST[type].make) };
    o.mesh.position.set(o.x, 0, -d); this.obs.push(o); return o;
  }
  addCorn(lane, d, y = .7) { if (this.corn.length < 255) this.corn.push({ x: lane * LANE, y, d }); }
  addPower(kind, lane, d, y = 1.1) {
    const mesh = this.get('p-' + kind, () => makePower(kind)); mesh.position.set(lane * LANE, y, -d);
    this.items.push({ type: 'p-' + kind, kind, x: lane * LANE, y, d, mesh });
  }

  // Cada fila garantiza un carril libre ("safe") alcanzable desde la fila anterior.
  generate(speed) {
    while (this.nextRow < this.dist + 130) {
      const d = this.nextRow, gap = Math.min(36, Math.max(20, speed * 1.12 + 4)), hard = Math.min(1, d / 1800);
      const free = [-1, 0, 1].filter(l => Math.abs(l - this.safe) <= 1 && this.busy[l + 1] <= d - gap + 4);
      const prev = this.safe;
      if (Math.random() < .6) this.safe = pick(free.length ? free : [this.safe]);
      const s = this.safe;
      // carril seguro: vacío, saltar o agacharse
      const r = Math.random();
      let act = null;
      if (r < .3 + hard * .22) act = pick(['log', 'crates']); else if (r < .52 + hard * .3) act = 'sign';
      if (act) this.addOb(act, s, d);
      for (const l of [-1, 0, 1]) {
        if (l === s || this.busy[l + 1] > d) continue;
        const q = Math.random();
        if (q > .62 + hard * .33) continue;
        const t = Math.random();
        if (t < .3) {
          const ramp = Math.random() < .55, n = Math.random() < .3 && gap < 30 ? 2 : 1;
          if (ramp && this.hot[l + 1] <= d - 5) this.addOb('ramp', l, d - 4.5);
          for (let i = 0; i < n; i++) this.addOb('cart', l, d + i * 12);
          this.busy[l + 1] = d + n * 12;
          if (ramp) for (let i = 0; i < n * 5; i++) this.addCorn(l, d + 1.5 + i * 2.2, 2.95);
        } else if (t < .5 && d > 250) {
          this.addOb('icecream', l, d); this.busy[l + 1] = d + 24; // hueco para que llegue sin atravesar nada
        } else if (t < .72) this.addOb('barrels', l, d);
        else this.addOb(t < .88 ? pick(['log', 'crates']) : 'sign', l, d);
        this.hot[l + 1] = Math.max(this.busy[l + 1], d + 2);
      }
      // maíz: marca el camino bueno
      if (Math.random() < .75) {
        if (act === 'log' || act === 'crates') for (let i = -3; i <= 3; i++) this.addCorn(s, d + .4 + i * 1.5, .8 + 1.75 * (1 - (i / 3.2) ** 2));
        else if (act === 'sign') for (let i = -2; i <= 2; i++) this.addCorn(s, d + i * 1.6, .5);
        else for (let i = -3; i <= 3; i++) this.addCorn(s, d + i * 1.7);
      }
      if (prev === s && Math.random() < .5) for (let i = 0; i < 4; i++) this.addCorn(s, d - gap / 2 - 2 + i * 1.7);
      if (d > this.powerAt) { // en el hueco entre filas
        const kinds = Object.keys(POWERS); this.addPower(pick(kinds), s, d + gap / 2, 1.1); this.powerAt = d + rnd(130, 230);
      }
      this.nextRow += gap; this.rows++;
    }
  }
  // líneas rectas de maíz flotando junto al muelle, alternando entre las dos calles
  pondCorn(side, from, to) {
    let row = 0;
    for (let d = from, i = 1; d < to; d += 2, i++) {
      if (this.corn.length < 255) this.corn.push({ x: side * POND[row], y: WATER_Y + .5, d });
      if (i % 10 === 0) { row = 1 - row; d += 5; }
    }
  }
  clear(lane, from, to) { return !this.obs.some(o => o.lane === lane && o.d < to && o.d + o.spec.len > from); }
  clearAhead(n) { this.obs = this.obs.filter(o => { if (o.d + o.spec.len > this.dist - 5 && o.d < this.dist + n) { this.release(o); return false; } return true; }); }

  applyBiome(dist) {
    const i = Math.floor(dist / BIOME_LEN), f = Math.min(1, (dist - i * BIOME_LEN) / 60);
    const b = BIOMES[i % BIOMES.length], a = i ? BIOMES[(i - 1) % BIOMES.length] : b, mix = (t, k) => t.lerpColors(a[k], b[k], f);
    const num = k => a[k] + (b[k] - a[k]) * f;
    mix(this.skyMat.uniforms.top.value, 'top'); mix(this.skyMat.uniforms.low.value, 'low'); mix(this.scene.fog.color, 'low');
    mix(MAT.grass.color, 'grass'); mix(MAT.leaf.color, 'leaf'); mix(MAT.wood.color, 'wood'); mix(MAT.glow.color, 'glow'); mix(this.waterMat.color, 'water');
    mix(this.sun.color, 'sun'); mix(this.bitMat.color, 'bits'); mix(this.hillMats[1].color, 'hill');
    this.hillMats[0].color.copy(this.hillMats[1].color).lerp(this.scene.fog.color, .5);
    this.ridgeMats.forEach((m, k) => m.color.copy(this.hillMats[k].color).multiplyScalar(.45));
    this.sunMat.color.copy(MAT.glow.color); for (const m of this.cloudMats) m.color.copy(this.scene.fog.color).lerp(WHITE, .45);
    this.sun.intensity = num('sunI'); this.hemi.intensity = num('amb'); this.fall = num('fall');
    this.moonMat.visible = !!b.night; this.sunMat.visible = !b.night;
    if (i !== this.biome) { this.biome = i; return b.name; }
  }

  update(dt, time, ds) {
    this.dist += ds; this.track.position.z = this.dist;
    this.waterTex.offset.set(Math.sin(time * .3) * .03, (this.dist / 10 + time * .04) % 1);
    for (const c of this.chunks) if (c.d + CHUNK < this.dist - 22) { c.d += CHUNK * CHUNKS; c.position.z = -c.d; }
    this.obs = this.obs.filter(o => {
      if (o.spec.mover) { const rem = o.base - this.dist; o.d = o.base + .5 * Math.min(rem, 40); o.mesh.position.z = -o.d; o.mesh.position.y = Math.abs(Math.sin(time * 14)) * .05; }
      if (o.d + o.spec.len > this.dist - 9) return true; this.release(o); return false;
    });
    this.items = this.items.filter(o => { o.mesh.rotation.y = time * 2.4; o.mesh.position.y = o.y + Math.sin(time * 4) * .12; if (o.d > this.dist - 8) return true; this.release(o); return false; });
    this.corn = this.corn.filter(c => c.d > this.dist - 8);
    this.q.setFromAxisAngle(this.up, time * 3);
    const mesh = this.pop ? this.popMesh : this.cornMesh, other = this.pop ? this.cornMesh : this.popMesh; other.count = other.line.count = 0;
    let n = 0; for (const c of this.corn) mesh.setMatrixAt(n++, this.m4.compose(this.v.set(c.x, c.y, this.dist - c.d), this.q, this.one));
    mesh.count = mesh.line.count = n; mesh.instanceMatrix.needsUpdate = true;
    const p = this.bitPos;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += Math.sin(time + i) * dt * .8; p[i + 1] += this.fall * dt; p[i + 2] += ds * .8;
      if (p[i + 1] < -.5) p[i + 1] += 14; if (p[i + 1] > 14) p[i + 1] -= 14.5; if (p[i + 2] > 12) p[i + 2] -= 62;
    }
    this.bits.geometry.attributes.position.needsUpdate = true;
  }
}
