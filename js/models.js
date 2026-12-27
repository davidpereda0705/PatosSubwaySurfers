// Modelos 3D construidos por código. Cada modelo se funde en una sola malla con color por vértice.
'use strict';
const bend = { uBend: { value: new THREE.Vector2(0, -.0011) } }; // curvatura del mundo (x, y)

function bendable(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.uBend = bend.uBend;
    s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n mvPosition.xy += uBend * mvPosition.z * mvPosition.z;\n gl_Position = projectionMatrix * mvPosition;');
  };
  return mat;
}
// Color plano de dibujo animado: solo dos tonos, luz y sombra, con el corte limpio.
function toon(o) {
  const mat = bendable(new THREE.MeshToonMaterial(o)), base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    base(s);
    s.fragmentShader = s.fragmentShader.replace('#include <gradientmap_pars_fragment>',
      'vec3 getGradientIrradiance(vec3 n, vec3 l) { float d = dot(n, l), w = fwidth(d) + .005; return vec3(smoothstep(.12 - w, .12 + w, d)); }');
  };
  return mat;
}
const painted = o => toon({ vertexColors: true, ...o });
// Contorno de tinta: una copia algo más gruesa del modelo de la que solo se ven las caras de atrás.
const INK = '#2b1b30';
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
inkMat.onBeforeCompile = s => {
  s.uniforms.uBend = bend.uBend;
  s.vertexShader = 'uniform vec2 uBend;\nattribute vec3 ink;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 dir = ink;
    #ifdef USE_INSTANCING
      dir = mat3(instanceMatrix) * dir;
    #endif
    float thick = length(dir); dir = normalMatrix * dir;
    if (thick > .0001) mvPosition.xyz += normalize(dir) * thick * .0062 * clamp(-mvPosition.z, 1., 17.);
    mvPosition.xy += uBend * mvPosition.z * mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;`);
};
// Burbuja plana: borde marcado y un brillo.
const bubbleMaterial = color => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { color: { value: new THREE.Color(color) }, uBend: bend.uBend },
  vertexShader: 'uniform vec2 uBend; varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); p.xy += uBend * p.z * p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 color; varying vec3 n, v; void main(){
    vec3 m = normalize(n); float d = dot(m, normalize(v)), rim = 1. - smoothstep(.34, .38, d), shine = smoothstep(.955, .965, dot(m, normalize(vec3(-.5, .6, .65))));
    gl_FragColor = vec4(mix(color, vec3(1.), max(shine, rim * .55)), max(.2, max(rim * .85, shine * .9)));
    #include <colorspace_fragment>
  }`,
});
const MAT = {
  solid: painted(), grass: painted(), leaf: painted(), wood: painted(),
  corn: painted({ emissive: 0x3a2400 }),
  puff: bendable(new THREE.MeshBasicMaterial({ vertexColors: true })),
  glow: bendable(new THREE.MeshBasicMaterial({ vertexColors: true })),
};

