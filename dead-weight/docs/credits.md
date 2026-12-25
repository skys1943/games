# 素材來源
- 遊戲中的人物、場景、特效、音樂與音效：全部由程式產生，沒有外部素材
- three.js 0.187（MIT，`licenses/three-LICENSE.txt`）
- 標題與大字：Yuji Boku（SIL OFL 1.1，`licenses/YujiBoku-OFL.txt`），取自 npm `@fontsource/yuji-boku` 5.3.2。原字型缺的「扯拖砍砸你」用同字型部件拼成。新增大字時改 `tools/font-chars.txt` 後執行 `python3 tools/font.py <原字型> src/ui/brush.woff2 - tools/font-chars.txt`（需要 fontTools）
- 標題主視覺（`assets/title/*.webp`）：作者自製並授權採用，製作素材與授權清單見 [`assets/title/credits.md`](../assets/title/credits.md)
