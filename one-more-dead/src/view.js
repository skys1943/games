// 戰場畫布：只負責演出，不知道規則。數字與文字都交給 ui。
import { makeSprites, makeScene, crowdStrip, flameFrames, dot, CELL, rng, GLYPHS } from './art.js';
const GLYPH = Object.fromEntries(Object.entries(GLYPHS).map(([k, d]) => [k, new Path2D(d)]));
const KINDS = ['spear', 'horse', 'bow'], sum = a => a.spear + a.horse + a.bow, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, out = t => 1 - (1 - t) ** 3;
// 真實人數 → 畫面上的隻數（全場上限約 200）
const drawMine = n => n <= 36 ? n : Math.min(112, Math.round(36 + (n - 36) ** .6)), drawGroup = n => n <= 18 ? n : Math.min(36, Math.round(18 + (n - 18) ** .46)), drawHost = n => n <= 30 ? n : Math.min(88, Math.round(30 + (n - 30) ** .58));
function split(army, n) { const t = sum(army); if (!t) return []; const o = KINDS.map(k => [k, army[k] / t * n]), r = o.map(([k, v]) => [k, army[k] ? Math.max(1, Math.floor(v)) : 0]); let left = n - r.reduce((s, x) => s + x[1], 0); const ord = o.map(([, v], i) => [v % 1, i]).sort((a, b) => b[0] - a[0]); for (let i = 0; left > 0; i++, left--) r[ord[i % 3][1]][1] += army[r[ord[i % 3][1]][0]] ? 1 : 0; return r.sort((a, b) => b[1] - a[1]).flatMap(([k, c]) => Array(c).fill(k)); }

