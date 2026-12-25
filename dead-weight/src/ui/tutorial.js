// 第一局的提示：一次一句，做到就換下一句。這裡只有規則，不碰 DOM。
export const STEPS = [
  { id: 'move', text: { mouse: '**WASD** 走路。鏈上那個人會跟著你', touch: '左邊拖曳走路。鏈上那個人會跟著你', pad: '**左搖桿** 走路。鏈上那個人會跟著你' } },
  { id: 'sweep', text: { mouse: '點一下 **左鍵** 掃一次。第三下會砸地', touch: '點一下 **掃** 掃一次。第三下會砸地', pad: '按一下 **RT** 掃一次。第三下會砸地' } },
  { id: 'flow', text: { mouse: '甩到底再點 **左鍵**，順勢更快更痛', touch: '甩到底再點 **掃**，順勢更快更痛', pad: '甩到底再點 **RT**，順勢更快更痛' } },
  { id: 'hook', text: { mouse: '殺一個人。鉤子會把他也掛上來', touch: '殺一個人。鉤子會把他也掛上來', pad: '殺一個人。鉤子會把他也掛上來' } },
  { id: 'yank', text: { mouse: '走遠讓鏈子拉直，再按 **空白鍵** 扯：死人從背後飛回來', touch: '走遠讓鏈子拉直，**扯** 燒起來就按：死人從背後飛回來', pad: '走遠讓鏈子拉直，再按 **A** 扯：死人從背後飛回來' } },
  { id: 'special', text: { mouse: '按住 **左鍵** 再放開：尾端那個人的絕招', touch: '按住 **掃** 再放開：尾端那個人的絕招', pad: '按住 **RT** 再放開：尾端那個人的絕招' } },
  { id: 'hurl', text: { mouse: '**右鍵** 擲掉尾端那個人，就換下一個', touch: '**擲** 掉尾端那個人，就換下一個', pad: '**RB** 擲掉尾端那個人，就換下一個' } },
  { id: 'swap', text: { mouse: '鏈子滿了。朝地上那個人 **扯** 過去，就換成他', touch: '鏈子滿了。朝地上那個人 **扯** 過去，就換成他', pad: '鏈子滿了。朝地上那個人 **扯** 過去，就換成他' } },
];

const WALK = 3; // 公尺
const SHOW = 0.6; // 每句至少留在畫面上的秒數
const STAY = 12; // 沒做到就先跳過，稍後補教
const REST = 20; // 跳過的那句隔多久才再提
const OUTRO = 0.35; // 做到之後變色停留

const near = (g) => g.enemies?.length > 0;
/** 什麼情況才提這一句；沒列的隨時可以。 */
const TIMELY = {
  hook: near,
  special: near,
  hurl: (g) => g.corpses.length > 1,
  swap: (g) => !!g.loose?.some((l) => !l.rise) && g.corpses.length >= (g.player.cap ?? 4),
};

/** saved＝{learned: [id], done}；onChange(learned, done) 在學會一句時呼叫。 */
export function createTutorial(saved, onChange) {
  const learned = new Set(saved.done ? STEPS.map((s) => s.id) : saved.learned);
  const snooze = new Map(); // 跳過的句子 → 什麼時候再提
  let clock = 0;
  let current = null;
  let shown = 0;
  let outro = 0;
  let walked = 0;
  let last = null;
  let holding = false;
  let passed = false;

  const check = {
    move: () => walked >= WALK,
    sweep: (g, has) => has('sweep') || has('slam'),
    flow: (g, has) => has('flow') || g.player.flow > 0,
    hook: (g, has) => has('hook') || g.corpses.length >= 2,
    yank: (g, has, events) => events.some((e) => e.type === 'yank' && e.full),
    // 開始蓄力、然後放開，就算做到；不要求蓄滿
    special: (g, has) => has('special') || (holding && g.player.act !== 'charge'),
    hurl: (g, has) => has('hurl'),
    swap: (g, has) => has('swap'),
  };

  function pick(g) {
    current = STEPS.find((s) => !learned.has(s.id) && !(snooze.get(s.id) > clock) && (TIMELY[s.id]?.(g) ?? true)) ?? null;
    shown = outro = 0;
    passed = false;
    if (current?.id === 'move') walked = 0;
  }
  function learn(id) {
    learned.add(id);
    snooze.delete(id);
    onChange([...learned], learned.size >= STEPS.length);
  }

  if (!learned.size) current = STEPS[0];

  return {
    get current() { return current; },
    get passed() { return passed; },
    get learned() { return [...learned]; },
    update(g, events, dt) {
      if (learned.size >= STEPS.length) {
        current = null;
        return;
      }
      clock += dt;
      const p = g.player;
      if (last) walked += Math.hypot(p.x - last.x, p.z - last.z);
      last = { x: p.x, z: p.z };
      const has = (type) => events.some((e) => e.type === type);
      // 提過但跳過的，之後自己做到也算
      for (const id of [...snooze.keys()]) if (id !== current?.id && check[id](g, has, events)) learn(id);
      if (current && !passed && check[current.id](g, has, events)) {
        passed = true;
        learn(current.id);
      }
      holding = p.act === 'charge';

      if (!current) {
        pick(g);
        return;
      }
      shown += dt;
      if (passed) {
        outro += dt;
        if (outro >= OUTRO && shown >= SHOW) pick(g);
      } else if (shown >= STAY) {
        snooze.set(current.id, clock + REST);
        pick(g);
      }
    },
  };
}
