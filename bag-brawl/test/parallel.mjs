// 把獨立的模擬分給多個執行緒，最多用一半核心。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
export async function parallel(url, jobs, fn) {
  if (!isMainThread) { parentPort.on('message', i => parentPort.postMessage([i, fn(workerData[i])])); return null; }
  const out = [], n = Math.min(jobs.length, Math.max(1, availableParallelism() >> 1)); let next = 0;
  await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(url), { workerData: jobs, argv: process.argv.slice(2) }), go = () => { if (next < jobs.length) w.postMessage(next++); else { w.terminate(); ok(); } };
    w.on('message', ([i, r]) => { out[i] = r; go(); }); w.on('error', no); go();
  })));
  return out;
}