class Builder {
  constructor() { this.parts = []; }
  add(geo, color, x = 0, y = 0, z = 0, o = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)),
      new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
    geo.applyMatrix4(m); geo.computeBoundingSphere();
    // grosor del contorno: fino en piezas pequeñas; o.ink lo fija a mano (0 = sin contorno)
    const ink = o.ink ?? Math.max(0, Math.min(1, (geo.boundingSphere.radius - .05) / .2));
    this.parts.push([geo, new THREE.Color(color), ink]);
    return this;
  }
  box(w, h, d, c, x, y, z, o) { return this.add(new THREE.BoxGeometry(w, h, d, 1, 1, Math.max(1, Math.ceil(d / 3))), c, x, y, z, o); }
  ball(r, c, x, y, z, o) { return this.add(new THREE.SphereGeometry(r, o?.seg || 16, (o?.seg || 16) * .75 | 0), c, x, y, z, o); }
  cyl(r0, r1, h, c, x, y, z, o) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o?.seg || 14), c, x, y, z, o); }
  cone(r, h, c, x, y, z, o) { return this.add(new THREE.ConeGeometry(r, h, o?.seg || 14), c, x, y, z, o); }
  torus(r, t, c, x, y, z, o) { return this.add(new THREE.TorusGeometry(r, t, 8, 18, o?.arc || Math.PI * 2), c, x, y, z, o); }
  // Contorno: cada vértice se empuja según la media de las caras que lo tocan, para no abrir las esquinas.
  inkGeometry() {
    const pos = [], out = [];
    for (const [g, , ink] of this.parts) {
      if (ink <= 0) continue;
      const p = g.attributes.position.array, q = g.attributes.normal.array, sums = new Map(), keys = [];
      for (let i = 0; i < p.length; i += 3) {
        const key = Math.round(p[i] * 2000) + ',' + Math.round(p[i + 1] * 2000) + ',' + Math.round(p[i + 2] * 2000);
        let list = sums.get(key); if (!list) sums.set(key, list = []); keys.push(list);
        if (!list.some(v => v[0] * q[i] + v[1] * q[i + 1] + v[2] * q[i + 2] > .999)) list.push([q[i], q[i + 1], q[i + 2]]);
      }
      for (const list of sums.values()) {
        const v = [0, 1, 2].map(k => list.reduce((s, a) => s + a[k], 0)), len = Math.hypot(...v) || 1; list.dir = v.map(a => a / len * ink);
      }
      for (let i = 0; i < p.length; i++) pos.push(p[i]);
      for (const list of keys) out.push(...list.dir);
    }
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('ink', new THREE.Float32BufferAttribute(out, 3));
    return geo;
  }
  geometry() {
    const n = this.parts.reduce((s, [g]) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let i = 0;
    for (const [g, c] of this.parts) {
      pos.set(g.attributes.position.array, i * 3); nor.set(g.attributes.normal.array, i * 3);
      for (let k = 0; k < g.attributes.position.count; k++, i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }
  mesh(mat = MAT.solid, shadow = true) {
    const ink = this.inkGeometry(), m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = shadow; m.receiveShadow = mat === MAT.wood || mat === MAT.grass; // el resto, sin sombras sobre sí mismo
    if (ink) m.add(new THREE.Mesh(ink, inkMat));
    return m;
  }
  instanced(mat, count) { // el contorno comparte las posiciones con la malla principal
    const ink = this.inkGeometry(), m = new THREE.InstancedMesh(this.geometry(), mat, count), line = new THREE.InstancedMesh(ink, inkMat, count);
    line.instanceMatrix = m.instanceMatrix; m.add(line); m.line = line; m.frustumCulled = line.frustumCulled = false;
    return m;
  }
}

// ---------- Pato ----------
const DUCK_LOOK = {
  patito: { body: '#ffc91f', head: '#ffc91f', wing: '#f2a90c', belly: '#ffdb62', beak: '#ff7a1a' },
  real: { body: '#a9a39a', head: '#0f7a4d', wing: '#6d6259', belly: '#7a452a', beak: '#f2c224', ring: true },
  pirata: { body: '#f4f1e6', head: '#f4f1e6', wing: '#d9d2bf', belly: '#c8202c', beak: '#ff8a1a' },
  ninja: { body: '#2c2f3d', head: '#2c2f3d', wing: '#1d1f2a', belly: '#3d4154', beak: '#ff9a2a' },
  astro: { body: '#f2f5f8', head: '#ffc91f', wing: '#d2dae2', belly: '#ffffff', beak: '#ff7a1a' },
  rey: { body: '#ffffff', head: '#ffffff', wing: '#e6e8f0', belly: '#ffffff', beak: '#ff7a1a' },
};
function makeDuck(id) {
  const L = DUCK_LOOK[id], root = new THREE.Group(), rig = new THREE.Group();
  root.add(rig);
  // mira hacia -z
  const b = new Builder().ball(.56, L.body, 0, .82, .05, { sx: .95, sy: .88, sz: 1.2, seg: 40 })
    .ball(.42, L.belly, 0, .75, -.29, { sx: .95, sz: .9, seg: 40 })
    .cone(.3, .55, L.body, 0, 1.08, .74, { rx: .95, sx: 1.2, sz: .7 });
  if (L.ring) b.torus(.27, .055, '#ffffff', 0, 1.22, -.32, { rx: Math.PI / 2 });
  if (id === 'pirata') b.torus(.5, .05, '#5b3418', 0, .82, 0, { rz: .7, sz: 1.1 });
  if (id === 'ninja') b.torus(.52, .055, '#c8202c', 0, .72, .02, { rx: Math.PI / 2, sy: 1.18 }).box(.09, .09, 1.5, '#c9d0da', .1, 1.2, .5, { rx: .7, ry: .5 }).box(.13, .13, .36, '#7a1420', -.22, 1.62, -.04, { rx: .7, ry: .5 });
  if (id === 'astro') b.box(.62, .62, .32, '#9aa7b5', 0, 1.02, .62).cyl(.12, .16, .5, '#e0463a', -.18, .95, .82).cyl(.12, .16, .5, '#e0463a', .18, .95, .82).box(.3, .2, .06, '#2a6fdb', 0, .92, -.65, { rx: -.2 });
  if (id === 'rey') b.ball(.62, '#b3152c', 0, .84, .16, { sx: 1.02, sy: .9, sz: 1.2, seg: 20 }).torus(.4, .11, '#ffffff', 0, 1.08, -.2, { rx: 1.2 });
  rig.add(b.mesh());

  const head = new THREE.Group(); head.position.set(0, 1.2, -.34); rig.add(head);
  const h = new Builder().ball(.42, L.head, 0, .28, -.04, { seg: 22 })
    .ball(.24, L.beak, 0, .2, -.5, { sx: 1.05, sy: .36, sz: 1.15 }).ball(.2, '#d95f0c', 0, .11, -.44, { sx: .95, sy: .3, sz: 1 });
  for (const s of [-1, 1]) {
    if (id === 'pirata' && s === 1) h.ball(.165, '#1c1c22', s * .2, .4, -.33, { sy: 1.1, sz: .7 });
    else h.ball(.165, '#ffffff', s * .19, .42, -.32, { sy: 1.3, sz: .8 }).ball(.085, '#1a1a22', s * .175, .41, -.425, { sy: 1.35, sz: .6, ink: 0 }).ball(.032, '#ffffff', s * .175 + .03, .47, -.475, { ink: 0 });
  }
  if (id === 'patito') h.cone(.05, .24, L.head, 0, .74, 0, { rx: .4 }).cone(.045, .2, L.head, .08, .71, .03, { rx: .5, rz: -.5 }).cone(.045, .2, L.head, -.08, .71, .03, { rx: .5, rz: .5 });
  if (id === 'pirata') h.torus(.405, .03, '#1c1c22', 0, .4, -.04, { rx: Math.PI / 2, ry: .25, ink: 0 }).cyl(.28, .42, .26, '#1c1c22', 0, .76, .02).box(1.05, .28, .1, '#33303f', 0, .8, -.26, { rx: -.15 }).ball(.09, '#fff', 0, .84, -.32, { sz: .5, ink: 0 }).box(.26, .04, .04, '#fff', 0, .73, -.32, { ink: 0 });
  if (id === 'ninja') h.cyl(.43, .43, .13, '#c8202c', 0, .56, -.04).box(.1, .05, .5, '#c8202c', .1, .5, .56, { rx: .4, ry: .3 }).box(.1, .05, .42, '#a11722', -.06, .46, .54, { rx: .7, ry: -.2 });
  if (id === 'rey') { h.cyl(.29, .27, .16, '#f5b915', 0, .7, 0); for (let i = 0; i < 6; i++) h.cone(.085, .22, '#f5b915', Math.cos(i * 1.047) * .24, .87, Math.sin(i * 1.047) * .24).ball(.04, '#e0304a', Math.cos(i * 1.047) * .24, .99, Math.sin(i * 1.047) * .24, { seg: 8 }); }
  head.add(h.mesh());
  if (id === 'astro') {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(.66, 20, 14), bubbleMaterial('#bfe9ff'));
    glass.position.set(0, .26, -.14); head.add(glass);
  }
  const wings = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .48, 1.02, -.08); rig.add(g);
    g.add(new Builder().ball(.36, L.wing, s * .07, -.16, .18, { sx: .32, sy: .75, sz: 1.15 }).ball(.22, L.wing, s * .07, -.12, .5, { sx: .3, sy: .6, sz: 1 }).mesh());
    return g;
  });
  const legs = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .23, .45, .05); root.add(g);
    const l = new Builder();
    if (id === 'pirata' && s === 1) l.cyl(.08, .06, .45, '#7b4a22', 0, -.22, 0);
    else l.cyl(.06, .06, .4, L.beak, 0, -.2, 0).ball(.2, L.beak, 0, -.4, -.13, { sx: .85, sy: .28, sz: 1.2 });
    g.add(l.mesh());
    return g;
  });
  return Object.assign(root, { rig, head, wings, legs });
}

