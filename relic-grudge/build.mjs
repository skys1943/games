// 把程式、three.js 與模型全部塞進單一 index.html，雙擊就能玩。
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, legalComments: 'inline', charset: 'utf8', loader: { '.glb': 'binary' } });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
writeFileSync('index.html', readFileSync('src/index.html', 'utf8').replace('/*GAME*/', () => js));
console.log('index.html', Math.round(js.length / 1024), 'KB');
