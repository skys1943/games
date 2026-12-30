# 素材來源
- 規則、介面、圖示（全部手繪 SVG）、特效、音樂與音效：本專案自製，由程式產生
- 人物模型與場景：本專案自製，模型由 `tools/models.py` 產生（Python 3.13＋bpy；人體底模為 MakeHuman 衍生的 CC0 資料，見 `tools/models_lib.py` 檔頭）
- 第二座墓（浸書墓）的抄經王、墨童、裝訂僧、書架、黑水著色器、經紙貼圖：同上，全部自製；經紙的仿字筆畫由 `src/view/paper.js` 程式畫出，不是真的文字，也沒有新增外部素材
- 場景與人物貼圖：Poly Haven，CC0 1.0（https://polyhaven.com/license ），清單見 `../../studio/cc0-textures/README.md`
- 主角模型 `assets/hero.glb`、`assets/hero-*.webp`：以 ChatGPT 產生的全身圖，用 Microsoft TRELLIS.2（MIT）轉成 3D，再由 `tools/hero_bake.py` 減面烘焙、`tools/hero.py` 綁骨；披風、碎冠、大劍為本專案自製
- 標題主視覺 `src/ui/title*.webp`：以 ChatGPT 產生的 AI 圖，再由 `tools/title_art.py` 補邊並抽出發光層
- three.js 0.187：MIT，`licenses/three-LICENSE.txt`
- 標題與大字：Yuji Boku（Copyright 2021 The Yuji Project Authors），SIL OFL 1.1，`licenses/YujiBoku-OFL.txt`；取自 npm `@fontsource/yuji-boku`。原字型沒有的「你、砸、拖、啃、殮」用同字型的部件拼成，「沉、吞、焰」借用「沈、呑、焔」的字形
  - 新增大字：改 `tools/font-chars.txt`，再執行 `python3 tools/font.py <原字型 woff2> src/ui/brush.woff2 tools/font-chars.txt`（需要 fontTools、brotli）
