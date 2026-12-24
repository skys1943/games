// 從 assets/raw 的 KayKit 原始檔挑出需要的模型與動畫，輸出精簡的 assets/*.glb。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, mergeDocuments, unpartition, getBounds } from '@gltf-transform/functions';
import { readdirSync, statSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), raw = 'assets/raw/';
const HERO = ['Idle', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', 'Spellcast_Shoot', '2H_Melee_Attack_Spinning', 'Dodge_Forward', 'Death_A'];
const SKEL = ['Idle_Combat', 'Walking_D_Skeletons', 'Running_C', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '2H_Melee_Attack_Chop', 'Unarmed_Melee_Attack_Punch_A', '1H_Melee_Attack_Jump_Chop', 'Death_C_Skeletons', 'Hit_A', 'Skeletons_Awaken_Floor'];
async function character(file, out, keep, drop = []) {
  const doc = await io.read(raw + file), root = doc.getRoot();
  for (const a of root.listAnimations()) {
    const cut = !keep.includes(a.getName());
    // IK 與控制骨不影響蒙皮，連同縮放軌一起拿掉
    for (const c of a.listChannels()) if (cut || /IK|control/.test(c.getTargetNode()?.getName() ?? 'IK') || c.getTargetPath() === 'scale') { c.getSampler()?.dispose(); c.dispose(); }
    if (cut) a.dispose();
  }
  for (const n of root.listNodes()) if (drop.includes(n.getName())) n.dispose();
  await doc.transform(resample(), dedup(), prune(), unpartition());
  await io.write('assets/' + out, doc);
}
// 多個小模型併成一個檔，每個模型是一個以檔名命名的頂層節點
async function bundle(dir, out) {
  let doc;
  for (const f of readdirSync(raw + dir).filter(f => f.endsWith('.gltf'))) {
    const d = await io.read(raw + dir + f), name = f.replace('.gltf', '');
    const s = d.getRoot().listScenes()[0], g = d.createNode(name), b = getBounds(s);
    for (const c of s.listChildren()) g.addChild(c);
    s.addChild(g);
    console.log(name.padEnd(24), b.min.map(v => v.toFixed(2)).join(' '), '|', b.max.map(v => v.toFixed(2)).join(' '));
    if (!doc) doc = d; else mergeDocuments(doc, d);
  }
  const [main, ...rest] = doc.getRoot().listScenes();
  for (const s of rest) { for (const c of s.listChildren()) main.addChild(c); s.dispose(); }
  await doc.transform(dedup(), prune({ keepLeaves: false }), unpartition());
  await io.write('assets/' + out, doc);
}
await Promise.all([
  character('hero.glb', 'hero.glb', HERO, ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable']),
  character('warrior.glb', 'warrior.glb', SKEL),
  character('minion.glb', 'minion.glb', []),
]);
await bundle('p/', 'props.glb'); await bundle('w/', 'weapons.glb');
for (const f of readdirSync('assets').filter(f => f.endsWith('.glb'))) console.log(f, Math.round(statSync('assets/' + f).size / 1024), 'KB');
