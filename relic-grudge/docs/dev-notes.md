# 開發筆記

工作室共通規則見 `../../studio/handbook.md`，這裡只記本遊戲的事。

## 上線前檢查
- `npm ci`、`npm test`、`npm run balance`、`npm run build`
- `node test/browser.mjs pc`、`phone`、`lost` 依序執行
- 存檔 key 是 `relic-grudge-v1`
- 規則層（data、loot、map、sim、save）不碰畫面
- 素材來源與授權記在 `credits.md`

## 雲端環境注意
- 雲端是 Linux、沒有顯示卡。`test/browser.mjs` 目前寫死 Windows 的 `d3d11`，第一次開工先改成依平台選參數（Linux 用 `--use-angle=swiftshader --enable-unsafe-swiftshader --no-sandbox`，瀏覽器可用 `CHROME_PATH`），並保留 Windows 原本的行為
- 軟體繪圖的 FPS 和 `jank` 結果沒有參考價值，不要因此降畫質，也不要當成真機效能回報；可放寬等待時間，不可放寬正確性檢查
- 瀏覽器檢查一次跑一組
- `assets/raw/` 不在 repo，不要跑 `npm run assets`，除非重新下載了原始素材

## 已知狀況與建議起點
- 一張圖約 2 分鐘，目標 4～6 分鐘；旋風斬偏強、幾乎不用翻滾
- 線上首次載入曾量到約 22 秒（兩頁同時開），原因還沒查
- 真手機的手感、發熱、順暢度還沒有人測過
- 建議順序：雲端測試能跑 → 怪物撿裝與仇家（本作特色）→ 傳奇 → 輔助石與其餘技能 → 改裝 → 第 3 階段
