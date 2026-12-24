# 〈殺一個，多一個〉美術樣板
- **怎麼看**：直接開 `index.html`（單檔、可離線）。標題 → 開始 → 第六夜；點任一張羊皮卡重播收編，右上可靜音。數字是假資料，換旗與挖墳只是外觀。
- **手法**：three.js 即時 3D，人馬、國王、王城全由程式建模；自寫光影（月光逆光、魂火與火盆打光）、平面投影、霧、景深、泛光；羊皮、鐵、蠟封由 Canvas 生成；音效由 WebAudio 合成。沒有外部圖片。
- **還不到可販售水準**：近看人物仍是簡單幾何，臉、手與布料沒有細節；小兵動作簡化，衝鋒不是逐一格鬥；音效沒有真人試聽；沒有在實機量過幀率。
- **生圖需求**：沒有。
- **字型**（只嵌入用到的字）：Yuji Boku（標題與手寫字，Kinuta Font Factory，取自 npm `@fontsource/yuji-boku`）、Noto Serif TC（內文與數字，Google，取自 npm `@fontsource/noto-serif-tc`），都是 SIL OFL 1.1，可商用再散布。
- **程式庫**：three.js 0.187，MIT。授權全文都在 `licenses/`。
- **重建**：`npm install && npm run build`（原始碼在 `src/`，`node_modules` 不進 repo）。
