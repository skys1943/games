# 裝備欄沒有上限（sword-hoarder）

放置 + 增量：勇者自動打怪，掉的每把武器全部掛在身上，而且每一把都會攻擊。

- 玩：用瀏覽器開 `index.html`（單一檔案，免安裝、免連線）
- 改完重建：`npm install`（第一次）→ `npm run build`
- 測試：`npm test`；節奏模擬：`npm run balance`（可加參數：`node test/balance.mjs 每幾秒看一次 總分鐘`）

| 檔案 | 內容 |
|------|------|
| `src/sim.js` | 規則與數值（武器、升級、怪物血量、熔煉、離線），調節奏改這裡 |
| `src/main.js` | 面板、存檔、離線收益 |
| `src/view.js` | 3D 畫面 |
| `src/audio.js` | 程式合成音效 |
