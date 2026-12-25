# 奪名者
殺了王，撕下他的名字，他的招就是你的。黑暗奇幻動作遊戲，瀏覽器就能玩，電腦、手機（橫向或直向）、手把都行。

## 怎麼玩
直接開 `index.html`。

| | 鍵鼠 | 觸控 | 手把 |
|---|---|---|---|
| 移動 | WASD | 左半邊拖曳 | 左搖桿 |
| 瞄準 | 滑鼠 | 拖曳招式鈕；點一下自動瞄準 | 右搖桿；不推就自動瞄準 |
| 鏈雷 | 左鍵按住 | 按住 | RT |
| 斬行 | 右鍵 | 點或拖 | RB／LT |
| 火雨 | Q | 點或拖 | X |
| 起屍 | E | 點或拖 | Y |
| 奪來的名 | R | 點或拖 | B |
| 翻滾 | 空白 | 點 | A |
| 撿／撕名 | 走過去，或 F | 走過去，或點「撕」 | 走過去，或 LB |
| 暫停 | Esc | 右上角 | Start |

撕到的名字會存起來，下一場開始就能用。存檔在瀏覽器的 `name-taker-v1`。

## 開發
```
npm ci
npm test                 # 規則與存檔
npm run build            # 產生單一 index.html
node test/browser.mjs pc # 真瀏覽器檢查，另有 phone、portrait，可分開跑；SHOTS=資料夾 指定截圖位置
```
網址參數（測試用）：`?at=boss`、`?at=finale`、`?at=2`（波數），可加 `&relics=boots,fork&names=toll&seed=5`。
主控台有 `__nt`：`__nt.manual = true` 後時間只由 `__nt.step(步數, 指令)` 推進。

企劃 `docs/spec.md`、模組介面 `docs/contract.md`、素材來源 `docs/credits.md`。
