// 音檔配樂：哪首曲子用哪個檔、從哪裡接回去。沒給檔案或解碼失敗時，music.js 改放 score.js 的合成曲。

// from、to（秒）是聽感相同的兩點：播到 to 就用 blend 秒交叉淡化接回 from。start＝第一次從哪裡開始。
// 原檔只有約 -30 LUFS，gain 把它拉到跟合成曲一樣響。calm＝清完房間、選門時的音量倍率。
export const TRACKS = {
  bg: { start: 1.8, from: 13.3, to: 114.57, blend: 2, gain: 13.5, calm: 0.6 },
  boss: { start: 0, from: 6.75, to: 59.72, blend: 0.3, gain: 17, calm: 1 }, // 145 BPM，剛好 32 小節
};
/** 曲名 → 音檔。沒列的（撕名、屍潮、勝、敗）一律用合成曲。 */
export const TRACK_OF = { title: 'bg', battle: 'bg', faceless: 'bg', boss: 'boss', scribe: 'boss', nameless: 'boss' };

/** 把接點直接混進波形，之後用內建循環播放就不會有縫。回傳循環的起訖秒數。 */
export function seam(channels, rate, { from, to, blend }) {
  const n = Math.round(blend * rate), a = Math.round(from * rate), b = Math.round(to * rate);
  for (const d of channels) {
    if (b + n > d.length) throw new Error('音檔比循環點短');
    for (let i = 0; i < n; i++) {
      const k = ((i + 0.5) / n) * (Math.PI / 2);
      d[b + i] = d[b + i] * Math.cos(k) + d[a + i] * Math.sin(k);
    }
  }
  return { loopStart: (a + n) / rate, loopEnd: (b + n) / rate };
}

/** files＝{bg, boss}（Uint8Array）。get(曲名)：undefined＝用合成曲，null＝還在解碼，其餘為可播放的音檔。 */
export function loadTracks(ctx, files = {}) {
  const state = {};
  const all = Object.keys(TRACKS).filter((id) => files[id]).map(async (id) => {
    state[id] = null;
    try {
      const buffer = await ctx.decodeAudioData(files[id].slice().buffer);
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
      state[id] = { id, buffer, ...TRACKS[id], ...seam(channels, buffer.sampleRate, TRACKS[id]) };
    } catch (err) {
      delete state[id];
      console.warn(`音樂 ${id} 無法解碼，改放合成曲：`, err);
    }
  });
  return { get: (song) => state[TRACK_OF[song]], ready: Promise.all(all) };
}
