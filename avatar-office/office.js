// 3D 辦公室：場景、分身走位、貓。畫面上的文字泡泡與名牌由 app.js 給內容。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const H = 3;                       // 站姿公仔高度
const CELL = 0.4, X0 = -10, Z0 = -7, NX = 50, NZ = 35;
const FACES = ['smile', 'laugh', 'oh', 'wink', 'think', 'talk'];
const POSES = ['stand', 'point', 'thumb', 'present', 'walk0', 'walk1'];
const pick = a => a[Math.floor(Math.random() * a.length)];

export function createOffice(host, staff, { onPick, onCat, still }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.prepend(renderer.domElement);
  const overlay = host.querySelector('.overlay');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 120);
  const view = { az: 0.42, el: 0.66, zoom: 1 };

  // ---------- 材質與零件 ----------
  const mats = {};
  const mat = (c, o) => mats[c + JSON.stringify(o || 0)] ??= new THREE.MeshStandardMaterial({ color: c, roughness: .8, ...o });
  const add = (geo, m, x, y, z, shadow = true) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
    o.castShadow = shadow; o.receiveShadow = true; scene.add(o); return o;
  };
  const box = (w, h, d, x, y, z, c, r = .05, o) =>
    add(r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), mat(c, o), x, y + h / 2, z);
  const cyl = (r1, r2, h, x, y, z, c, o) => add(new THREE.CylinderGeometry(r1, r2, h, 28), mat(c, o), x, y + h / 2, z);
  const ball = (r, x, y, z, c, sy = 1) => { const b = add(new THREE.SphereGeometry(r, 20, 14), mat(c), x, y, z); b.scale.y = sy; return b; };

  const solid = new Uint8Array(NX * NZ);
  const block = (x, z, w, d, pad = .12) => {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const cx = X0 + (i + .5) * CELL, cz = Z0 + (j + .5) * CELL;
      if (Math.abs(cx - x) < w / 2 + pad && Math.abs(cz - z) < d / 2 + pad) solid[j * NX + i] = 1;
    }
  };

  // ---------- 房間 ----------
  box(20.6, .5, 14.6, 0, -.52, 0, '#fff4e6', .12);
  const planks = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    for (let r = 0; r < 8; r++) for (let k = -1; k < 3; k++) {
      g.fillStyle = pick(['#e2b98c', '#dcb082', '#e6c096', '#d9ab7c']);
      g.fillRect(k * 256 + (r % 2) * 128, r * 64, 254, 62);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3.5); t.anisotropy = 8; return t;
  })();
  const floor = add(new THREE.PlaneGeometry(20, 14), new THREE.MeshStandardMaterial({ map: planks, roughness: .75 }), 0, 0, 0, false);
  floor.rotation.x = -Math.PI / 2;
  const slab = (w, d, x, z, c, y = .012) => { const m = add(new THREE.PlaneGeometry(w, d), mat(c), x, y, z, false); m.rotation.x = -Math.PI / 2; return m; };
  slab(7.6, 5.4, -6.2, -4.3, '#8fb7b3');                 // 會議室地毯
  slab(5, 4.2, 7.5, 4.9, '#f3e7d6');                     // 茶水間地磚

  const WH = 3.6;
  box(20.6, WH, .3, 0, 0, -7.15, '#fbeedd', .04);        // 後牆
  box(.3, WH, 14.3, -10.15, 0, 0, '#f6dfc8', .04);       // 左牆
  const skyMat = new THREE.MeshBasicMaterial({ color: '#bfe6f2' });
  for (const x of [1.3, 4.7, 8.1]) {
    box(3, 2.2, .12, x, 1, -6.98, '#ffffff', .04);
    add(new THREE.PlaneGeometry(2.7, 1.9), skyMat, x, 2.1, -6.9, false);
    box(.08, 1.9, .06, x, 1.15, -6.88, '#ffffff', 0);
  }
  const city = [];                                        // 窗外大樓
  for (const x of [1.3, 4.7, 8.1]) for (let k = 0; k < 5; k++) {
    const h = .4 + ((k * 37 + x * 13) % 10) / 10;
    const m = new THREE.MeshBasicMaterial({ color: '#8dbccb' });
    add(new THREE.PlaneGeometry(.42, h), m, x - 1.05 + k * .52, 1.15 + h / 2, -6.895, false); city.push(m);
  }

  // 會議室
  const glass = new THREE.MeshStandardMaterial({ color: '#d8f3f1', transparent: true, opacity: .2, roughness: .1, depthWrite: false });
  const pane = (w, d, x, z) => { add(new THREE.BoxGeometry(w, 2.3, d), glass, x, 1.15, z, false); box(w + .06, .07, d + .06, x, 2.3, z, '#2f3f55', 0); box(w + .06, .07, d + .06, x, 0, z, '#2f3f55', 0); block(x, z, w, d); };
  pane(5.2, .06, -7.4, -1.6); pane(.06, 3.4, -2.4, -5.3);
  box(4.4, .14, 1.5, -6.2, .78, -4.1, '#a8683f'); box(3, .78, .3, -6.2, 0, -4.1, '#7d4a2c'); block(-6.2, -4.1, 4.4, 1.5);
  box(3.6, 1.7, .1, -6.2, 1.35, -6.93, '#2f3f55', .04);
  const board = document.createElement('canvas'); board.width = 720; board.height = 320;
  const boardTex = new THREE.CanvasTexture(board); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.anisotropy = 8;
  add(new THREE.PlaneGeometry(3.4, 1.5), new THREE.MeshBasicMaterial({ map: boardTex }), -6.2, 2.2, -6.86, false);

  // 工作區
  const seats = [];
  const screens = [];
  const desk = (x, z, c, boss) => {
    const w = boss ? 2.4 : 1.9;
    box(w, .1, .95, x, .72, z, boss ? '#a8683f' : '#fffaf2');
    box(w - .1, .5, .06, x, .22, z + .4, boss ? '#8a5433' : '#f0dcc3', .02);
    for (const s of [-1, 1]) box(.08, .72, .8, x + s * (w / 2 - .08), 0, z, boss ? '#8a5433' : '#e6cfb2', .02);
    const s = new THREE.MeshStandardMaterial({ color: c, roughness: .6, emissive: c, emissiveIntensity: 0 });
    const lap = add(new RoundedBoxGeometry(.62, .36, .04, 2, .02), s, x, .98, z + .12); lap.rotation.x = -.2; screens.push(s);
    box(.62, .03, .34, x, .82, z - .08, '#d6dbe0', .01);
    cyl(.07, .06, .15, x + .62, .82, z + .1, c);
    box(.3, .05, .38, x - .62, .82, z + .1, '#fff', .01);
    // 椅子
    cyl(.3, .3, .1, x, .45, z - .95, '#2f3f55'); cyl(.04, .04, .45, x, 0, z - .95, '#2f3f55');
    box(.62, .7, .1, x, .55, z - 1.3, '#3d5170', .05);
    block(x, z, w, .95, .05);
    seats.push({ x, z: z - .95, ax: x + w / 2 + .32, az: z - .95 });
  };
  desk(4.2, 2.3, staff[0].color, true);
  staff.slice(1).forEach((s, i) => desk(.6 + (i % 4) * 2.6, i < 4 ? -4 : -.9, s.color));

  // 休息區
  const rug = add(new THREE.CircleGeometry(2.7, 48), mat('#fbe3a4'), -6.2, .015, 3.2, false); rug.rotation.x = -Math.PI / 2;
  const rug2 = add(new THREE.CircleGeometry(2.1, 48), mat('#f8f0dd'), -6.2, .02, 3.2, false); rug2.rotation.x = -Math.PI / 2;
  box(1.1, .45, 3.6, -9.2, .1, 3.2, '#ef8576', .15); box(.35, 1.05, 3.6, -9.72, .1, 3.2, '#e67566', .14);
  for (const z of [1.45, 4.95]) box(1.1, .75, .32, -9.2, .1, z, '#e67566', .13);
  box(.7, .3, .7, -9.2, .5, 2.2, '#f0b53c', .12); block(-9.3, 3.2, 1.2, 3.9);
  cyl(.8, .8, .1, -6.2, .42, 3.2, '#fffaf2'); cyl(.1, .3, .42, -6.2, 0, 3.2, '#c98f5e'); block(-6.2, 3.2, 1.3, 1.3, 0);
  cyl(.09, .07, .16, -6.5, .52, 3.1, '#ef8576'); cyl(.09, .07, .16, -5.9, .52, 3.4, '#5fa8a0');
  for (const [x, z, c] of [[-3.5, 1.6, '#5fa8a0'], [-3.2, 5, '#f0b53c'], [-6.4, 6.2, '#ef8576']]) { ball(.55, x, .32, z, c, .62); block(x, z, .8, .8, 0); }
  // 書櫃
  box(.5, 2.3, 2.2, -9.72, 0, -.1, '#c98f5e'); block(-9.7, -.1, .6, 2.2);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) box(.3, .34 + (k * 7 % 4) * .05, .16, -9.52, .2 + r * .72, -1 + k * .24, ['#ef8576', '#5fa8a0', '#f0b53c', '#fffaf2', '#3d5170'][(k + r * 3) % 5], .01);

  // 茶水間
  box(3.6, .95, .9, 8, 0, 6.3, '#5fa8a0'); box(3.7, .08, 1, 8, .95, 6.3, '#fffaf2'); block(8, 6.3, 3.6, .9);
  box(.55, .7, .5, 7, 1.03, 6.3, '#3d5170'); cyl(.09, .07, .16, 7.6, 1.03, 6.45, '#ef8576'); cyl(.09, .07, .16, 7.85, 1.03, 6.35, '#fff');
  cyl(.3, .22, .12, 8.7, 1.03, 6.3, '#f0b53c'); [0, 1, 2].forEach(k => ball(.13, 8.58 + k * .13, 1.2 + (k % 2) * .07, 6.3, '#fffaf2'));
  box(.95, 2.1, .9, 9.4, 0, 4.2, '#fbd9d2', .1); box(.06, .5, .06, 8.9, 1.2, 4, '#fff', .02); block(9.4, 4.2, 1, .9);

  const plant = (x, z, s = 1) => {
    cyl(.28 * s, .2 * s, .45 * s, x, 0, z, '#fffaf2');
    for (let k = 0; k < 9; k++) {
      const l = ball(.34 * s, x + Math.cos(k * 2.4) * .26 * s, (.75 + (k % 3) * .28) * s, z + Math.sin(k * 2.4) * .26 * s, ['#4f9a68', '#6cb47c', '#3f8759'][k % 3], 1.7);
      l.scale.x = .42; l.rotation.set(Math.sin(k * 2.4) * .6, k, -Math.cos(k * 2.4) * .6);
    }
    block(x, z, .5 * s, .5 * s, 0);
  };
  plant(-9.4, 6.4, 1.3); plant(-1.7, -6.4, 1.2); plant(9.5, 1.6, 1.1); plant(-9.4, -6.4, 1); plant(-1, 6.4, 1);

  // 吊燈
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffcf6b', emissiveIntensity: .2 });
  const lamps = [[-6.2, -4.1], [-6.2, 3.2], [4.4, 2.4]].map(([x, z]) => {
    const p = new THREE.PointLight('#ffd08a', 0, 9, 1.6); p.position.set(x, 3.1, z); scene.add(p); return p;
  });
  cyl(.03, .03, 1.9, -8.6, 0, 6.1, '#2f3f55'); add(new THREE.ConeGeometry(.42, .5, 24, 1, true), lampMat, -8.6, 2, 6.1); block(-8.6, 6.1, .3, .3, 0);

  // ---------- 光線 ----------
  const hemi = new THREE.HemisphereLight('#fff6ea', '#d99c80', 1.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d6', 2.3); sun.position.set(9, 15, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 }); scene.add(sun);
  let night = false; const tone = new THREE.Color();
  function setNight(v) {
    night = v;
    hemi.intensity = v ? .75 : 1.9; hemi.color.set(v ? '#93a3dc' : '#fff6ea'); sun.intensity = v ? .5 : 2.3; sun.color.set(v ? '#a9b8ff' : '#fff0d6');
    skyMat.color.set(v ? '#26305a' : '#bfe6f2'); city.forEach((m, i) => m.color.set(v ? (i % 3 ? '#3b4778' : '#f3c667') : '#8dbccb'));
    lamps.forEach(l => l.intensity = v ? 26 : 0); lampMat.emissiveIntensity = v ? 1.6 : .2; tone.set(v ? '#cfd0ea' : '#ffffff');
    people?.forEach(p => { p.uni.uTone.value.copy(tone); }); drawBoard(); wake();
  }

  // ---------- 尋路（A*）----------
  const cellOf = (x, z) => [Math.min(NX - 1, Math.max(0, Math.floor((x - X0) / CELL))), Math.min(NZ - 1, Math.max(0, Math.floor((z - Z0) / CELL)))];
  const free = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && !solid[j * NX + i];
  function nearestFree(i, j) {
    if (free(i, j)) return [i, j];
    for (let r = 1; r < 8; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++)
      if (Math.max(Math.abs(a), Math.abs(b)) === r && free(i + a, j + b)) return [i + a, j + b];
    return [i, j];
  }
  function route(from, to) {
    const [si, sj] = nearestFree(...cellOf(from.x, from.z)), [ti, tj] = nearestFree(...cellOf(to.x, to.z));
    const S = sj * NX + si, T = tj * NX + ti, g = new Map([[S, 0]]), prev = new Map(), open = new Map([[S, 0]]);
    while (open.size) {
      let cur, best = Infinity; for (const [k, f] of open) if (f < best) { best = f; cur = k; }
      if (cur === T) break;
      open.delete(cur); const i = cur % NX, j = (cur - i) / NX;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b || !free(i + a, j + b) || (a && b && (!free(i + a, j) || !free(i, j + b)))) continue;
        const k = (j + b) * NX + i + a, c = g.get(cur) + Math.hypot(a, b);
        if (c < (g.get(k) ?? Infinity)) { g.set(k, c); prev.set(k, cur); open.set(k, c + Math.hypot(i + a - ti, j + b - tj)); }
      }
    }
    const path = [{ x: to.x, z: to.z }];
    if (prev.has(T)) for (let k = T; k !== S; k = prev.get(k)) path.unshift({ x: X0 + (k % NX + .5) * CELL, z: Z0 + (Math.floor(k / NX) + .5) * CELL });
    // 拉直：看得到就跳過中間點
    const clear = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / .15); for (let s = 0; s <= n; s++) if (!free(...cellOf(p.x + (q.x - p.x) * s / n, p.z + (q.z - p.z) * s / n))) return false; return true; };
    const res = []; let p = from, i = 0; const last = path.pop();
    while (i < path.length) { let k = path.length - 1; while (k > i && !clear(p, path[k])) k--; res.push(path[k]); p = path[k]; i = k + 1; }
    return [...res, last];
  }

  // ---------- 分身 ----------
  const loader = new THREE.TextureLoader(); const tex = {};
  for (const n of [...POSES, ...FACES]) { const t = tex[n] = loader.load(`assets/${n}.webp`, () => wake()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; }
  const plane = new THREE.PlaneGeometry(1, 1); plane.translate(0, .5, 0);
  const shadowGeo = new THREE.CircleGeometry(.42, 24); shadowGeo.rotateX(-Math.PI / 2);
  const tint = (m, uni) => {                              // 只把黃外套換色，皮膚與頭髮不動
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni);
      s.fragmentShader = 'uniform vec3 uCoat;uniform vec3 uTone;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c=diffuseColor.rgb; float r=max(c.r,.001);
          float k=(1.-smoothstep(.18,.32,c.b/r))*smoothstep(.27,.4,c.g/r)*smoothstep(.12,.3,c.r);
          diffuseColor.rgb=mix(c,uCoat*(c.r/.72),k)*uTone; }`);
    };
  };
  let people = null;
  people = staff.map((s, i) => {
    const uni = { uCoat: { value: new THREE.Color(s.color) }, uTone: { value: new THREE.Color('#fff') } };
    const m = new THREE.MeshBasicMaterial({ map: tex.smile, alphaTest: .35, transparent: true, side: THREE.DoubleSide, toneMapped: false }); tint(m, uni);
    const mesh = new THREE.Mesh(plane, m); mesh.userData.i = i; mesh.renderOrder = 2;
    const sh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: '#5a2c1c', transparent: true, opacity: .24, depthWrite: false }));
    scene.add(mesh, sh);
    const label = document.createElement('button'); label.className = 'tag'; label.style.setProperty('--c', s.color); label.onclick = () => onPick(i);
    const bub = document.createElement('div'); bub.className = 'bubble'; bub.hidden = true; overlay.append(label, bub);
    const seat = seats[i];
    return { i, uni, mesh, sh, label, bub, seat, x: seat.x, z: seat.z, sit: true, path: [], pose: 'stand', face: 'smile', flip: 1, busy: false, done: 0, say: 0, blink: Math.random() * 6, hop: 0, spot: null };
  });

  function go(p, spot, pose = 'stand') {
    if (p.spot === spot && (p.path.length || p.sit === !!spot.seat)) return;
    p.spot = spot; p.pose = pose;
    const from = p.sit ? { x: p.seat.ax, z: p.seat.az } : p;
    const to = spot.seat ? { x: p.seat.ax, z: p.seat.az } : spot;
    p.path = [...(p.sit ? [from] : []), ...route(from, to), ...(spot.seat ? [{ x: p.seat.x, z: p.seat.z }] : [])];
    p.sit = false; wake();
    if (still) { const e = p.path.at(-1); p.x = e.x; p.z = e.z; p.path = []; p.sit = !!spot.seat; }
  }
  people.forEach(p => p.home = { seat: true }); people.forEach(p => p.spot = p.home);

  const meet = [[-3.3, -6, 'present'], [-9, -5.7], [-7.5, -5.5], [-6, -5.5], [-4.6, -5.5], [-9.2, -3.7], [-3, -3.7], [-7.5, -2.4], [-4.9, -2.4]].map(([x, z, pose]) => ({ x, z, pose }));
  const rest = [[-7.9, 2.4], [-7.6, 4.4], [-5.9, 1.6], [-4.4, 3.4], [-5.2, 5.1], [6.9, 5.1], [8.2, 5], [2, 5.2], [-1.2, 2.6]].map(([x, z]) => ({ x, z }));
  let mode = 'auto', clock = 0, autoAt = 25, autoRest = false;
  function setMode(m) {
    mode = m; autoAt = clock + 20; autoRest = false;
    people.forEach((p, i) => m === 'meet' ? go(p, meet[i], meet[i].pose) : m === 'rest' && !p.busy ? go(p, rest[i]) : go(p, p.home));
    wake();
  }
  function autoTick() {                                   // 自動：大多在工作，偶爾有人去休息
    if (clock < autoAt) return; autoAt = clock + 9 + Math.random() * 9;
    const away = people.filter(p => p.spot !== p.home), idle = people.filter(p => p.spot === p.home && !p.busy);
    if (away.length > 2 || (away.length && Math.random() < .5)) { const p = pick(away); go(p, p.home); }
    else if (idle.length) { const p = pick(idle); go(p, rest[p.i], pick(['stand', 'present', 'stand'])); }
  }

  // ---------- 兩隻貓（芋圓、珍珠）----------
  const perches = [{ x: -6.2, z: -4.1, y: .92 }, { x: -9.2, z: 3.6, y: .55 }, { x: 8.9, z: 6.3, y: 1.03 }, { x: 4.9, z: 2.3, y: .82 }, { x: -6.2, z: 3.2, y: .52 }];
  const cats = [['芋圓', '#b9a3c9', '#8f78a3', -3, 3.9], ['珍珠', '#4a3b39', '#2f2524', 2.2, 4.6]].map(([name, c, dark, x, z], i) => {
    const g = new THREE.Group(), part = (geo, col, px, py, pz, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat(col)); m.position.set(px, py, pz); m.scale.set(sx, sy, sz); m.castShadow = true; m.userData.cat = i; g.add(m); return m; };
    const S = new THREE.SphereGeometry(.2, 18, 14), ear = new THREE.ConeGeometry(.07, .14, 4);
    part(S, c, 0, .24, 0, .85, .8, 1.35); part(S, c, 0, .43, .27, 1, .88, .9);
    part(ear, dark, -.11, .62, .25); part(ear, dark, .11, .62, .25);
    part(S, '#ffffff', 0, .38, .41, .42, .3, .3);
    const eye = new THREE.SphereGeometry(.03, 10, 8); part(eye, i ? '#f6d264' : '#2a2030', -.08, .46, .43); part(eye, i ? '#f6d264' : '#2a2030', .08, .46, .43);
    const legs = [[-.09, .16], [.09, .16], [-.09, -.16], [.09, -.16]].map(([a, b]) => part(new THREE.CylinderGeometry(.04, .045, .16, 10), dark, a, .08, b));
    const tail = part(new THREE.CapsuleGeometry(.032, .34, 4, 8), dark, 0, .42, -.3); tail.rotation.x = -.35;
    g.scale.setScalar(1.25); g.position.set(x, 0, z); scene.add(g);
    const bub = document.createElement('div'); bub.className = 'bubble cat'; bub.hidden = true; overlay.append(bub);
    return { name, g, legs, tail, bub, x, z, y: 0, ty: 0, path: [], wait: 2 + i * 3, say: 0, perch: null };
  });
  function catThink(c) {
    c.wait = 5 + Math.random() * 9;
    if (c.perch) { const p = c.perch; c.perch = null; c.ty = 0; const [i, j] = nearestFree(...cellOf(p.x, p.z + 1)); c.path = [{ x: X0 + (i + .5) * CELL, z: Z0 + (j + .5) * CELL }]; return; }
    const spots = mode === 'meet' ? [perches[0], ...perches] : perches;
    const p = Math.random() < .5 ? pick(spots) : null;
    if (p && !cats.some(o => o.perch === p)) { c.path = route(c, p); c.perch = p; return; }
    c.path = route(c, { x: -8 + Math.random() * 17, z: -3 + Math.random() * 9 }); c.path.pop();
  }
  function catSay(i, text) { say(cats[i], text, 2.6); }

  // ---------- 白板 ----------
  let boardLines = ['今日工作報告'];
  function drawBoard() {
    const g = board.getContext('2d'); g.fillStyle = night ? '#e7e2ee' : '#fffdf7'; g.fillRect(0, 0, 720, 320);
    g.fillStyle = '#26344a'; g.font = '700 46px Huninn, "Noto Sans TC", "PingFang TC", sans-serif'; g.fillText(boardLines[0], 34, 72);
    g.font = '32px Huninn, "Noto Sans TC", "PingFang TC", sans-serif';
    boardLines.slice(1, 5).forEach((t, i) => { g.fillStyle = ['#ef8576', '#f0b53c', '#5fa8a0', '#7a86c8'][i]; g.fillRect(36, 112 + i * 50, 22, 22); g.fillStyle = '#26344a'; g.fillText(t.length > 18 ? t.slice(0, 17) + '…' : t, 74, 134 + i * 50); });
    boardTex.needsUpdate = true;
  }

  // ---------- 說話、狀態 ----------
  function say(o, text, sec) { o.bub.textContent = text; o.bub.hidden = !text; o.say = text ? clock + (sec || 2.5 + text.length * .16) : 0; wake(); }
  const api = {
    setMode, setNight,
    get mode() { return mode; },
    say: (i, t, sec) => say(people[i], t, sec), catSay, catNames: cats.map(c => c.name),
    face(i, f) { people[i].face = f; wake(); },
    pose(i, p) { people[i].pose = p; wake(); },
    busy(i, v) { const p = people[i]; p.busy = v; p.label.classList.toggle('busy', v); if (v && mode !== 'meet') go(p, p.home); wake(); },
    celebrate(i) { people[i].done = clock + 6; wake(); },
    name(i, n) { people[i].label.textContent = n; },
    select(i) { people.forEach(p => p.label.classList.toggle('on', p.i === i)); },
    board(lines) { boardLines = lines; drawBoard(); wake(); },
    turn(d) { view.az = Math.max(-.15, Math.min(1.1, view.az + d)); frameCam(); }, zoom(k) { view.zoom = Math.max(.8, Math.min(2.6, view.zoom * k)); frameCam(); },
    reset() { Object.assign(view, { az: .42, el: .66, zoom: 1 }); frameCam(); },
  };

  // ---------- 鏡頭 ----------
  let W = 1, HH = 1; const target = new THREE.Vector3();
  const corners = []; for (const x of [-10.3, 10.3]) for (const z of [-7.3, 7.3]) for (const y of [-.5, z < 0 || x < 0 ? 3.6 : 0]) corners.push(new THREE.Vector3(x, y, z));
  function frameCam() {
    const dir = new THREE.Vector3(Math.sin(view.az) * Math.cos(view.el), Math.sin(view.el), Math.cos(view.az) * Math.cos(view.el));
    // 找出剛好裝下整間辦公室的距離與中心
    camera.clearViewOffset(); camera.aspect = W / HH; camera.zoom = 1; camera.updateProjectionMatrix();
    let lo = 10, hi = 120, v = new THREE.Vector3(); target.set(0, .8, 0);
    const spread = d => { camera.position.copy(target).addScaledVector(dir, d); camera.lookAt(target); camera.updateMatrixWorld(); let a = [9, -9, 9, -9]; for (const c of corners) { v.copy(c).project(camera); a = [Math.min(a[0], v.x), Math.max(a[1], v.x), Math.min(a[2], v.y), Math.max(a[3], v.y)]; } return a; };
    for (let k = 0; k < 16; k++) { const mid = (lo + hi) / 2, s = spread(mid); (Math.max(s[1] - s[0], s[3] - s[2]) > 1.9 ? lo = mid : hi = mid); }
    const s = spread(hi); camera.setViewOffset(W, HH, (s[0] + s[1]) / 4 * W, -(s[2] + s[3]) / 4 * HH, W, HH);
    camera.zoom = view.zoom; camera.updateProjectionMatrix(); wake();
  }
  new ResizeObserver(() => { W = host.clientWidth || 1; HH = host.clientHeight || 1; renderer.setSize(W, HH); frameCam(); }).observe(host);

  // ---------- 滑鼠與觸控 ----------
  const ray = new THREE.Raycaster(), el = renderer.domElement, ptr = new Map(); let moved = 0, pinch = 0;
  el.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) api.zoom(d / pinch); pinch = d; return; }
    view.el = Math.max(.42, Math.min(1.05, view.el + dy * .004)); api.turn(-dx * .005);
  });
  const up = e => {
    if (!ptr.delete(e.pointerId) || moved > 8 || e.type !== 'pointerup') return;
    const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    const hit = ray.intersectObjects([...people.map(p => p.mesh), ...cats.map(c => c.g)], true).find(h => h.object.userData.cat != null || (Math.abs(h.uv.x - .5) < .2 && h.uv.y < .98)); if (!hit) return;
    hit.object.userData.cat != null ? onCat(hit.object.userData.cat) : onPick(hit.object.userData.i);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); api.zoom(Math.exp(-e.deltaY * .0012)); }, { passive: false });

  // ---------- 每一格 ----------
  const v3 = new THREE.Vector3();
  function place(node, x, y, z) {
    v3.set(x, y, z).project(camera); const px = (v3.x + 1) / 2 * W, py = (1 - v3.y) / 2 * HH;
    if (node.classList.contains('bubble')) { const w = node.offsetWidth / 2 + 6; node.style.transform = `translate(${Math.max(w, Math.min(W - w, px))}px,${Math.max(node.offsetHeight + 60, py)}px) translate(-50%,-100%)`; }
    else node.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`;
  }
  function step(o, speed, dt) {
    const q = o.path[0]; if (!q) return 0; const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz), s = speed * dt;
    if (d <= s) { o.x = q.x; o.z = q.z; o.path.shift(); } else { o.x += dx / d * s; o.z += dz / d * s; } return Math.atan2(dx, dz);
  }
  const VS = 1 / Math.cos(.5);                            // 補償俯視造成的壓扁
  function tick(dt) {
    clock += dt; if (mode === 'auto' && !still) autoTick();
    for (const p of people) {
      let name, w = H, y = 0;
      if (p.path.length) {
        const a = step(p, 2.1, dt), sx = Math.sin(a) * Math.cos(view.az) - Math.cos(a) * Math.sin(view.az); p.flip = sx < -.1 ? -1 : sx > .1 ? 1 : p.flip;
        const f = clock * 5 + p.i; name = 'walk' + Math.floor(f) % 2; y = Math.abs(Math.sin(f * Math.PI)) * .06;
        if (!p.path.length) { p.sit = !!p.spot.seat; p.flip = 1; }
      } else if (p.done > clock) { name = 'thumb'; y = still ? 0 : Math.abs(Math.sin(clock * 6)) * .1; }
      else if (p.sit) {
        const talking = p.say > clock;
        name = talking ? (Math.floor(clock * 4) % 2 ? 'talk' : 'smile') : p.busy ? 'think' : (clock + p.blink) % 7 < .5 ? 'wink' : p.face;
        w = H * .47; y = .52 + (still ? 0 : Math.sin(clock * (p.busy ? 7 : 2) + p.i) * .012);
      } else name = p.say > clock && p.pose === 'stand' ? 'present' : p.pose;
      if (p.mesh.material.map !== tex[name]) p.mesh.material.map = tex[name];
      p.mesh.scale.set(w * p.flip, w * VS, 1); p.mesh.position.set(p.x, y, p.z); p.mesh.rotation.y = view.az;
      p.sh.position.set(p.x, .03, p.z); p.sh.visible = !p.sit;
      const top = p.sit ? y + w * VS : H * VS * .98;
      place(p.label, p.x, top, p.z); if (p.say) { if (p.say < clock) say(p, ''); else place(p.bub, p.x, top + .75, p.z); }
    }
    for (const c of cats) {
      const moving = c.path.length; if (moving) {
        if (c.path.length === 1 && c.perch) c.ty = c.perch.y; const a = step(c, 1.7, dt); let d = a - c.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); c.g.rotation.y += d * Math.min(1, dt * 9);
      } else { if (!still && (c.wait -= dt) < 0) catThink(c); let d = view.az - c.g.rotation.y; c.g.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 2); }
      c.y += (c.ty - c.y) * Math.min(1, dt * 7); c.g.position.set(c.x, c.y, c.z);
      c.legs.forEach((l, k) => l.rotation.x = moving ? Math.sin(clock * 14 + (k % 3 ? Math.PI : 0)) * .6 : 0); c.tail.rotation.z = still ? 0 : Math.sin(clock * 2.4 + c.x) * .35;
      if (c.say) { if (c.say < clock) say(c, ''); else place(c.bub, c.x, c.y + 1, c.z); }
    }
    renderer.render(scene, camera);
  }
  let last = 0, awake = 0; function wake() { awake = performance.now() + 400; }
  function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; if (still && t > awake && !people.some(p => p.say || p.done > clock)) return; tick(dt); }
  setNight(false); drawBoard(); document.fonts?.load('700 46px Huninn', '今日工作報告').then(drawBoard).catch(() => {});
  requestAnimationFrame(loop);
  return api;
}
