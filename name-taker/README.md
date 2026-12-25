# 奪名者
殺了王，撕下他的名字，他的招就是你的。黑暗奇幻動作遊戲，瀏覽器就能玩，電腦、手機（橫向或直向）、手把都行。

## 怎麼玩
直接開 `index.html`。

| | 鍵鼠 | 觸控 | 手把 |
|---|---|---|---|
| 移動 | WASD | 左半邊拖曳 | 左搖桿 |
| 瞄準 | 滑鼠 | 拖曳招式鈕，地上顯示落點，拖回鈕上放開＝取消；點一下自動瞄準 | 右搖桿；不推就自動瞄準 |
| 進門 | 走進去，或 F | 走進去 | 走進去，或 LB |
| 鏈雷 | 左鍵按住 | 按住 | RT |
| 斬行 | 右鍵 | 點或拖 | RB／LT |
| 火雨 | Q | 點或拖 | X |
| 起屍 | E | 點或拖 | Y |
| 奪來的名 | R | 點或拖 | B |
| 翻滾 | 空白 | 點 | A |
| 撿／撕名 | 走過去，或 F | 走過去，或點「撕」 | 走過去，或 LB |
| 暫停 | Esc | 右上角 | Start |

一場五間房：清完選一件裝備，再從兩道門挑下一間，牌子上寫著房型與獎賞；第五間之後是喪鐘王。拿到吞雷管後按住鏈雷蓄力，拿到牽魂索後再按一次起屍，亡僕會撲出去。

撕到的名字會存起來，下一場開始就能用。存檔在瀏覽器的 `name-taker-v1`。

## 開發
```
npm ci
npm test                 # 規則與存檔
npm run build            # 產生單一 index.html
node test/browser.mjs    # 真瀏覽器檢查，pc、phone、portrait 三個瀏覽器同時跑
node test/browser.mjs phone --only=rooms,gear # 只跑一種模式、某幾段；PAGE=檔案 指定頁面，SHOTS=資料夾 指定截圖位置
```
網址參數（測試用）：`?at=boss`、`?at=finale`、`?at=2`（第幾間）、`?at=3&room=pit`（指定房型：hall、pit、bells、hold、crypt），可加 `&relics=boots,fork&names=toll&seed=5`。
主控台有 `__nt`：`__nt.manual = true` 後時間只由 `__nt.step(步數, 指令)` 推進。

企劃 `docs/spec.md`、模組介面 `docs/contract.md`、素材來源 `docs/credits.md`。