export function createView(cv, reduced) {
  const g = cv.getContext('2d', { alpha: false }), R = rng(99); let W = 1, H = 1, dpr = 1, f, S, spr, flames, teal, ember, dust, units = [], parts = [], groups = [], state = null, T = 0, zoom = 1, zoomTo = 1, shake = 0, dark = 0, darkTo = 0, kingN = 0, kingTo = 0, flare = 0, queue = [], playing = null, strips = {}, raf = 0, last = 0, hover = -1, px = 0, pxTo = 0, mineN = 0, hostN = 0, hostA = 0, anchors = [], armyFlags = [], rate = 1, rush = false, flash = 0, todo = [], sound = () => {}, quiet = false;
  const snd = (...a) => { if (!quiet) sound(...a); };
  const Y = d => f.horizon + (f.bottom - f.horizon) * d, unitH = d => f.unit * zoom * (.14 + .86 * d);
  const zoomFor = n => lerp(1, .56, clamp(Math.log10(Math.max(n, 12) / 12) / 1.9));

  function layout(field, anch) {
    dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); f = { x: field.x * dpr, y: field.y * dpr, w: field.w * dpr, h: field.h * dpr }; f.horizon = f.y + f.h * .42; f.bottom = f.y + f.h * .97; f.unit = Math.min(f.h * .245, f.w * .28); anchors = anch.map(a => a * dpr);
    W = cv.width = w; H = cv.height = h; S = makeScene(W, H, f, dpr); spr = makeSprites(Math.min(260, f.unit * 1.05)); spr.warm(); todo = []; for (const sd of [2, 3, 5, 6]) for (const t of KINDS) for (let k = 0; k < (sd === 2 ? 1 : 6); k++) todo.push([t, sd, k]); flames ||= flameFrames(); teal ||= dot('90,255,214'); ember ||= dot('255,96,44'); dust ||= dot('120,100,112');
    const sw = Math.min(f.w * .9, 1100 * dpr); strips = { king: crowdStrip(1, 13 * dpr * Math.max(1, f.h / dpr / 420), Math.min(f.w * .62, 620 * dpr), 3), mine: crowdStrip(0, f.unit * .4, sw, 4), host: crowdStrip(1, f.unit * .24, sw * .9, 5) };
  }
  // 排陣：第一排靠敵人，往後加排；人多就排得更深更密
  function slots(n, cx, d0, maxW, deep, seed, wide = .4) {
    const o = []; if (!n) return o; let i = 0, row = 0; const est = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(maxW / (unitH(d0 + deep / 2) * wide))))), gap = Math.min(.1, deep / est), r = rng(seed);
    while (i < n) { const d = d0 + row * gap, sp = unitH(d) * wide, cols = Math.max(1, Math.floor(maxW / sp)), k = row >= est - 1 ? n - i : Math.min(n - i, est > 1 ? Math.max(1, Math.min(cols, Math.ceil(n / est))) : cols), s = Math.min(sp, maxW / k); for (let j = 0; j < k; j++, i++) o.push({ x: cx + (j - (k - 1) / 2) * s + (row % 2 ? s * .3 : 0) + (r() - .5) * s * .4, d: d + (r() - .5) * gap * .55 }); row++; }
    return o;
  }
  const mk = (type, side, x, d, o) => ({ type, side, x, d, ph: R() * 9, face: side ? -1 : 1, a: 1, ang: 0, st: 'idle', ...o });
  // 我方依兵種分成並排的方陣：主力在中間，寬度就是比例；front＝0 是最前排
  function armySlots(army) {
    const l = split(army, drawMine(sum(army))), cnt = KINDS.map(k => [k, l.filter(t => t === k).length]).filter(c => c[1]).sort((a, b) => b[1] - a[1]), ord = cnt.length === 3 ? [cnt[1], cnt[0], cnt[2]] : cnt, wt = k => k === 'horse' ? 1.55 : 1, load = cnt.reduce((s, [k, c]) => s + c * wt(k), 0), gap = f.w * .035, W0 = f.w * .92 - gap * (ord.length - 1), h = unitH(.9), rows = Math.max(l.length > 6 ? 2 : 1, Math.min(7, Math.ceil(load * h * .33 / W0))), d0 = 1.02, dg = Math.min(.085, .3 / rows), r = rng(7), o = [];
    const cols = ord.map(([, c]) => Math.ceil(c / rows)), use = ord.reduce((s, [k], i) => s + cols[i] * wt(k), 0), sp = Math.min(h * .44, W0 / use), all = use * sp + gap * (ord.length - 1); let x = f.x + (f.w - all) / 2;
    ord.forEach(([k, c], b) => { const s = sp * wt(k), w = cols[b] * s; for (let i = 0; i < c; i++) { const row = Math.floor(i / cols[b]), left = Math.min(cols[b], c - row * cols[b]), j = i % cols[b]; o.push({ type: k, row, x: x + w / 2 + (j - (left - 1) / 2) * s + (row % 2 ? .28 : -.1) * s + (r() - .5) * s * .22, d: d0 - row * dg + (r() - .5) * dg * .3 }); } x += w + gap; });
    armyFlags = []; x = f.x + (f.w - all) / 2; ord.forEach(([k], b) => { const w = cols[b] * sp * wt(k); armyFlags.push({ type: k, x: x + w / 2, d: d0 - rows * dg }); x += w + gap; }); return o;
  }
  const armyUnits = army => armySlots(army).map(p => mk(p.type, 0, p.x, p.d, { row: p.row }));
  const groupX = i => anchors[i] ?? f.x + f.w * (i + .5) / 3;
  function groupUnits(gr, i) { const n = drawGroup(gr.n), gap = Math.abs(groupX(1) - groupX(0)), s = slots(n, groupX(i), .27, Math.min(gap * .82, f.w * .3), .14, 20 + i, gr.type === 'horse' ? .5 : .36); return s.map(p => mk(gr.type, 1, p.x, p.d, { grp: i, type: gr.type, trait: gr.trait, face: p.x > f.x + f.w / 2 ? -1 : 1, ...(gr.kept && { kept: 1, glow: 1, big: 1 + Math.min(.32, gr.kept * .1) }) })); }
  // 先鋒夜：留著的群退到兩側看著，不參戰
  const waitUnits = held => held.flatMap((gr, i) => { const x = f.x + f.w * [.09, .91, .5][i]; return slots(Math.min(9, drawGroup(gr.n)), x, .1, f.w * .17, .07, 30 + i, .5).map(p => mk(gr.type, 1, p.x, p.d, { grp: 8, a: .8, glow: 1, face: x > f.x + f.w / 2 ? -1 : 1 })); });
  function hostUnits(foe, king) { const l = split(foe, drawHost(sum(foe))), s = slots(l.length, f.x + f.w / 2, king ? .2 : .3, f.w * (king ? .84 : .7), king ? .3 : .22, 50, .4); const u = l.map((t, i) => mk(t, 1, s[i].x, s[i].d, { grp: 9, face: s[i].x > f.x + f.w / 2 ? -1 : 1 })); if (king) u.push(mk('king', 1, f.x + f.w / 2, .46, { grp: 9, big: 1.9, king: 1, glow: 1 })); return u; }
  function move(u, x, d, dur, delay = 0, end) { u.mv = { x0: u.x, d0: u.d, x, d, t0: T + delay, dur, end }; if (Math.abs(x - u.x) > dpr * 3) u.face = Math.sign(x - u.x); }
  const at = (t, fn, mark) => queue.push({ t: T + t, fn, mark }), alive = () => units.filter(u => u.side === 0 && u.st !== 'dead' && u.st !== 'gone');

  function show(s, opt = {}) { // 直接擺成某個局面
    state = s; queue = []; playing = null; parts = []; dark = darkTo = 0; shake = 0; const n = sum(s.army); mineN = n; zoom = zoomTo = zoomFor(n); kingN = kingTo = sum(s.king); units = armyUnits(s.army); place(s, opt.enter); if (s.phase === 'lost') units = units.filter(u => u.side); draw();
  }
  function place(s, enter) {
    groups = s.groups || []; hostN = 0;
    const list = s.phase === 'choose' ? groups.flatMap((x, i) => groupUnits(x, i)) : (s.phase === 'vanguard' || s.phase === 'final') && s.foe ? [...waitUnits(s.held || []), ...hostUnits(s.foe, s.phase === 'final')] : []; // 留下的群本來就在場上，不重新進場
    if (s.phase === 'final') hostN = sum(s.foe); hostA = enter ? 0 : 1;
    if (enter) { const big = s.phase !== 'choose', c = f.x + f.w / 2; for (const u of list) { const x = u.x, d = u.d, fc = u.face; if (u.kept || u.grp === 8) continue; u.x = big ? lerp(c, x, .25) : lerp(x, c, .35); u.d = big ? .05 : .2; u.a = 0; u.fade = 1; move(u, x, d, big ? 1.5 : .75, R() * .25 + (u.king ? .5 : 0), () => { u.face = fc; }); } if (big) { snd('drum', 3); flare = 1; } }
    units.push(...list);
  }
  function regroup(army, dur) { // 倖存者與新亡靈排回自己的隊伍
    mineN = sum(army); zoomTo = zoomFor(mineN); const z = zoom; zoom = zoomTo; const s = armySlots(army), want = s.map(p => p.type); zoom = z; const pool = alive(); units = units.filter(u => u.side !== 0);
    want.forEach((t, i) => { let k = pool.findIndex(u => u.type === t), u; if (k >= 0) u = pool.splice(k, 1)[0]; else { u = mk(t, 0, s[i].x + (R() - .5) * f.unit, 1.18, { a: 0 }); } u.st = 'idle'; u.ang = 0; u.fade = 1; u.row = s[i].row; move(u, s[i].x, s[i].d, dur, R() * .15, () => { u.face = 1; }); units.push(u); });
    for (const u of pool) { u.fade = -1; units.push(u); }
  }
  const burst = (x, y, n, img, v, up, life, size) => { if (quiet) return; for (let i = 0; i < n && parts.length < 260; i++) parts.push({ x, y, vx: (R() - .5) * v, vy: -R() * up, g: img === ember ? v * 1.6 : -up * .25, t: 0, life: life * (.6 + R() * .7), size: size * (.5 + R()), img }); };
  function fall(u) { if (u.st === 'dead') return; u.st = 'dead'; u.mv = null; if (u.lie) { const fc = u.face; move(u, u.lie.x, u.lie.d, .45); u.face = fc; } u.t0 = T; u.dir = u.side ? -u.face : -1; u.rot = 1.38 + R() * .22; burst(u.x, Y(u.d) - unitH(u.d) * .5, 3, ember, 260 * dpr * .5, 90 * dpr, .4, 9 * dpr); burst(u.x, Y(u.d), 2, dust, 70 * dpr, 22 * dpr, .8, unitH(u.d) * .5); }

  // 對撞 → 倒地 → 魂火復活 → 沒選的走向王城 → 重整
  function play(ev, info, hk) {
    const fast = reduced ? .65 : 1, foeSide = units.filter(u => u.side === 1 && (info.index == null ? u.grp === 9 : u.grp === info.index)), others = units.filter(u => u.side === 1 && u.grp != null && !foeSide.includes(u)), mine = alive(), dig = ev.kind === 'dig', cx = info.index == null ? f.x + f.w / 2 : groupX(info.index), before = sum(ev.armyBefore);
    playing = hk; hover = -1; rush = false; const slow = info.pace === 'slow', boss = ev.kind !== 'fight' && !dig, pace = slow ? [1, 1, 1] : boss ? [1.2, 1.35, .9] : [2.4, 2.2, 2.1]; rate = pace[0]; let t = 0; 
    if (!dig) {
      const span = Math.min(f.w * .92, Math.max(f.w * (info.index == null ? .8 : .42), mine.length * unitH(.6) * .11)), lx = clamp(cx, f.x + span / 2, f.x + f.w - span / 2);
      mine.sort((a, b) => a.d - b.d); mine.forEach((u, i) => { const rr = i / mine.length, x = lerp(lx + (R() - .5) * span, u.x, .15); u.st = 'fight'; move(u, x, .5 + rr * .26 + R() * .03, .62 * fast, R() * .18); });
      const lie = slots(foeSide.length, lerp(lx, f.x + f.w / 2, .7), .4, f.w * .8, .2, 61, .85).sort((a, b) => a.x - b.x); foeSide.sort((a, b) => a.x - b.x).forEach((u, i) => { u.st = 'fight'; u.lie = lie[i]; move(u, lerp(lx + (u.x - cx) * 1.3, lie[i].x, .35), .42 + R() * .1, .5 * fast, .1 + R() * .15); }); others.forEach(u => { u.home = [u.x, u.d]; if (u.grp === 8) return; move(u, lerp(u.x, f.x + f.w / 2 + Math.sign(u.x - cx) * f.w * .36, .5), u.d - .1, .5, R() * .2); });
      at(0, () => { snd('horn'); hk.caption(info.title || info.foeNote || '', ''); }); at(.62 * fast, () => { shake = 1; snd('clash'); }); for (let i = 0; i < 6; i++) at((.9 + i * .22) * fast, () => { shake = Math.max(shake, .45); snd(i % 2 ? 'clash' : 'bone'); });
      const end = 2.15 * fast, F = foeSide.slice().sort((a, b) => b.d - a.d), kill = ev.win ? F.length : Math.round(F.length * .35); F.slice(0, kill).forEach((u, i) => at(lerp(.72, 2, i / Math.max(1, kill)) * fast, () => fall(u)));
      const surv = ev.win ? (before - sum(ev.lost)) / before : 0, die = mine.length - Math.max(ev.win ? 1 : 0, Math.round(mine.length * surv)); mine.slice().sort((a, b) => a.d + a.ph * .02 - b.d - b.ph * .02).slice(0, die).forEach((u, i) => at(lerp(.8, 2.05, i / Math.max(1, die)) * fast, () => { fall(u); u.mineLost = 1; }));
      for (let i = 0; i <= 14; i++) at(lerp(.7, 2.1, i / 14) * fast, () => hk.clash(i / 14)); t = end;
      if (!ev.win) { at(t, () => { darkTo = .55; snd('lose'); hk.caption('全軍覆沒', 'red'); }, 'lose'); t += 1.6; at(t, finish, 'end'); return; }
      if (ev.kind === 'final') { at(t, () => { darkTo = .35; hk.caption('國王倒下了', 'soul'); snd('win'); }, 'rise'); }
    } else { at(0, () => { snd('dig'); darkTo = .5; hk.caption('掘開墓地', ''); }); const n = Math.max(1, Math.min(14, drawMine(sum(ev.armyAfter)) - mine.length)), k = info.main; at(.1, () => { for (let i = 0; i < n; i++) units.push(mk(k, 2, f.x + f.w * (.2 + .6 * (n > 1 ? i / (n - 1) : .5)), .46 + R() * .16, { st: 'dead', ang: 1.45, rot: 1.45, dir: 1, t0: -9, grave: 1 })); }); t = .5; }
    // 招牌時刻
    t += .25 * fast; const mult = ev.gainMult > 1 && ev.gainBase ? ev.gainMult : 1, gain = sum(ev.gained || {}) || Math.max(0, sum(ev.armyAfter) - before), rise = t + .4 * fast, dur = (reduced ? .5 : 1.15);
    at(t, () => { darkTo = .62; rate = rush || pace[1]; snd('hush'); for (const u of units) if (u.mineLost) u.fade = -1; if (!dig) { const m = alive(), left = Object.fromEntries(KINDS.map(k => [k, m.filter(u => u.type === k).length])), s = armySlots(left); m.forEach(u => { const i = s.findIndex(p => p.type === u.type), p = s.splice(Math.max(0, i), 1)[0]; u.st = 'idle'; if (p) { u.row = p.row; move(u, p.x, Math.max(.84, p.d), .55); } }); } if (ev.kind !== 'final') hk.caption(dig ? '墓裡的，也聽你的' : '你殺掉的', ''); }, 'rise');
    at(rise, () => { const c = units.filter(u => u.st === 'dead' && !u.mineLost).sort((a, b) => a.x - b.x); const copy = Math.max(1, Math.min(Math.round(mult), Math.floor(100 / Math.max(1, c.length)))); for (const u of c.slice()) for (let j = 1; j < copy; j++) { const v = mk(u.type, 2, clamp(u.x + unitH(u.d) * (j === 1 ? .34 : (R() - .5) * 2.6), f.x, f.x + f.w), u.d + (j === 1 ? .025 : (R() - .4) * .12), { ang: u.rot, rot: u.rot, dir: -u.dir, a: 0, twin: 1, st: 'dead' }); units.push(v); c.push(v); } c.sort((a, b) => a.x - b.x).forEach((u, i) => { u.st = 'soul'; u.a = 1; u.t0 = T + i / Math.max(1, c.length - 1 || 1) * dur * .7 + R() * .05; }); snd('rise', gain); if (ev.kind !== 'final') hk.caption(dig ? `掘出 ${hk.fmt(gain)} 具` : `站到你這邊 +${hk.fmt(mult > 1 ? ev.gainBase : gain)}`, 'soul'); });
    // 倍率：第一批站起來後砸下大數字；倍率越高，震動、閃光、站起來的人越多
    if (mult > 1 && !dig) at(rise + .34 * fast, () => { const w = Math.min(1, Math.log2(mult) / 4); shake = .5 + w; flash = .35 + w * .5; snd('mult', mult); hk.boom(mult); if (ev.kind !== 'final') hk.caption(`站到你這邊 +${hk.fmt(gain)}`, 'soul'); for (let i = 0; i < 4 + w * 8; i++) burst(f.x + f.w * R(), Y(.45 + R() * .3), 4, teal, 120 * dpr, 260 * dpr, 1, 9 * dpr); });
    for (let i = 0; i <= 16; i++) at(rise + .45 * fast + i / 16 * dur, () => hk.rise(i / 16));
    t = rise + dur + (reduced ? .7 : 1.15); at(t - .3, () => { darkTo = 0; }); at(t - .05, () => hk.boom(0));
    if (ev.kind === 'final') { at(t, () => regroup(ev.armyAfter, .8)); t += .9; at(t, finish, 'end'); return; }
    // 沒選的走向王城
    if (ev.passed?.length && others.length + (dig ? 1 : 0)) {
      at(t, () => { rate = rush || pace[2]; regroup(ev.armyAfter, .8); const grew = ev.passed.filter(p => p.stay), stays = u => grew.some(p => p.type === u.type), has = k => ev.passed.some(p => p.trait === k && !p.stay), ran = info.keeps, join = ev.passed.some(p => p.n > 0); const later = ev.back && sum(ev.back) > 0 && !join; hk.caption([join && `${ran ? '長得比你多的，跑去國王' : '你放過的，投靠國王'}${info.passNote || ''}`, grew.length && `留在原地，長到 ${grew.map(p => hk.fmt(p.stay)).join('、')}${join ? '' : info.passNote || ''}`, later && `你放過的，明晚回來 ${hk.fmt(sum(ev.back))}`, has('loyal') && !later && `死忠：${info.loyalText}`, has('rebel') && !later && '叛軍轉身離開'].filter(Boolean).join('\n'), join || later || grew.length ? 'red' : ''); snd('drum', join || later ? 2 : 1);
        for (const u of others.filter(u => u.trait === 'loyal' && !stays(u))) for (let c = 1, m = ev.passed.find(p => p.trait === 'loyal'), k = m ? Math.min(3, Math.round(m.n / m.met)) : 1; c < k; c++) { const v = mk(u.type, 1, u.x + unitH(u.d) * .3 * (c % 2 ? 1 : -1), u.d - .02 * c, { grp: u.grp, a: .1, fade: 1 }); units.push(v); others.push(v); }
        others.forEach(u => { if (stays(u)) { const fc = u.face; u.glow = 2; if (u.home) move(u, u.home[0], u.home[1], .5, R() * .2, () => { u.st = 'stomp'; u.face = fc; }); else u.st = 'stomp'; return; } u.st = 'defect'; if (later) { u.glow = 1; const dir = Math.sign(u.x - S.castleX) || 1; move(u, S.castleX + dir * f.w * (.2 + R() * .24), .13, 1.35 * fast, R() * .3); u.fade = -.3; return; } if (u.trait === 'rebel') { const dir = Math.sign(u.x - S.castleX) || 1; move(u, dir > 0 ? f.x + f.w * 1.12 : f.x - f.w * .12, u.d + .1, 1.6 * fast, R() * .25, () => { u.st = 'gone'; }); u.fade = -.28; return; } u.glow = 1; const c = S.castleX, x = c + (u.x - c) * .05; move(u, x, .035, 1.35 * fast, R() * .35, () => { u.st = 'gone'; }); }); }, 'pass');
      for (let i = 0; i <= 10; i++) at(t + (.55 + i * .08) * fast, () => hk.king(i / 10)); const calm = sum(ev.kingAfter) === sum(ev.kingBefore); at(t + .9 * fast, () => { kingTo = sum(ev.kingAfter); if (calm) return; flare = 1; snd('drum', 1); }); t += 1.8 * fast;
    } else { at(t, () => { regroup(ev.armyAfter, .7); kingTo = sum(ev.kingAfter); hk.king(1); }, 'pass'); t += .6; }
    at(t, finish, 'end');
  }
  function finish() { flash = 0; const h = playing; playing = null; rate = 1; rush = false; quiet = false; queue = []; units = units.filter(u => u.side === 0 && u.st !== 'dead' && u.fade !== -1); h?.done(); }
  function next(s) { state = s; units = units.filter(u => u.side === 0); regroup(s.army, .4); kingTo = sum(s.king); place(s, true); }
  // 點一下就收尾：剩下的全部壓進 0.45 秒，魂火與數字一起到位
  function loot(n = 3) { if (reduced) return; for (let i = 0; i < n; i++) at(i * .12, () => { const x = lerp(groupX(0), groupX(2), .5 + (i - (n - 1) / 2) * (n === 2 ? .67 : .5)); parts.push({ x, y: f.y + f.h, vx: 0, vy: -26 * dpr, g: 0, t: 0, life: 1.1, size: f.unit * .9, img: 'flame', ph: i * 3 }); burst(x, f.y + f.h, 10, teal, 90 * dpr, 230 * dpr, 1.2, 8 * dpr); }); }
  function skip() { if (!playing || rush) return; const end = Math.max(...queue.map(q => q.t)); rate = rush = Math.max(rate, (end - T) / .45); shake = 0; quiet = false; snd('rise'); quiet = true; playing.rush(); }

  function step(dt) {
    T += dt; for (; ;) { let b = -1; for (let i = 0; i < queue.length; i++) if (queue[i].t <= T && (b < 0 || queue[i].t < queue[b].t)) b = i; if (b < 0) break; queue.splice(b, 1)[0].fn(); }
    zoom += (zoomTo - zoom) * Math.min(1, dt * 3); dark += (darkTo - dark) * Math.min(1, dt * 7); shake *= Math.exp(-dt * 7); flash *= Math.exp(-dt * 3.2); flare *= Math.exp(-dt * 1.3); kingN += (kingTo - kingN) * Math.min(1, dt * 4); hostA = Math.min(1, hostA + dt * .7);
    for (const u of units) {
      if (u.mv && T >= u.mv.t0) { const m = u.mv, k = clamp((T - m.t0) / m.dur), e = ease(k); u.x = lerp(m.x0, m.x, e); u.d = lerp(m.d0, m.d, e); if (k >= 1) { u.mv = null; m.end?.(); } }
      if (u.fade) { u.a = clamp(u.a + u.fade * dt * (u.fade > 0 ? 2.6 : 2.2)); if (u.a >= 1 && u.fade > 0) u.fade = 0; }
      if (u.st === 'dead' && u.ang < u.rot) u.ang = Math.min(u.rot, u.rot * ((T - u.t0) / .38) ** 2);
      if (u.risen && u.st !== 'soul' && dark < .3) { u.risen -= dt * .8; if (u.risen <= 0) u.risen = 0; } if (u.st === 'soul' && T >= u.t0) { const k = (T - u.t0) / .95; if (!u.lit) { u.lit = 1; burst(u.x, Y(u.d) - unitH(u.d) * .1, 5, teal, 46 * dpr, 130 * dpr, 1, 7 * dpr); } u.ang = u.rot * (1 - out(clamp((k - .28) / .6))); u.k = k; if (k >= 1.15) { u.st = 'idle'; u.side = 0; u.ang = 0; u.face = 1; u.risen = 1; } }
    }
    units = units.filter(u => u.st !== 'gone' && !(u.a <= 0 && u.fade < 0)); for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; } parts = parts.filter(p => p.t < p.life);
  }
  function drawUnit(u) {
    if (u.a <= 0) return; const h = unitH(u.d) * (u.big || 1), y = Y(u.d), moving = u.mv && T >= u.mv.t0; if (u.d > 1.3) return; let fr = 0, bob = 0;
    if (u.st === 'dead' || u.st === 'soul') fr = 0; else if (moving || u.st === 'stomp') { const v = (T * (u.type === 'horse' ? 9 : 7.5) + u.ph) % 4; fr = 1 + (v | 0); bob = Math.abs(Math.sin(v * Math.PI / 2)) * h * .03; } else if (u.st === 'fight') { const v = (T * 2.6 + u.ph) % 1; fr = v < .45 ? 5 : 0; } else bob = Math.sin(T * 1.6 + u.ph) * h * .006;
    const k = h / 100, X = CELL.x * k, Yy = CELL.y * k, w = CELL.w * k, hh = CELL.h * k, t = u.type; g.save(); g.translate(u.x + (u.st === 'fight' && fr === 5 ? u.face * h * .1 : 0), y - bob); g.globalAlpha = u.a;
    if (u.ang) { g.translate(0, -h * .05 * Math.min(1, u.ang)); g.rotate(u.ang * u.dir); } g.scale(u.face, 1);
    if (u.st === 'dead') g.drawImage(spr.get(t, 2, 0, h), X, Yy, w, hh);
    else if (u.st === 'soul') { const c = clamp(((u.k || 0) - .15) / .4); g.globalAlpha = u.a * (1 - c * .9); g.drawImage(spr.get(t, 2, 0, h), X, Yy, w, hh); if (c) { g.globalAlpha = u.a * c; g.drawImage(spr.get(t, 3, 0, h), X, Yy, w, hh); } }
    else { g.drawImage(spr.get(t, u.side ? 1 : u.row > 1 ? 6 : u.row ? 5 : 0, fr, h), X, Yy, w, hh); if (u.risen) { g.globalAlpha = u.a * Math.min(1, u.risen); g.drawImage(spr.get(t, 3, fr, h), X, Yy, w, hh); } }
    g.restore();
    if (u.glow && u.st !== 'dead' && u.st !== 'soul' && u.side) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (u.glow > 1 ? .75 + .25 * Math.sin(T * 9 + u.ph) : .55) * u.a; const s = h * (u.glow > 1 ? .8 : .55); g.drawImage(ember, u.x - s / 2, y - h * (u.king ? 1.39 : .9) - s / 2, s, s); g.globalCompositeOperation = 'source-over'; }
  }
  function shadow(u) { const h = unitH(u.d) * (u.type === 'horse' || u.king ? 1.5 : 1); g.globalAlpha = .4 * u.a; g.fillStyle = '#040307'; g.beginPath(); g.ellipse(u.x, Y(u.d) + h * .01, h * .24, h * .045, 0, 0, 7); g.fill(); }
  function flag(x, y, h, type, col, dim) { // 立在每群中間的軍旗，寫明兵種
    const w = h * .5, s = Math.sin(T * 2 + x) * w * .06; g.globalAlpha = dim; g.fillStyle = '#0b080c'; g.fillRect(x - h * .018, y - h * 1.62, h * .036, h * 1.62); g.fillStyle = col; g.beginPath(); g.moveTo(x, y - h * 1.6); g.quadraticCurveTo(x + w * .5, y - h * 1.6 + s, x + w, y - h * 1.57 - s); g.lineTo(x + w * .94, y - h * 1.12 - s); g.lineTo(x + w * .7, y - h * 1.2); g.lineTo(x + w * .48, y - h * 1.08); g.lineTo(x + w * .24, y - h * 1.18); g.lineTo(x, y - h * 1.08); g.fill(); g.strokeStyle = '#0a070b'; g.lineWidth = h * .035; g.lineCap = 'round'; const cx = x + w * .48, cy = y - h * 1.37, r = h * .15; const q = r / 9; g.save(); g.translate(cx, cy); g.scale(q, q); g.translate(-12, -12); g.lineWidth = 2.6; g.stroke(GLYPH[type]); g.restore(); g.globalAlpha = 1; }
  const MARK = { twin: ['雙魂', '#0d5348', '#8dffe4'], loyal: ['死忠', '#8d1b1e', '#ffd9c8'], rebel: ['叛軍', '#6a4a16', '#ffdf9e'] };
  function mark(x, y, trait, a) { // 帶特性的那群，頭上有名牌；雙魂另有兩道小魂火
    const [t, bg, fg] = MARK[trait], z = Math.max(12, Math.min(16, f.unit / dpr * .2)) * dpr, w = z * 2.7, h = z * 1.45; y = Math.max(y, f.y + 34 * dpr); g.globalAlpha = a; g.fillStyle = bg; g.beginPath(); g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y - h / 2); g.lineTo(x + w / 2, y + h / 2); g.lineTo(x + z * .3, y + h / 2); g.lineTo(x, y + h * .78); g.lineTo(x - z * .3, y + h / 2); g.lineTo(x - w / 2, y + h / 2); g.fill(); g.strokeStyle = fg; g.lineWidth = dpr * .8; g.stroke(); g.fillStyle = fg; g.font = `700 ${z}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + z * .06);
    if (trait === 'twin') { g.globalCompositeOperation = 'lighter'; const s = z * 2.1; for (const k of [-1, 1]) g.drawImage(flames[((T * 11 + k * 3 + 9) | 0) % flames.length], x + k * w * .72 - s / 4, y - s * .62, s / 2, s); g.globalCompositeOperation = 'source-over'; } g.globalAlpha = 1;
  }
  function strip(im, x, y, a, s = 1) { if (a <= 0) return; g.globalAlpha = Math.min(1, a); g.drawImage(im, x - im.width * s / 2, y - im.height * s, im.width * s, im.height * s); g.globalAlpha = 1; }

  function draw() {
    if (!S) return; const mx = reduced ? 0 : px, sh = reduced ? 0 : shake, ox = Math.sin(T * 61) * sh * 5 * dpr, oy = Math.cos(T * 53) * sh * 4 * dpr, P = S.P, drift = reduced ? 0 : Math.sin(T * .13) * .35; const L = k => clamp((mx + drift) * k, -1, 1) * P;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(S.sky, 0, 0);
    g.save(); g.translate(ox, oy); g.drawImage(S.far, -P + L(.16), 0);
    const won = state?.phase === 'won', fireImg = won ? teal : ember, C = S.castle, kx = S.castleX - C.w / 2 + L(.16), ky = f.horizon - C.h * .94, pow = won ? 1 : clamp(Math.log10(Math.max(10, kingN) / 10) / 2.3); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .1 + pow * .3 + flare * .5; const gs = C.w * 1.05; g.drawImage(fireImg, kx + C.w / 2 - gs / 2, ky + C.h * .65 - gs / 2, gs, gs); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(C.img, kx, ky);
    const nf = Math.round(4 + pow * (C.fire.length - 4)); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < nf; i++) { const [x, y] = C.fire[i], s = (6 + 2 * Math.sin(T * 9 + i * 2.1) + flare * 5) * dpr * (.6 + pow * .5); g.globalAlpha = .9; g.drawImage(fireImg, kx + x - s / 2, ky + y - s / 2, s, s); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const nb = Math.round(1 + pow * (C.flag.length - 1)), fl = C.h * .085; g.fillStyle = won ? '#2f9c86' : '#8d1f22'; for (let i = 0; i < nb; i++) { const [x, y] = C.flag[i], X = kx + x, Yy = ky + y, w = Math.sin(T * 4 + i) * fl * .16; g.fillRect(X - dpr * .3, Yy - fl * 1.3, dpr * .8, fl * 1.4); g.beginPath(); g.moveTo(X, Yy - fl * 1.3); g.quadraticCurveTo(X + fl * .8, Yy - fl * 1.35 + w, X + fl * 1.6, Yy - fl * .9 - w); g.lineTo(X, Yy - fl * .5); g.fill(); }
    g.drawImage(S.ground, 0, f.horizon - 1); const FA = S.fogA, FB = S.fogB, ft = reduced ? 0 : T; g.globalAlpha = .9; g.drawImage(FA, f.x + f.w / 2 - FA.width / 2 + Math.sin(ft * .05) * f.w * .16, f.horizon - FA.height * .62); g.globalAlpha = 1;
    if (!hostN) strip(strips.king, S.castleX + L(.2), Y(.075), .25 + pow * .75, .55 + pow * .55); g.drawImage(S.mid, -P + L(.45), S.midY);
    if (hostN > 40) { strip(strips.host, f.x + f.w / 2, Y(.1), hostA * .85, .72); strip(strips.host, f.x + f.w / 2, Y(.17), hostA, 1); }
    units.sort((a, b) => a.d - b.d); const spot = u => (u.st === 'dead' && !u.mineLost) || u.st === 'soul' || u.risen > 0; let fogged = false, my = false; const back = clamp((mineN - 110) / 250);
    for (const u of units) { if (spot(u) && dark > .02) continue; if (!fogged && u.d > .33) { fogged = true; g.globalAlpha = .75; g.drawImage(FB, f.x + f.w / 2 - FB.width / 2 - Math.sin(ft * .07) * f.w * .15, Y(.34) - FB.height * .7); } if (!my && u.d > .7) { my = true; if (!playing && armyFlags.length > 1) for (const a of armyFlags) flag(a.x, Y(a.d), unitH(a.d) * 1.02, a.type, '#2c6a62', .95); if (!playing) strip(strips.mine, f.x + f.w / 2, Y(.71), back); } shadow(u); drawUnit(u); }
    g.globalAlpha = 1; if (state && !playing) for (let i = 0; i < groups.length; i++) { if (state.phase !== 'choose' || !groups[i]) continue; const h = unitH(.36); flag(groupX(i) - h * .1, Y(.26), h * 1.15, groups[i].type, hover === i ? '#d9573d' : '#7c2826', hostA); }
    if (dark > .02) { g.globalAlpha = dark; g.fillStyle = '#04060b'; g.fillRect(-20, -20, W + 40, H + 40); g.globalAlpha = 1; for (const u of units) if (spot(u)) drawUnit(u); }
    g.globalCompositeOperation = 'lighter'; for (const u of units) if (u.st === 'soul' && u.lit) { const k = u.k || 0, h = unitH(u.d), a = clamp(k * 5) * (1 - clamp((k - .7) / .45)), s = h * lerp(.6, 1.5, out(clamp(k / .7))), im = flames[((T * 13 + u.ph * 3) | 0) % flames.length]; g.globalAlpha = a; g.drawImage(im, u.x - s * .3, Y(u.d) - s * 1.12, s * .6, s * 1.22); g.globalAlpha = a * .45; g.drawImage(teal, u.x - h * .55, Y(u.d) - h * .16, h * 1.1, h * .32); }
    for (const p of parts) { if (p.img === dust) continue; if (p.img === 'flame') { const k = p.t / p.life, s = p.size * (.7 + .5 * k); g.globalAlpha = Math.min(1, k * 6) * (1 - k); g.drawImage(flames[((T * 13 + p.ph) | 0) % flames.length], p.x - s / 2, p.y - s * 1.1, s, s * 1.5); continue; } g.globalAlpha = 1 - p.t / p.life; g.drawImage(p.img, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); } g.globalCompositeOperation = 'source-over'; for (const p of parts) if (p.img === dust) { g.globalAlpha = .28 * (1 - p.t / p.life); g.drawImage(dust, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
    g.globalAlpha = 1; g.drawImage(S.near, -P + L(1), S.nearY); if (state?.phase === 'choose' && !state.offer && !playing) groups.forEach((x, i) => { if (x.trait) mark(groupX(i), Y(.26) - unitH(.36) * 2.02, x.trait, hostA); }); g.restore(); if (flash > .02 && !reduced) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(.5, flash * .5); const s = Math.max(f.w, f.h) * 1.5; g.drawImage(teal, f.x + f.w / 2 - s / 2, Y(.5) - s / 2, s, s); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } g.drawImage(S.vig, 0, 0, W, H);
  }
  function loop(n) { raf = requestAnimationFrame(loop); const dt = Math.min(rush ? .2 : playing ? .12 : .05, (n - last) / 1000); last = n; px += (pxTo - px) * Math.min(1, dt * 3); if (todo.length && !playing) { const [t, sd, k] = todo.shift(); for (const h of [unitH(.5), unitH(.95)]) spr.get(t, sd, k, h); } /* 閒著時每幀先畫一張，免得第一次復活時卡頓 */ for (let left = dt * rate; left > 1e-5;) { const d = Math.min(.05, left); step(d); left -= d; if (!playing) break; } draw(); }
  return {
    layout(field, anch, s) { if (playing) finish(); layout(field, anch); if (s) show(s); }, show, play, next, skip, loot, set(s) { state = s; groups = s.groups || []; }, get playing() { return !!playing; }, start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }, stop() { cancelAnimationFrame(raf); raf = 0; }, pointer(v) { pxTo = v; }, hover(i) { hover = i; }, set sound(fn) { sound = fn; }
  };
}
