// 第一局的提示：一次一句，做到才換下一句。這裡只有規則，不碰 DOM。
export const STEPS = [
  {
    id: 'move',
    text: { mouse: '**WASD** 走路。鏈上那個人會跟著你', touch: '左邊拖曳走路。鏈上那個人會跟著你', pad: '**左搖桿** 走路。鏈上那個人會跟著你' },
  },
  {
    id: 'sweep',
    text: { mouse: '按住 **左鍵**，拿他掃過去。第三下會砸地', touch: '按住 **掃**，拿他掃過去。第三下會砸地', pad: '按住 **RT**，拿他掃過去。第三下會砸地' },
  },
  {
    id: 'flow',
    text: {
      mouse: '甩到底的瞬間再按一次 **左鍵**，順勢更快更痛。按著不放會累',
      touch: '甩到底的瞬間再按一次 **掃**，順勢更快更痛。按著不放會累',
      pad: '甩到底的瞬間再按一次 **RT**，順勢更快更痛。按著不放會累',
    },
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
const OUTRO = 0.35; // 做到之後打勾停留

export function createTutorial(saved, onChange) {
  let step = saved.done ? STEPS.length : Math.min(saved.step, STEPS.length);
  let shown = 0;
  let walked = 0;
  let last = null;
  let passed = false;
  let outro = 0;

  const check = {
    move: () => walked >= WALK,
    sweep: (g, has) => has('sweep') || has('slam'),
    // 規則還沒有順勢時直接跳過
    flow: (g, has) => g.player.flow === undefined || g.player.flow > 0 || has('flow'),
    hook: (g, has) => has('hook') || g.corpses.length >= 2,
    yank: (g, has, events) => events.some((e) => e.type === 'yank' && e.full),
    hurl: (g, has) => has('hurl'),
  };

  return {
    get current() { return STEPS[step] ?? null; },
    get index() { return step; },
    get passed() { return passed; },
    update(g, events, dt) {
      const now = STEPS[step];
      if (!now) return false;
      shown += dt;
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
      shown = walked = outro = 0;
      passed = false;
      onChange(step, step >= STEPS.length);
      return true;
    },
  };
}
