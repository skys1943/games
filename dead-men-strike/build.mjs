// 把程式全部塞進單一 index.html，沒有外部檔案，雙擊就能玩。
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const result = await build({
  entryPoints: [at('src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2021',
  write: false,
  charset: 'utf8',
});
const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = readFileSync(at('src/index.html'), 'utf8');
if (!page.includes('/*GAME*/')) throw new Error('src/index.html 少了 /*GAME*/');
const html = page.replace('/*GAME*/', () => js);
writeFileSync(at('index.html'), html);
console.log('index.html', Math.round(Buffer.byteLength(html) / 1024), 'KB');
