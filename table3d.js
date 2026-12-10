// The 3D table for Unseen: a view of the game state S, drawn with three.js.
// index.html keeps the rules, the turn flow and the flat 2D table (used when WebGL is missing).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/RoomEnvironment.js';

// pieces: 15 x 17 mm faces, 5 mm thick (1 unit = 1 cm)
const PW = 1.5, PH = 1.7, PD = 0.5;
const BODY = ['#e0473d', '#f4b83a', '#2fa66a', '#2f7fe0', '#9a6bff'];
const INK = ['#c22f27', '#9a6200', '#177a45', '#1a57b3', '#6c3fcc'];
const ICON = ['crab', 'duck', 'frog', 'betta', 'rabbit']; // piece backs, drawn by design/backs.html
const SEAT = {
  you: {x: 0, z: 6.1, yaw: 0, s: 1},
  // rivals' racks are smaller than yours, so a phone screen has room for the face-down pieces
  L: {x: -5, z: -1.4, yaw: Math.PI / 2 - 0.28, s: 0.75},
  F: {x: 0, z: -7, yaw: 0, s: 0.75},
  R: {x: 5, z: -1.4, yaw: -Math.PI / 2 + 0.28, s: 0.75}
};
const ORDER = [[], ['F'], ['L', 'R'], ['L', 'F', 'R']];
// the heap: an oval between the racks, sized for each number of rivals so it clears their answers;
// its pieces are smaller so 35-50 of them stay a low mound that hides nothing behind it
const HEAPS = [[-2, 3.6, 3.2], [-1.3, 3.6, 2.3], [-2, 2.6, 2.9], [-1.3, 2.6, 2.3]], HS = 0.62;
let HZ = -1.3, HRX = 2.6, HRZ = 2.3;
// or five colour piles side by side: a column per colour, three rows deep, layered on top (values from check-layout.mjs)
const PILE_X = 1.4, PILE_DZ = 1.22, PILE_Z = [-1.4, -2, -0.15, -0.15];
let PZ = -0.15;
const VIEW = new THREE.Vector3(0, 14.5, 15.7).normalize(), VIEW_TALL = new THREE.Vector3(0, 16, 10).normalize();