// ---------- Cocinero ----------
function makeChef() {
  const root = new THREE.Group(), skin = '#f0b58c';
  const b = new Builder().ball(.72, '#ffffff', 0, 1.5, 0, { sy: 1.1, sz: .9, seg: 20 }).box(1.1, .95, .1, '#f7e2d0', 0, 1.2, -.62, { rx: .12 })
    .torus(.4, .1, '#d8232f', 0, 2.2, -.03, { rx: Math.PI / 2 });
  for (const y of [1.55, 1.85]) for (const s of [-1, 1]) b.ball(.05, '#333', s * .16, y, -.66, { seg: 8 });
  b.ball(.44, skin, 0, 2.58, -.05, { seg: 20 }).ball(.13, '#e58f69', 0, 2.55, -.5)
    .ball(.17, '#3b2415', -.15, 2.42, -.44, { sx: 1.3, sy: .55, sz: .6, rz: .3 }).ball(.17, '#3b2415', .15, 2.42, -.44, { sx: 1.3, sy: .55, sz: .6, rz: -.3 })
    .cyl(.4, .4, .32, '#fff', 0, 2.98, 0).ball(.4, '#fff', -.24, 3.3, 0, { seg: 12 }).ball(.4, '#fff', .24, 3.3, .05, { seg: 12 }).ball(.42, '#fff', 0, 3.42, -.05, { seg: 12 });
  for (const s of [-1, 1]) b.ball(.07, '#222', s * .17, 2.68, -.42, { seg: 8 }).box(.24, .06, .07, '#3b2415', s * .18, 2.83, -.42, { rz: s * .35 });
  root.add(b.mesh());
  root.arms = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .66, 1.95, 0); root.add(g);
    const a = new Builder().cyl(.17, .15, .8, '#fff', 0, -.35, 0).ball(.18, skin, 0, -.8, 0);
    if (s === 1) a.cyl(.05, .05, .9, '#4a2d18', 0, -.8, -.5, { rx: Math.PI / 2 }).cyl(.52, .44, .14, '#3a3f47', 0, -.8, -1.35).cyl(.44, .44, .02, '#23272d', 0, -.72, -1.35);
    g.add(a.mesh()); return g;
  });
  root.legs = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * .3, .85, 0); root.add(g);
    g.add(new Builder().cyl(.2, .17, .75, '#39506b', 0, -.4, 0).ball(.2, '#26231f', 0, -.75, -.1, { sy: .5, sz: 1.4 }).mesh()); return g;
  });
  return root;
}

