# 開發筆記

工作室共通規則見 `../../studio/handbook.md`，這裡只記本遊戲的事。

## 上線前檢查
- `npm ci`、`npm test`、`npm run balance`、`npm run build`
- `node test/browser.mjs pc`、`phone`、`lost` 依序執行
- 存檔 key 是 `relic-grudge-v1`
- 規則層（data、loot、map、sim、save）不碰畫面
- 素材來源與授權記在 `credits.md`

## 雲端環境注意
- 雲端是 Linux、沒有顯示卡。`test/browser.mjs` 會依平台選參數：Linux 用軟體繪圖，瀏覽器預設 `/opt/pw-browsers/chromium`（連結，指向啟動 Chromium 的腳本），可用 `CHROME_PATH` 換掉；其他平台維持原本的 Chrome 與 `d3d11`
- 軟體繪圖約 3～11 FPS，遊戲每格最多推進 0.1 秒，所以會比時鐘慢。檢查裡要等遊戲動作時用 `wait(p, 毫秒)`（Linux 等遊戲內時間），逾時上限用 `ms(毫秒)`，不要直接寫 `waitForTimeout`
- 「按住名稱撿完會繼續走」曾時過時不過，已查明是測試問題：測試只合成按下、沒有放開，角色一直走，名稱每格移動約 30 像素而按空。逐格記錄 3 輪，名稱中心點都點得到，沒有被蓋住或抖動。合成 `pointerdown` 後要呼叫 `release(p)`，按名稱前先等 `still(p)`
- 雲端實測耗時：`pc` 約 4～5 分半、`phone` 約 2 分鐘、`lost` 約 35 秒；單一指令的時限要留夠
- 軟體繪圖的 FPS 和 `jank` 結果沒有參考價值（Linux 只印出、不判定），不要因此降畫質，也不要當成真機效能回報；可放寬等待時間，不可放寬正確性檢查
- 瀏覽器檢查一次跑一組
- `assets/raw/` 不在 repo，不要跑 `npm run assets`，除非重新下載了原始素材

## 已知狀況與建議起點
- 一張圖約 2 分鐘，目標 4～6 分鐘；旋風斬偏強、幾乎不用翻滾
- 線上首次載入曾量到約 22 秒（兩頁同時開），原因還沒查
- 真手機的手感、發熱、順暢度還沒有人測過
- 建議順序：怪物撿裝與仇家（本作特色）→ 傳奇 → 輔助石與其餘技能 → 改裝 → 第 3 階段
