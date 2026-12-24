# 背包會打架（bag-brawl）

放置 ARPG：勇者自動刷怪掉裝，你整理背包。裝備怎麼擺、跟誰相鄰，決定戰力。

- 玩：用瀏覽器開 `index.html`（單一檔案，免安裝、免連線）
- 改完重建：`npm install`（第一次）→ `npm run build`
- 測試：`npm test`；節奏模擬：`npm run balance`（可加參數：`node test/balance.mjs 總分鐘 每幾秒整理一次`）；裝備平衡：`node test/usage.mjs`；傳說強度：`node test/legend.mjs`；轉生節奏：`node test/rebirth.mjs 總分鐘`

| 檔案 | 內容 |
|------|------|
| `docs/spec.md` | 設計規格 |
| `src/sim.js` | 規則與數值（裝備、相鄰效果、詞綴、掉落、離線），調平衡改這裡 |
| `src/main.js` | 背包拖曳、面板、存檔 |
| `src/icons.js` | 裝備圖示 |
| `src/view.js` | 3D 戰鬥畫面 |
| `src/models.js` | 勇者與怪物模型 |
| `src/audio.js` | 程式合成音效 |
