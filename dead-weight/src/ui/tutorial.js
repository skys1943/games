// 第一局的提示：一次一句，做到才換下一句。這裡只有規則，不碰 DOM。
export const STEPS = [
  {
    id: 'move',
    text: { mouse: '**WASD** 走路。鏈上那個人會跟著你', touch: '左邊拖曳走路。鏈上那個人會跟著你', pad: '**左搖桿** 走路。鏈上那個人會跟著你' },
  },
  {
    id: 'sweep',
    text: { mouse: '點一下 **左鍵** 掃一次。第三下會砸地', touch: '點一下 **掃** 掃一次。第三下會砸地', pad: '按一下 **RT** 掃一次。第三下會砸地' },
  },
  {
    id: 'flow',
    text: {
      mouse: '甩到底再點 **左鍵**，順勢更快更痛',
      touch: '甩到底再點 **掃**，順勢更快更痛',
      pad: '甩到底再點 **RT**，順勢更快更痛',
    },
  },
  {
    id: 'charge',
    text: { mouse: '按住 **左鍵** 掄圓，放開掃一整圈', touch: '按住 **掃** 掄圓，放開掃一整圈', pad: '按住 **RT** 掄圓，放開掃一整圈' },
  },
  {
    id: 'hook',
    text: { mouse: '殺一個人。鉤子會把他也掛上來', touch: '殺一個人。鉤子會把他也掛上來', pad: '殺一個人。鉤子會把他也掛上來' },
  },
  {
    id: 'yank',
    text: {
      mouse: '走遠讓鏈子拉直，地上亮起路線時按 **空白鍵** 扯：死人從背後飛回來',
      touch: '走遠讓鏈子拉直，**扯** 亮起來就按：死人從背後飛回來',
      pad: '走遠讓鏈子拉直，地上亮起路線時按 **A** 扯：死人從背後飛回來',
    },
  },
  {
    id: 'hurl',
    text: { mouse: '尾端那個人，決定你的招。**右鍵** 擲掉他，就換下一個', touch: '尾端那個人，決定你的招。**擲** 掉他，就換下一個', pad: '尾端那個人，決定你的招。**RB** 擲掉他，就換下一個' },
  },
];

const WALK = 3; // 公尺
const SHOW = 0.6; // 每句至少留在畫面上的秒數
const STAY = 12; // 沒做到也不能一直掛著
const REST = 8;
const OUTRO = 0.35; // 做到之後打勾停留

export function createTutorial(saved, onChange) {
  let step = saved.done ? STEPS.length : Math.min(saved.step, STEPS.length);
  let shown = 0;
  let walked = 0;
  let last = null;
  let passed = false;
  let charged = false;
  let outro = 0;
  let stay = 0;
  let quiet = 0;

  const check = {
    move: () => walked >= WALK,
    sweep: (g, has) => has('sweep') || has('slam'),
    // 規則還沒有順勢時直接跳過
    flow: (g, has) => g.player.flow === undefined || g.player.flow > 0 || has('flow'),
    // 蓄到一半以上再放開才算
    charge: (g) => {
      const p = g.player;
      if (p.charge === undefined) return true;
      if (p.act === 'charge') {
        charged = p.charge > 0.5;
        return false;
      }
      return charged;
    },
    hook: (g, has) => has('hook') || g.corpses.length >= 2,
    yank: (g, has, events) => events.some((e) => e.type === 'yank' && e.full),
    hurl: (g, has) => has('hurl'),
  };

  // 提示淡出後，什麼情況值得再講一次
  const timely = {
    move: () => true,
    sweep: (g) => g.enemies?.length > 0,
    flow: (g) => g.player.act === 'sweep',
    charge: (g) => g.enemies?.length > 1,
    hook: (g) => g.enemies?.length > 0,
    yank: (g) => g.player.yankReady,
    hurl: (g) => g.corpses.length > 1,
  };

  return {
    /** 同一句最多連續顯示 12 秒，歇 8 秒，時機對了再出現。 */
    get visible() { return passed || quiet <= 0; },
    get current() { return STEPS[step] ?? null; },
    get index() { return step; },
    get passed() { return passed; },
    update(g, events, dt) {
      const now = STEPS[step];
      if (!now) return false;
      shown += dt;
      if (quiet > 0) {
        quiet -= dt;
        if (quiet <= 0 && !timely[now.id](g)) quiet = 0.01;
      } else if ((stay += dt) > STAY) {
        stay = 0;
        quiet = REST;
      }
      const p = g.player;
      if (last) walked += Math.hypot(p.x - last.x, p.z - last.z);
      last = { x: p.x, z: p.z };
      if (!passed) {
        passed = check[now.id](g, (type) => events.some((e) => e.type === type), events);
        if (!passed) return false;
      }
      outro += dt;
      if (outro < OUTRO || shown < SHOW) return false;
      step += 1;
      shown = walked = outro = stay = quiet = 0;
      passed = false;
      onChange(step, step >= STEPS.length);
      return true;
    },
  };
}