export async function mountTable(box, G, on) {
  // number textures need Fredoka; offline without a cached font, carry on after 2.5 s
  await Promise.race([document.fonts.load('600 104px Fredoka'), new Promise(r => setTimeout(r, 2500))]);

  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187 dropped PCFSoft; PCF is soft enough here
  const cv = renderer.domElement;
  cv.setAttribute('aria-hidden', 'true');
  box.prepend(cv);
  const labs = document.createElement('div');
  labs.className = 't3labs';
  box.append(labs);

  const scene = new THREE.Scene();
  const BG = '#1d2552'; // night indigo, the same as the page around the table
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 30, 60);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const key = new THREE.SpotLight('#fff3e4', 1300, 0, 0.62, 0.85, 2);
  key.position.set(-5, 23, 11);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#ffe9d2', 0.6);
  rim.position.set(2, 7, -14);
  scene.add(key, key.target, rim, new THREE.HemisphereLight('#fff4e6', '#3a2414', 0.35));

  const canvasTex = (w, h, draw, repeat) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  };
  const noise = (g, w, h, amp) => {
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * amp; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    g.putImageData(d, 0, 0);
  };
  // light maple table top: four planks per tile running away from you, with grain, seams and an end joint each
  const planks = canvasTex(1024, 1024, (g, w, h) => {
    const d = g.createImageData(w, h), P = 4, pw = w / P;
    for (let i = 0; i < P; i++) {
      const tone = [1, 0.95, 1.03, 0.97][i], ph = i * 2.3, joint = (i * 389 + 200) % h;
      for (let y = 0; y < h; y++) for (let u = 0; u < pw; u++) {
        const wave = u + 9 * Math.sin(y * 0.006 + ph) + 4 * Math.sin(y * 0.021 + ph * 3);
        const line = Math.pow(Math.abs(Math.sin(wave * 0.21 + Math.sin(wave * 0.037) * 2)), 14);
        const figure = 0.04 * Math.sin(wave * 0.05 + y * 0.002);
        const seam = u < 2 || u > pw - 3 || Math.abs(y - joint) < 1.5 ? 0.72 : 1;
        const k = tone * seam * (1 - 0.13 * line + figure + (Math.random() - 0.5) * 0.035), o = (y * w + i * pw + u) * 4;
        d.data[o] = 232 * k; d.data[o + 1] = 196 * k; d.data[o + 2] = 150 * k; d.data[o + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  }, 5);
  planks.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const table = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({map: planks, roughness: 0.48, envMapIntensity: 0.7}));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);
  const wood = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { const s = Math.sin(y * 0.35 + Math.sin(y * 0.05) * 4) * 0.5 + 0.5; g.fillStyle = `rgba(40,18,6,${0.1 + s * 0.16})`; g.fillRect(0, y, w, 1); }
    noise(g, w, h, 10);
  });

  // seats: an invisible frame per player, holding its wooden rack
  const rackGeo = new RoundedBoxGeometry(8.9, 0.6, 1.5, 4, 0.14), rackMat = new THREE.MeshStandardMaterial({map: wood, roughness: 0.5});
  const seats = [0, 1, 2, 3].map(() => {
    const o = new THREE.Object3D(), bar = new THREE.Mesh(rackGeo, rackMat);
    bar.position.y = 0.3; bar.castShadow = bar.receiveShadow = true;
    o.add(bar); scene.add(o);
    return o;
  });
  let N = 0;
  function placeSeats(n) {
    N = n;
    [HZ, HRX, HRZ] = HEAPS[n - 1]; PZ = PILE_Z[n - 1];
    const names = ['you', ...ORDER[n - 1]];
    seats.forEach((o, k) => {
      o.visible = k < n;
      if (k >= n) return;
      const s = SEAT[names[k]];
      o.position.set(s.x, 0, s.z); o.rotation.set(0, s.yaw, 0); o.scale.setScalar(s.s);
      o.updateMatrixWorld(true);
    });
    fit();
  }

  // the pieces
  const loader = new THREE.TextureLoader();
  const bodyGeo = new RoundedBoxGeometry(PW, PH, PD, 5, 0.17);
  const inlayGeo = new THREE.PlaneGeometry(1.12, 1.32), backGeo = new THREE.PlaneGeometry(1.26, 1.46), smallGeo = new THREE.PlaneGeometry(0.3, 0.3), markGeo = new THREE.PlaneGeometry(0.62, 0.62);
  const decal = extra => ({transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, ...extra});
  const backMat = ICON.map(name => {
    const t = loader.load(new URL(`backs/${name}.png`, import.meta.url).href, kick); // relative to this file, so any page can mount the table
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial(decal({map: t, alphaTest: 0.05, roughness: 0.6, envMapIntensity: 0.4}));
  });
  const SHAPE = [
    g => g.arc(32, 32, 20, 0, 7),
    g => { g.moveTo(32, 9); g.lineTo(56, 53); g.lineTo(8, 53); g.closePath(); },
    g => g.rect(12, 12, 40, 40),
    g => { g.moveTo(32, 6); g.lineTo(58, 32); g.lineTo(32, 58); g.lineTo(6, 32); g.closePath(); },
    g => { for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, r = i % 2 ? 10 : 25; g.lineTo(32 + r * Math.cos(a), 33 + r * Math.sin(a)); } g.closePath(); }
  ];
  const shapeMat = SHAPE.map(f => new THREE.MeshStandardMaterial(decal({map: canvasTex(64, 64, g => { g.beginPath(); f(g); g.fillStyle = '#fffdf8'; g.fill(); }), roughness: 0.4})));
  const markMat = [false, true].map(yes => new THREE.MeshStandardMaterial(decal({roughness: 0.5, map: canvasTex(64, 64, g => {
    g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fillStyle = yes ? '#f4b83a' : '#2a1247'; g.fill();
    g.strokeStyle = yes ? '#2a1247' : '#fffaf0'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    if (yes) { g.moveTo(18, 33); g.lineTo(28, 43); g.lineTo(47, 22); } else { g.moveTo(21, 21); g.lineTo(43, 43); g.moveTo(43, 21); g.lineTo(21, 43); }
    g.stroke();
  })})));
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const inlayMat = n => new THREE.MeshStandardMaterial(decal({roughness: 0.8, envMapIntensity: 0.25, map: canvasTex(160, 188, (g, w, h) => {
    rr(g, 2, 2, w - 4, h - 4, 22); g.fillStyle = '#fbf4e2'; g.fill();
    g.fillStyle = INK[G.col(n)]; g.font = '600 104px Fredoka'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, w / 2, h * 0.43);
    const d = G.dots(n);
    for (let i = 0; i < d; i++) { g.beginPath(); g.arc(w / 2 + (i - (d - 1) / 2) * 24, h * 0.82, 8, 0, 7); g.fill(); }
  })}));

  let cb = false;
  const pieces = new Map(), bodies = [];
  function piece(n) {
    let pc = pieces.get(n);
    if (pc) return pc;
    const c = G.col(n), g = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({color: BODY[c], roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, emissive: '#000000'});
    const body = new THREE.Mesh(bodyGeo, mat);
    body.castShadow = body.receiveShadow = true;
    body.userData.n = n;
    bodies.push(body);
    const front = new THREE.Mesh(inlayGeo, inlayMat(n));
    front.position.z = PD / 2 + 0.003;
    const back = new THREE.Mesh(backGeo, backMat[c]);
    back.position.z = -PD / 2 - 0.003; back.rotation.y = Math.PI;
    const shape = new THREE.Mesh(smallGeo, shapeMat[c]);
    shape.position.set(0.47, 0.57, -PD / 2 - 0.004); shape.rotation.y = Math.PI; shape.visible = cb;
    const mark = new THREE.Mesh(markGeo, markMat[1]);
    mark.position.set(0.5, 0.6, PD / 2 + 0.008); mark.visible = false;
    g.add(body, front, back, shape, mark);
    scene.add(g);
    pc = {n, g, mat, shape, mark, zone: null, fresh: true};
    pieces.set(n, pc);
    return pc;
  }

  // where every piece belongs for a game state
  const tmp = new THREE.Object3D(), M = new THREE.Matrix4();
  function inSeat(k, x, y, z, e) {
    tmp.position.set(x, y, z); tmp.quaternion.setFromEuler(e); tmp.scale.setScalar(1); tmp.updateMatrix();
    M.multiplyMatrices(seats[k].matrixWorld, tmp.matrix);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    M.decompose(p, q, s);
    return {p, q, s: s.x};
  }
  const lying = (x, y, z, yaw, up, s = 1) => ({p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(up ? -Math.PI / 2 : Math.PI / 2, yaw, 0, 'YXZ')), s});
  let seed = 0;
  // a small random stream per piece and game, so the heap looks the same after a reload
  function rng(n) {
    let h = (seed ^ Math.imul(n, 0x9e3779b1)) >>> 0;
    return () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = (h ^ (h + Math.imul(h ^ (h >>> 7), 0x297a2d39))) >>> 0; return ((h ^ (h >>> 14)) >>> 0) / 4294967296; };
  }
  function layout(S, ui) {
    const out = new Map();
    S.pl.forEach((P, k) => {
      const own = k === 0;
      // own pieces show their backs until the game ends; every piece reclines away from the table centre
      const e = own && !ui.over ? new THREE.Euler(-0.42, Math.PI, 0) : new THREE.Euler(own ? -0.42 : -0.3, 0, 0);
      // when you are to pick one of yours, your pieces rise a little out of the rack
      const lift = own && ui.aim ? 0.4 : 0;
      P.t.forEach((n, i) => out.set(n, {...inSeat(k, (i - 2) * 1.72, 0.45 + PH / 2 + lift, 0, e), zone: 'rack'}));
      // answers lie in front of the rack: compares under their piece, sorts in their gap; repeats stack up.
      // Yours get two rows; a rival's share one row, small enough that neighbours never touch (check-layout.mjs).
      const yaw = seats[k].rotation.y, sc = seats[k].scale.x * (own ? 0.72 : 0.5), spot = {};
      const put = (n, x, z, mark) => {
        const h = spot[x + ',' + z] = (spot[x + ',' + z] || 0) + 1, w = new THREE.Vector3(x, 0, z);
        seats[k].localToWorld(w);
        out.set(n, {...lying(w.x, (h - 0.5) * PD * sc, w.z, yaw, true, sc), zone: 'clue', mark});
      };
      P.cmp.forEach(([n, i, y]) => put(n, (i - 2) * 1.72, own ? 1.75 : 1.4, y ? 'yes' : 'no'));
      P.sort.forEach(([n, j]) => put(n, (j - 2.5) * 1.72, own ? 3.1 : 1.4));
    });
    // the face-up pieces stay in one line as wide as five: a 6th (just flipped) makes them all a little smaller
    S.pool.forEach((n, k) => {
      const m = S.pool.length, s = Math.min(1, 5 / m), sel = n === ui.sel;
      const ps = lying((k - (m - 1) / 2) * 1.65 * s, sel ? 0.8 : PD / 2 * s, 2.65, 0, true, s);
      if (sel) ps.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.18));
      out.set(n, {...ps, zone: 'pool'});
    });
    // the heap keeps the spots it was poured with; pieces settle onto whatever is still under them
    const done = [];
    for (const h of S.sup.map(n => heap.get(n)).filter(Boolean).sort((a, b) => a.ord - b.ord)) {
      h.y = restY(h, done);
      done.push(h);
      out.set(h.n, {...lying(h.x, h.y, h.z, h.yaw, false, HS), zone: 'heap'});
    }
    return out;
  }

  // pour the heap once per game, bottom piece first: each piece tries a few spots and takes the lowest,
  // a little nearer the front middle, so the heap is a low mound. Later pieces in S.sup lie lower, so the logic's
  // "first of a colour" is near the top.
  let heap = new Map(), piles = true;
  function pour(sup) {
    heap = new Map();
    const done = [], count = [0, 0, 0, 0, 0];
    for (let k = sup.length - 1; k >= 0; k--) {
      const r = rng(sup[k]);
      let best = null;
      if (piles) {
        // colour piles fill row by row, then the next layer settles on top; a colour's first piece in S.sup ends up on top
        const c = G.col(sup[k]), i = count[c]++;
        best = {n: sup[k], x: (c - 2) * PILE_X + (r() - 0.5) * 0.12, z: PZ + (i % 3 - 1) * PILE_DZ + (r() - 0.5) * 0.04, yaw: (r() - 0.5) * 0.1 + (r() < 0.5 ? Math.PI : 0)};
      }
      for (let c = 0; c < 14 && !piles; c++) {
        const a = r() * 6.283, d = Math.sqrt(r());
        const h = {n: sup[k], x: d * HRX * Math.cos(a), z: HZ + d * HRZ * Math.sin(a), yaw: (r() - 0.5) * 0.8 + (r() < 0.5 ? Math.PI : 0)};
        h.y = restY(h, done);
        h.score = h.y + 0.35 * Math.hypot(h.x / HRX, (h.z - HZ - 1) / HRZ); // peak toward the front, so the back stays low
        if (!best || h.score < best.score) best = h;
      }
      best.y = restY(best, done);
      best.ord = done.length;
      done.push(best);
      heap.set(best.n, best);
    }
  }
  function restY(h, below) { let y = PD * HS / 2; for (const o of below) if (touch(h, o)) y = Math.max(y, o.y + PD * HS); return y; }
  // do two lying heap pieces overlap, seen from above? (separating axes of two rectangles, with a hair of margin)
  function touch(a, b) {
    const ax = r => [[Math.cos(r.yaw), -Math.sin(r.yaw)], [Math.sin(r.yaw), Math.cos(r.yaw)]];
    const A = ax(a), B = ax(b), hw = PW * HS / 2 + 0.03, hd = PH * HS / 2 + 0.03, dx = b.x - a.x, dz = b.z - a.z;
    const rad = (R, [nx, nz]) => hw * Math.abs(R[0][0] * nx + R[0][1] * nz) + hd * Math.abs(R[1][0] * nx + R[1][1] * nz);
    return [...A, ...B].every(n => Math.abs(dx * n[0] + dz * n[1]) < rad(A, n) + rad(B, n));
  }

  // tweens: every move is a short arc; a flip is the same arc with a half turn
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let speed = 1, raf = 0;
  const tws = new Map();
  function setPose(pc, ps) { pc.g.position.copy(ps.p); pc.g.quaternion.copy(ps.q); pc.g.scale.setScalar(ps.s); }
  // extra.mix: a new deal, where the piece is stirred round the middle until its turn comes (see deal)
  function tweenTo(pc, ps, delay, extra) {
    const dur = reduce.matches ? 0 : 560 * speed;
    if (!dur) { tws.delete(pc.n); setPose(pc, ps); return; }
    tws.set(pc.n, {pc, ps, t0: performance.now() + delay * speed, dur, from: pc.zone, started: false, ...extra});
  }
  const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  // face down, circling the middle and slowing to a stop, as hands mixing the pieces would
  function stir(pc, m, now) {
    const u = Math.min(1, (now - m.t0) / m.dur), a = m.a + m.w * (1 - (1 - u) * (1 - u));
    setPose(pc, lying(m.r * HRX * Math.cos(a), m.y, HZ + m.r * HRZ * Math.sin(a), m.yaw + a, false, HS));
  }
  function step(now) {
    for (const [n, t] of tws) {
      if (now < t.t0) { if (t.mix) stir(t.pc, t.mix, now); continue; }
      if (!t.started) {
        // start from wherever the piece is now, so a piece moved while it waited doesn't jump
        t.started = true; t.p0 = t.pc.g.position.clone(); t.q0 = t.pc.g.quaternion.clone(); t.s0 = t.pc.g.scale.x;
        t.arc = t.ps.zone === 'heap' && (t.from === 'heap' || t.mix) ? 0 : Math.min(2.6, 0.4 + t.p0.distanceTo(t.ps.p) * 0.3);
        if (t.mix) { if (t.ps.zone !== 'heap') on.sound(t.ps.zone === 'pool' ? 'flip' : 'slide'); }
        else if (t.from === 'heap' && t.ps.zone !== 'heap') on.sound('flip'); else if (t.ps.zone === 'clue' && t.from !== 'clue') on.sound('slide');
      }
      const u = Math.min(1, (now - t.t0) / t.dur), e = ease(u), g = t.pc.g;
      g.position.lerpVectors(t.p0, t.ps.p, e);
      g.position.y += Math.sin(Math.PI * e) * t.arc;
      g.quaternion.slerpQuaternions(t.q0, t.ps.q, e);
      g.scale.setScalar(t.s0 + (t.ps.s - t.s0) * e);
      if (u >= 1) { tws.delete(n); if (t.mix ? t.ps.zone === 'pool' : t.from === 'heap' && t.ps.zone !== 'heap' || t.ps.zone === 'clue' && t.from !== 'clue') on.sound('land'); }
    }
  }
  // a new deal: every piece is stirred face down in the middle, then dealt round the table one at a time
  // (your piece first in each round), five turn face up and the rest go to their piles. A tap skips it.
  const MIX = 1300, GAP = 110;
  function dealMove(S, pc, ps, k, t0) {
    const n = pc.n, N = S.pl.length, r = rng(n + 61), p = S.pl.findIndex(P => P.t.includes(n)), j = S.pool.indexOf(n), end = MIX + 5 * N * GAP;
    const delay = p >= 0 ? MIX + (S.pl[p].t.indexOf(n) * N + p) * GAP : j >= 0 ? end + j * 160 : end + 800 + r() * 300;
    tweenTo(pc, ps, delay, {mix: {t0, dur: MIX * speed, r: 0.8 * Math.sqrt(r()), a: r() * 6.283, w: (r() < 0.5 ? -1 : 1) * (2 + 3 * r()), y: PD * HS * (0.5 + k % 3), yaw: r() * 6.283}});
  }
  function frame(now) {
    raf = 0;
    step(now);
    renderer.render(scene, camera);
    placeLabels();
    if (tws.size) kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function skip() { for (const t of tws.values()) setPose(t.pc, t.ps); tws.clear(); kick(); }

  // camera: a fixed angle from behind your rack, pulled back until the whole table fits
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const look = new THREE.Vector3();
  function fit() {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H || !N) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W / H < 1 ? 42 : 32;
    camera.updateProjectionMatrix();
    const pts = [];
    for (let k = 0; k < N; k++) for (const x of [-4.6, 4.6]) for (const [y, z] of [[0, -0.8], [0, 0.8], [2.4, 0], [0, k ? 1.9 : 3.75]]) pts.push(seats[k].localToWorld(new THREE.Vector3(x, y, z)));
    for (const [x, z] of [[-HRX, HZ], [HRX, HZ], [0, HZ - HRZ], [-4.1, 2.65], [4.1, 2.65]]) pts.push(new THREE.Vector3(x, 0, z));
    const lo = new THREE.Vector3(Infinity, 0, Infinity), hi = new THREE.Vector3(-Infinity, 0, -Infinity);
    pts.forEach(p => { lo.min(p); hi.max(p); });
    look.set((lo.x + hi.x) / 2, 0, (lo.z + hi.z) / 2);
    const v = new THREE.Vector3();
    // a tall phone screen looks down more steeply, so the table's depth fills the height
    const dir = W / H < 0.85 ? VIEW_TALL : VIEW;
    for (let d = 8; d < 80; d += 0.25) {
      camera.position.copy(look).addScaledVector(dir, d);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      if (pts.every(p => { v.copy(p).project(camera); return Math.abs(v.x) < 0.93 && v.y < 0.86 && v.y > -0.95; })) break;
    }
    kick();
  }
  new ResizeObserver(fit).observe(box);

  // labels over the canvas: rivals' names, your circled guesses, speech bubbles
  let S0 = null, ui0 = {};
  const proj = (k, x, y, z) => {
    const v = seats[k].localToWorld(new THREE.Vector3(x, y, z)).project(camera);
    return [(v.x + 1) / 2 * box.clientWidth, (1 - v.y) / 2 * box.clientHeight];
  };
  function placeLabels() {
    if (!S0) return;
    let h = '';
    S0.pl.forEach((P, k) => {
      if (k) { const [x, y] = proj(k, 0, 2.7, -0.7); h += `<span class="t3lab${S0.turn === k && !S0.over ? ' now' : ''}" style="left:${x}px;top:${y}px">${P.name}</span>`; }
    });
    (ui0.guess || []).forEach((g, i) => { if (g != null && !S0.over) { const [x, y] = proj(0, (i - 2) * 1.72, 2.75, -0.3); h += `<span class="t3guess" style="left:${x}px;top:${y}px">${g}</span>`; } });
    labs.innerHTML = h;
  }
  function say(k, text) {
    if (!S0 || k >= N) return;
    const [x, y] = k ? proj(k, 0, 3.6, -0.7) : proj(0, 0, 3.2, 0), b = document.createElement('div');
    b.className = 't3say'; b.textContent = text; b.style.left = Math.min(Math.max(x, 100), box.clientWidth - 100) + 'px'; b.style.top = Math.max(y, 64) + 'px'; // the far seat's bubble would leave the top of the table
    box.append(b);
    setTimeout(() => b.remove(), 1700 * speed + 300);
  }

  // taps: a short press on a piece; during a rival's turn, a tap skips the animation
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  cv.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return;
    down = null;
    if (tws.size) { skip(); on.skip(); }
    const r = cv.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(bodies, false)[0];
    if (hit) on.tap(hit.object.userData.n);
  });

  return {
    // ev: what just happened ({flip, ask}), so the flipped piece moves first and the asked one after it
    update(S, ev, ui) {
      const sd = (S.pl.map(p => p.t.join()).join('|') + S.at).split('').reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
      const fresh = sd !== seed;
      if (S.pl.length !== N) placeSeats(S.pl.length);
      if (fresh) { seed = sd; tws.clear(); labs.innerHTML = ''; box.querySelectorAll('.t3say').forEach(b => b.remove()); pour(S.sup); }
      S0 = S; ui0 = ui;
      const L = layout(S, ui), lag = ev && ev.flip != null && ev.ask != null ? 820 : ev && ev.ask != null ? 350 : 0;
      const dealing = fresh && ev && ev.deal && !reduce.matches, t0 = performance.now();
      let k = 0;
      for (const [n, ps] of L) {
        const pc = piece(n);
        const hl = ps.zone === 'pool' && n === ui.sel ? 0.35 : ps.zone === 'pool' && ui.canPick ? 0.1 : ps.zone === 'rack' && ui.aim && S.pl[0].t.includes(n) ? 0.14 : 0;
        pc.mat.emissive.set(hl ? '#ffcf6b' : '#000000'); pc.mat.emissiveIntensity = hl;
        pc.mark.visible = !!ps.mark;
        if (ps.mark) pc.mark.material = markMat[ps.mark === 'yes' ? 1 : 0];
        const same = pc.zone === ps.zone && pc.g.position.distanceTo(ps.p) < 1e-3 && pc.g.quaternion.angleTo(ps.q) < 1e-3 && Math.abs(pc.g.scale.x - ps.s) < 1e-3;
        if (dealing) dealMove(S, pc, ps, k++, t0);
        else if (pc.fresh || fresh) { tws.delete(n); setPose(pc, ps); }
        else if (!same) tweenTo(pc, ps, ev && n === ev.flip ? 0 : lag);
        pc.zone = ps.zone; pc.fresh = false;
      }
      kick();
    },
    setPrefs(p) {
      speed = p.fast ? 0.6 : 1;
      cb = !!p.cb;
      for (const pc of pieces.values()) pc.shape.visible = cb;
      // switching between colour piles and one mixed heap: pour again and let the pieces move over
      if ((p.piles !== false) !== piles) { piles = p.piles !== false; if (S0) { pour(S0.sup); this.update(S0, null, ui0); } }
      kick();
    },
    say,
    skip,
    // for proto3d/icon.html: render with a hand-set camera and return the picture
    camera,
    snap() { renderer.render(scene, camera); return cv.toDataURL('image/png'); },
    // ms until the moves now under way have landed
    pending() { const now = performance.now(); let m = 0; for (const t of tws.values()) m = Math.max(m, t.t0 + t.dur - now); return m; }
  };
}
