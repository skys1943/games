// 把程式與 three.js 打包成單一 index.html，雙擊就能玩。
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'index.html';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, legalComments: 'inline', charset: 'utf8', loader: { '.woff2': 'dataurl', '.css': 'text', '.png': 'dataurl', '.ogg': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.mp3': 'binary' } });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
writeFileSync(out, readFileSync('src/index.html', 'utf8').replace('/*BOOTIMG*/', () => `data:image/webp;base64,${readFileSync('src/ui/boot.webp', 'base64')}`).replace('/*GAME*/', () => js)); // 載入圖放在程式前面，網路慢也先看得到
console.log(out, Math.round(js.length / 1024), 'KB');
