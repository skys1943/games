// 畫面入口：渲染器、場景、人物、特效、鏡頭、後製。介面見 docs/contract.md。
import * as THREE from 'three';
import { createStage } from './stage.js';
import { createActors } from './actors.js';
import { createFx } from './fx.js';
import { createCamera } from './camera.js';
import { createPlanner, styleOf } from './hit-plan.js';
import { Post } from './post.js';
import { CORE_COLOR } from './fx-core.js';
import { createVeil } from './stage-veil.js';
import { warm } from './warm.js';

const SHAKE = { boneBlast: 0.13, pounceWave: 0.6, grudgeCast: 0.1, plateReady: 0.2, torn: 0.7, volleyBoom: 0.07, brandBoom: 0.42, pounceLand: 0.65, houndBite: 0.06, bulwarkPush: 0.16, bulwarkBash: 0.9, phalanxMarch: 0.3, core: 1, coreGrow: 0.6, skyBolt: 0.3, fireRing: 0.4, afterBurst: 0.28, rollHit: 0.14, risen: 0.06, dropRelic: 0.15, recoil: 0.14, seamBoom: 0.32, coffinSlam: 1, ram: 0.2, ramHit: 0.28, boneBurst: 0.16, debtFire: 0.25, steleRise: 0.45, steleFall: 0.15, steleSlam: 1, steleBlock: 0.12, steleEnd: 0.15, wardBreak: 0.45, shellBreak: 0.65, sigilBoom: 0.2, flash: 0.2, mawPull: 0.35, revive: 1, spite: 0.35, toll: 0.95, tollDrop: 0.15, fireball: 0.6, blast: 0.35, inferno: 0.5, land: 0.45, domeBreak: 0.8, domeBurst: 1, boss: 0.8, bossPhase: 0.7, bossKneel: 0.6, taken: 1, shieldBreak: 0.35, hurt: 0.45, multi: 0.3, bellHit: 0.55, coffinBreak: 0.6, coffinHit: 0.12, lampOut: 0.6, beam: 0.75, giantSlam: 0.6, hook: 0.3, echoDash: 0.25, wave2: 0.3, implode: 0.2, shelfFall: 0.45, shock: 0.4, copyBreak: 0.85, copied: 0.6, erase: 0.6, tide: 0.35, edictEnd: 0.4, loopBoom: 1, pallBreak: 0.5, bellAgain: 0.45, linkCut: 0.25, tileDown: 0.3, crackStone: 0.5, seized: 0.75, takeBack: 0.85, seizeCast: 0.35, bladeFly: 0.3, shadeBreak: 0.25, fallHurt: 0.6 };

function environment(renderer) {
  // 給金屬與濕石板反射：上方冷光、後方暖光、其餘近黑
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const put = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  const room = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x0c1420), side: THREE.BackSide })); room.scale.setScalar(20); s.add(room);
  put(0x86b4e6, 3.4, -3, 9, 2, 9, 0.2, 7); put(0xff8a3c, 7, 2, 1.5, -9, 6, 3, 0.2); put(0xff7a2a, 4, 9, 1, 0, 0.2, 2, 4); put(0x5a86b8, 1.6, -9, 3, 3, 0.2, 5, 8); put(0x8fb0d8, 1.1, 0, 3, 9, 8, 3, 0.2);
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromScene(s, 0.03);
  g.dispose();
  return rt.texture;
}

const MENU = { x: 0.6, z: -1, px: 0.6, pz: -1, a: -0.78, act: 'idle', actT: 0, inv: 0, hp: 1, hpMax: 1 }; // 站在大拱前，側前 3/4 面