// ---------- Obstáculos: el origen está en su cara delantera; el cuerpo va hacia -z ----------
function signTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#fff6dc'; g.fillRect(0, 0, 512, 200); g.strokeStyle = '#c8202c'; g.lineWidth = 22; g.strokeRect(11, 11, 490, 178);
  g.fillStyle = '#c8202c'; g.font = '900 78px "Arial Black",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NO PATOS', 256, 106, 440);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let signMat;
// y0..y1 = altura que golpea, len = largo, hw = medio ancho
const OBST = {
  log: { y0: 0, y1: .85, len: .9, hw: 1.05, make() {
    const b = new Builder().cyl(.42, .42, 2.2, '#8a5a30', 0, .43, -.45, { rz: Math.PI / 2, seg: 16 });
    for (const s of [-1, 1]) b.cyl(.36, .36, .03, '#e8c48a', s * 1.11, .43, -.45, { rz: Math.PI / 2, seg: 16 }).cyl(.2, .2, .03, '#c0905a', s * 1.125, .43, -.45, { rz: Math.PI / 2 });
    return b.cyl(.09, .12, .4, '#8a5a30', .5, .9, -.4, { rz: -.4 }).ball(.17, '#5aa53a', .62, 1.08, -.4, { sy: .5 }).ball(.3, '#6fb24a', -.5, .8, -.5, { sx: 1.5, sy: .25 }).mesh();
  } },
  crates: { y0: 0, y1: .85, len: .9, hw: 1.05, make() {
    const b = new Builder();
    for (const s of [-1, 1]) { b.box(.98, .55, .8, '#d99a4e', s * .53, .28, -.45).box(1.02, .1, .86, '#a86a2c', s * .53, .5, -.45).box(1.02, .1, .86, '#a86a2c', s * .53, .08, -.45);
      for (let i = 0; i < 4; i++) b.ball(.19, i % 2 ? '#e2382f' : '#ff6a3a', s * .53 + (i % 2 ? .22 : -.2), .64, -.28 - (i >> 1) * .36, { seg: 10 }); }
    return b.mesh();
  } },
  sign: { y0: 1.02, y1: 2.6, len: .4, hw: 1.1, make() {
    const g = new THREE.Group(), b = new Builder();
    for (const s of [-1, 1]) b.cyl(.09, .11, 2.6, '#7b4a22', s * 1.06, 1.3, -.2).ball(.15, '#c8202c', s * 1.06, 2.66, -.2);
    g.add(b.box(2.1, .85, .12, '#a86a2c', 0, 1.75, -.2).box(2.1, .1, .16, '#7b4a22', 0, 1.25, -.2).mesh());
    signMat ||= toon({ map: signTexture() });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.04, .8), signMat); p.position.set(0, 1.76, -.13); g.add(p); return g;
  } },
  barrels: { y0: 0, y1: 2.7, len: 1.4, hw: 1.05, make() {
    const b = new Builder();
    const barrel = (x, y) => b.cyl(.5, .5, 1.3, '#b06a32', x, y, -.7, { rx: Math.PI / 2, seg: 16 }).cyl(.515, .515, .12, '#5d6670', x, y, -.25, { rx: Math.PI / 2, seg: 16 }).cyl(.515, .515, .12, '#5d6670', x, y, -1.15, { rx: Math.PI / 2, seg: 16 }).cyl(.4, .4, .02, '#e0a262', x, y, -.04, { rx: Math.PI / 2, seg: 16 }).cyl(.08, .08, .06, '#5a3015', x, y, -.02, { rx: Math.PI / 2 });
    barrel(-.52, .5); barrel(.52, .5); barrel(0, 1.4); return b.ball(.4, '#ffd23f', 0, 2.1, -.6, { sy: .8 }).cone(.6, .5, '#e0463a', 0, 2.5, -.6).mesh();
  } },
  cart: { y0: 0, y1: 2.2, len: 12, hw: 1.08, solidTop: true, make() {
    const b = new Builder().box(2.1, .25, 11.9, '#a5602b', 0, .62, -6).box(2.12, 1.2, 11.8, '#eab93c', 0, 1.35, -6).box(1.96, .3, 11.9, '#ffd766', 0, 2.05, -6);
    for (const z of [-.12, -4, -8, -11.88]) b.box(2.22, .14, .16, '#7b4a22', 0, 1.25, z).box(.13, 1.5, .16, '#7b4a22', -1.07, 1.3, z).box(.13, 1.5, .16, '#7b4a22', 1.07, 1.3, z);
    for (const z of [-1.6, -6, -10.4]) for (const s of [-1, 1]) b.cyl(.52, .52, .14, '#6b3c18', s * 1.0, .52, z, { rz: Math.PI / 2, seg: 16 }).cyl(.36, .36, .16, '#d98d43', s * 1.01, .52, z, { rz: Math.PI / 2, seg: 16 });
    for (let i = 0; i < 16; i++) b.box(.5, .05, .06, '#c9921f', ((i * 37) % 17) / 10 - .85, 1 + ((i * 13) % 9) / 10, .01, { rz: i, ink: 0 });
    const m = b.mesh(); m.receiveShadow = true; return m;
  } },
  ramp: { y0: 0, y1: 2.2, len: 4.5, hw: 1.08, ramp: true, make() {
    const a = Math.atan2(2.2, 4.5), b = new Builder().box(2, .14, 5, '#c98242', 0, 1.06, -2.25, { rx: a });
    for (let i = 1; i < 8; i++) b.box(2, .08, .12, '#8f5526', 0, i * .275 + .1, -i * .5625, { rx: a, ink: .35 });
    const m = b.box(.14, 1.9, .14, '#7b4a22', -.9, .95, -4.1).box(.14, 1.9, .14, '#7b4a22', .9, .95, -4.1).box(.14, .9, .14, '#7b4a22', -.9, .45, -2.2).box(.14, .9, .14, '#7b4a22', .9, .45, -2.2).mesh(); m.receiveShadow = true; return m;
  } },
  icecream: { y0: 0, y1: 2.7, len: 2.4, hw: 1.02, mover: true, make() {
    const b = new Builder().box(1.8, 1.05, 2.2, '#ff7fa5', 0, .85, -1.2).box(1.84, .2, 2.24, '#fff', 0, 1.35, -1.2).ball(.17, '#fff3a0', -.6, .8, -.08).ball(.17, '#fff3a0', .6, .8, -.08);
    for (let i = 0; i < 6; i++) b.box(.34, .12, 2.4, i % 2 ? '#fff' : '#e0304a', -.85 + i * .34, 2.5, -1.2);
    for (const x of [-.9, .9]) for (const z of [-.2, -2.2]) b.cyl(.05, .05, 1.2, '#fff', x, 1.95, z).cyl(.32, .32, .14, '#333842', x, .32, z < -1 ? -1.9 : -.5, { rz: Math.PI / 2 });
    b.cone(.27, .6, '#d9964a', 0, .82, .02, { rx: Math.PI, sz: .4 }).ball(.27, '#fff6e0', 0, 1.15, .02, { sz: .5 });
    return b.mesh();
  } },
};

