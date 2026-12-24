# 一個人的軍隊（loop-army）

每次死掉時間就倒轉，過去每一輪的你會照原樣重播，一起打王。

- 玩：用瀏覽器開 `index.html`（單一檔案，免安裝、免連線）
- 改完重建：`npm install`（第一次）→ `npm run build`
- 測試：`npm test`；數值模擬：`npm run balance`

| 檔案 | 內容 |
|------|------|
| `src/sim.js` | 遊戲規則與數值（王血量、招式時間表、傷害），調手感改這裡 |
| `src/main.js` | 流程、輸入、HUD |
| `src/world.js` | 3D 模型與特效 |
| `src/audio.js` | 程式合成音效 |