export function createView(canvas, { quality = 'high' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'low', powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x04060a, 1);
  const scene = new THREE.Scene();
  scene.environment = environment(renderer);
  scene.environmentIntensity = 1.25; // 給人物；場景材質另設較低的反射量，人物才會比地面亮
  const camera = createCamera(), post = new Post(renderer), veil = createVeil(), planner = createPlanner();
  const actors = createActors(scene, { quality });
  let still = 1, sig = ''; // 低畫質的影子：畫面有變動時重畫 still 秒，其餘時間沿用
  let q = quality, W = 1, H = 1, D = 1, stage = null, fx = null, quiet = 0, hurt = 0, flash = 0, ca = 0, lastG = null, lastT = 0, menuWas = null, t = 0, calm = 0;
  let gloom = 0; // 墓相〈熄燈〉：只壓低場景的燈，特效與主角的補光不動
  const hero = { x: 0, z: 0 }, link = new Map();
  let booted = false, due = false, turn = 0; // due：換過畫質、背景編好了，下一格預熱
  const heat = () => { due = false; warm(renderer, scene, camera.cam, post.rts?.main ?? null); if (!post.rts) renderer.setViewport(0, 0, W, H); };

  const apply = () => {
    still = 1;
    const cap = q === 'high' ? 2 : q === 'mid' ? 1.35 : 1, most = q === 'high' ? 3.7e6 : q === 'mid' ? 2.1e6 : 1.3e6; // 總像素上限：4K 或高縮放螢幕不照原尺寸畫
    const r = Math.min(D, cap, Math.sqrt(most / (W * H)));
    renderer.setPixelRatio(r); renderer.setSize(W, H, false);
    post.size(Math.max(1, Math.floor(W * r)), Math.max(1, Math.floor(H * r)), q);
    camera.aspect(W / H); fx?.size(H * r, camera.TAN);
  };
  const setQuality = (v) => {
    q = v;
    if (stage) {
      const s = v === 'high' ? 2048 : 1024;
      if (stage.moon.shadow.mapSize.x !== s) { stage.moon.shadow.mapSize.set(s, s); stage.moon.shadow.map?.dispose(); stage.moon.shadow.map = null; }
      stage.hearth.castShadow = v === 'high';
      stage.fires.forEach((l, i) => { l.visible = v !== 'low' || i < 4; });
      fx.setQuality(v); stage.water.low(v === 'low'); stage.low(v === 'low');
    }
    actors.setQuality?.(v);
    apply();
    if (booted) { // 燈數變了，所有材質要重編：先丟給背景編，好了再預熱
      const n = ++turn;
      renderer.setRenderTarget(post.rts?.main ?? null);
      renderer.compileAsync(scene, camera.cam).then(() => { if (n === turn) due = true; });
      renderer.setRenderTarget(null);
    }
  };
  const ready = Promise.all([createStage(scene, quality).then((s) => { stage = s; for (const k in s.mats) if (k !== 'coal' && k !== 'spore') { s.mats[k].envMap = scene.environment; s.mats[k].envMapIntensity = k === 'bronze' || k === 'bell' || k === 'iron' ? 0.6 : 0.42; } fx = createFx(scene, s, quality, actors.hero); actors.sparks(fx.parts); setQuality(q); }), actors.ready]).then(() => {
    // 先把所有材質（含還沒出現的特效）編好，第一次放招才不會卡一下
    if (post.rts) renderer.setRenderTarget(post.rts.main);
    renderer.compile(scene, camera.cam);
    renderer.setRenderTarget(null);
    heat();
    booted = true;
  });

  const P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), v = new THREE.Vector3(), ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), nd = new THREE.Vector2();
  return {
    ready, scene, camera: camera.cam, renderer, get stage() { return stage; }, get fx() { return fx; },
    settle: () => actors.settle(),
    resize(w, h, dpr = 1) { W = Math.max(1, w); H = Math.max(1, h); D = dpr; apply(); },
    setQuality,
    render(g, events = [], dt = 1 / 60, { alpha = 1, menu = false, shake = 1, flash: flashOn = true, numbers = true, aim = null, cine = null /* 過場的鏡頭，見 cinema.js */, skip = false /* 只推進動畫不繪製，預覽頁用 */ } = {}) {
      if (!stage) return;
      const same = g === lastG, gt = same ? g.t - lastT : 0; lastT = g.t;
      dt = Math.min(dt, 0.1); t += dt;
      const fdt = Math.max(dt, Math.min(gt, 0.4)); // 掉幀時特效跟著規則時間走，不拖慢
      if (g !== lastG) { fx.clear(); planner.clear(); link.clear(); quiet = hurt = flash = ca = 0; }
      if (g !== lastG || menu !== menuWas) { camera.snap(); menuWas = menu; lastG = g; }
      // 標題畫面自己擺主角，不管規則層此刻的位置與朝向
      if (menu) g = { ...g, player: { ...g.player, ...MENU }, enemies: [], thralls: [], corpses: [], drops: [], warns: [], shots: [] };
      const p = g.player;
      hero.x = p.px + (p.x - p.px) * alpha; hero.z = p.pz + (p.z - p.pz) * alpha;
      const opt = { numbers, menu, cine: !!cine, dim: false, aim: menu ? null : aim, flash: flashOn };
      const plan = planner.plan(events, p, t); if (events.length) calm = plan.calm ? 0.12 : plan.hits.length ? 0 : calm; calm = Math.max(0, calm - dt);
      for (const e of events) {
        if (/^(glyphBoom|loopBoom|copyBreak|shock)$/.test(e.type) || (e.type === 'taken' && e.id === 'edict')) post.fx.flashC.value.setRGB(0.45, 1, 0.9); else if (e.type === 'takeBack' || e.type === 'taken' && e.id === 'seize') post.fx.flashC.value.setRGB(0.85, 0.75, 1); else if (e.type === 'toll' || e.type === 'taken' || e.type === 'revive' || e.type === 'steleSlam' || e.type.startsWith('dome')) post.fx.flashC.value.setRGB(1, 0.85, 0.6);
        fx.event(e, g, opt); actors.event?.(e, g);
        let k = SHAKE[e.type] || 0;
        if (e.type === 'toll') k = e.hostile ? 0.3 : 0.6 + e.n * 0.13;
        if (e.type === 'land' && (e.move === 'leap' || e.move === 'curse' || e.move === 'grave')) k = e.move === 'grave' ? 0.22 : 0.12;
        if (e.type === 'glyphBoom') k = e.hostile ? 0.25 : Math.min(0.75, 0.3 + (e.n || 1) * 0.02);
        if (e.type === 'multi' && !styleOf(e.source).heavy) k = 0; // 鏈雷與火雨打很多人也不動鏡頭
        if (k) camera.kick(k);
        if (e.type === 'hurt') hurt = 1;
        if (e.type === 'revive') { hurt = 0; ca = 1; flash = Math.max(flash, 0.55); camera.punch(1); } // 同一格先有 hurt：紅邊讓給金光
        if (e.type === 'toll' && !e.hostile) { ca = 1; flash = Math.max(flash, e.n === 1 ? 0.5 : 0.22); camera.punch(1); }
        if (e.type === 'taken') { ca = 1; flash = 1; quiet = 0; camera.punch(1); }
        if (e.type === 'steleSlam') { const l = Math.hypot(e.x1 - e.x0, e.z1 - e.z0) || 1; flash = Math.max(flash, 0.28); ca = Math.max(ca, 0.6); camera.punch(1); camera.nudge((e.x1 - e.x0) / l, (e.z1 - e.z0) / l, 1.3); }
        if (e.type === 'steleRise' && !e.hostile) link.set(e.id, e.link || 1); // 骨牌：一座比一座重
        if (e.type === 'steleSlam' && link.get(e.id) > 1) { const n = link.get(e.id) - 1; camera.kick(0.35 * n); flash = Math.max(flash, 0.28 + n * 0.1); ca = Math.max(ca, 0.6 + n * 0.2); }
        if (e.type === 'torn') { post.fx.flashC.value.setRGB(1, e.whole ? 0.45 : 0.9, e.whole ? 0.4 : 0.95); flash = Math.max(flash, e.whole ? 0.5 : 0.35); ca = Math.max(ca, e.whole ? 1 : 0.6); camera.punch(1); }
        if (e.type === 'bulwarkBash' && e.wall) { flash = Math.max(flash, 0.2); ca = Math.max(ca, 0.5); camera.punch(1); }
        if (e.type === 'coffinSlam') { flash = Math.max(flash, 0.24); ca = Math.max(ca, 0.5); camera.punch(1); }
        if (e.type === 'core' || e.type === 'coreGrow') { const c = CORE_COLOR[e.id] || [1, 1, 1], m = Math.max(...c); post.fx.flashC.value.setRGB(0.35 + 0.65 * c[0] / m, 0.35 + 0.65 * c[1] / m, 0.35 + 0.65 * c[2] / m); flash = Math.max(flash, e.type === 'core' ? 0.85 : 0.4); ca = 1; camera.punch(1); }
        if (e.type === 'copyBreak' || e.type === 'loopBoom' || e.type === 'takeBack') { ca = 0.8; flash = Math.max(flash, 0.3); camera.punch(1); }
        if (e.type === 'glyphBoom' && !e.hostile) flash = Math.max(flash, 0.1);
        if (e.type === 'domeBreak' || e.type === 'domeBurst') { ca = 0.8; flash = Math.max(flash, 0.4); }
      }
      fx.hits(plan, g, opt); actors.hits(plan, g); if (plan.push) camera.nudge(plan.push.x, plan.push.z, plan.push.k);
      const want = g.phase === 'taking' ? 1 : g.phase === 'take' ? 0.45 : g.phase === 'dead' ? 0.8 : 0;
      quiet += (want - quiet) * (1 - Math.exp(-dt * (want > quiet ? 4 : 9)));
      hurt = Math.max(0, hurt - dt * 2.4); flash = Math.max(0, flash - dt * 4.5); ca = Math.max(0, ca - dt * 2.2);
      const lowHp = !menu && p.hpMax && p.hp > 0 && p.hp / p.hpMax < 0.3 && !(p.revived && p.inv > 0.5) ? 0.4 + 0.15 * Math.sin(t * 5) : 0;
      opt.dim = quiet > 0.55;
      stage.update(g, t, quiet * 0.85, hero, menu);
      gloom += ((g.omen === 'dark' && !menu && !cine ? 1 : 0) - gloom) * (same ? 1 - Math.exp(-dt * 2) : 1);
      if (gloom > 0.01) {
        const k = (v) => 1 - (1 - v) * gloom;
        stage.moon.intensity *= k(0.4); stage.hemi.intensity *= k(0.45); stage.back.intensity *= k(0.45); stage.hearth.intensity *= k(0.32); stage.hero.intensity *= k(1.5); scene.environmentIntensity *= k(0.6);
        for (const l of stage.fires) l.intensity *= k(0.45);
      }
      camera.update(g, dt, alpha, { menu, shake, calm: calm > 0 });
      if (cine) { // 直向畫面放寬視角，左右才裝得下
        const C = camera.cam, k = cine.mix || 0, F = C.fov; if (k > 0) { P0.copy(C.position); Q0.copy(C.quaternion); }
        C.position.set(...cine.pos); C.lookAt(v.set(...cine.look)); if (k > 0) { C.position.lerp(P0, k); C.quaternion.slerp(Q0, k); }
        const f = Math.atan(Math.tan(cine.fov * Math.PI / 360) * Math.max(1, Math.min(2, 1.35 / C.aspect))) * 360 / Math.PI; C.fov = k > 0 ? f + (F - f) * k : f; C.updateProjectionMatrix(); C.updateMatrixWorld(); C.fov = F;
      }
      veil.update(g, camera.cam.position, dt, stage.tall, menu || !!cine);
      actors.update(g, dt, alpha, { menu, ground: stage.ground, black: g.tomb === 3, shake, flash: flashOn });
      fx.update(g, fdt, alpha, camera.cam, opt);
      const u = post.fx;
      { const k = g.phase === 'enter' ? g.phaseT / (g.phaseDur || 0.9) : -1; u.fade.value = menu || k < 0 ? 0 : k < 0.5 ? Math.min(1, k / 0.36) ** 1.5 : k < 0.56 ? 1 : Math.max(0, 1 - (k - 0.56) / 0.44) ** 1.5; }
      u.hurt.value = Math.max(hurt, lowHp); u.flash.value = flashOn ? flash : flash * 0.12; u.quiet.value = quiet; u.ca.value = flashOn ? ca : 0; u.left.value = menu && camera.cam.aspect > 0.8 ? 1 : 0;
      if (cine) { u.fade.value = cine.fade || 0; cine.before?.(); }
      if (skip) return;
      if (due) heat();
      const low = q === 'low'; renderer.shadowMap.autoUpdate = !low;
      if (low) {
        const now = stage.key + (g.arena.props || []).map((p) => (p.dead ? 1 : 0)).join('');
        if (now !== sig) { sig = now; still = 1; }
        if (still > 0) { still -= dt; renderer.shadowMap.needsUpdate = true; }
      }
      post.render(scene, camera.cam, dt);
    },
    project(x, y, z) { v.set(x, y, z).project(camera.cam); return { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H, visible: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 }; },
    pick(x, y) { ray.setFromCamera(nd.set(x / W * 2 - 1, 1 - y / H * 2), camera.cam); const h = ray.ray.intersectPlane(ground, v); return h ? { x: h.x, z: h.z } : { x: hero.x, z: hero.z }; },
    stats: () => ({ calls: post.calls, tris: post.tris }),
  };
}