// ---------- Recogibles ----------
const cornModel = () => {
  const b = new Builder().ball(.2, '#ffcf1f', 0, .08, 0, { sy: 1.75, seg: 12 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) b.ball(.055, '#fff08a', Math.cos(j * 1.047 + i * .5) * .18, -.08 + i * .11, Math.sin(j * 1.047 + i * .5) * .18, { seg: 6 });
  return b.ball(.15, '#4c9a34', -.15, -.16, 0, { sy: 1.6, sx: .6, rz: .5 }).ball(.15, '#5fb342', .15, -.16, 0, { sy: 1.6, sx: .6, rz: -.5 });
};
const popcornModel = () => new Builder().ball(.17, '#ffffff', 0, .14, 0).ball(.15, '#fff6d6', -.15, 0, .03).ball(.15, '#ffffff', .15, .01, -.03).ball(.14, '#fff0b8', .02, -.1, .1).ball(.13, '#ffffff', 0, 0, -.14);
// Flotador a rayas tumbado (eje vertical)
function floatRing(b, r, t, y, rx = Math.PI / 2) {
  for (let i = 0; i < 8; i++) b.torus(r, t, i % 2 ? '#ffffff' : '#e0303c', 0, y, 0, { rx, rz: i * Math.PI / 4, arc: Math.PI / 4 });
  return b;
}
function makePower(kind) {
  const g = new THREE.Group(), b = new Builder();
  if (kind === 'family') b.ball(.34, '#ffc91f', 0, -.14, .08, { sz: 1.2 }).ball(.25, '#ffc91f', 0, .26, -.12).ball(.13, '#ff7a1a', 0, .2, -.4, { sy: .45, sz: 1.2 }).ball(.07, '#1a1a22', -.12, .33, -.31, { ink: 0 }).ball(.07, '#1a1a22', .12, .33, -.31, { ink: 0 });
  if (kind === 'flap') b.ball(.3, '#ffffff', .05, .1, 0, { sx: .55, sy: 1.5, sz: .3, rz: -.5 }).ball(.17, '#8fe07a', .19, .34, 0, { sx: .6, sy: 1.1, sz: .4, rz: -.5 }).cyl(.03, .03, .95, '#237a2b', -.06, -.08, 0, { rz: -.5 });
  if (kind === 'ring') floatRing(b, .33, .13, 0, 0);
  if (kind === 'swim') b.ball(.33, '#2aa7e8', 0, -.12, 0).cone(.27, .5, '#2aa7e8', 0, .27, 0).ball(.09, '#ffffff', -.14, -.04, -.27, { ink: 0 });
  if (kind === 'popcorn') { b.cyl(.32, .23, .5, '#e0303c', 0, -.15, 0, { seg: 12 }); for (let i = 0; i < 6; i++) b.box(.09, .48, .03, '#ffffff', Math.sin(i * 1.047) * .285, -.15, Math.cos(i * 1.047) * .285, { ry: i * 1.047, rx: .18 * Math.cos(i * 1.047), ink: 0 }); for (let i = 0; i < 5; i++) b.ball(.15, i % 2 ? '#fff3c0' : '#ffffff', Math.cos(i * 1.257) * .17, .2, Math.sin(i * 1.257) * .17); b.ball(.16, '#ffffff', 0, .34, 0); }
  g.add(b.mesh());
  g.add(new Builder().torus(.66, .055, POWERS[kind].color, 0, 0, 0).mesh(MAT.glow, false));
  return g;
}
