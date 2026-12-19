# 資料來源

- `troops.json` 與 `portraits/` 由 `npm run data` 從 [poe2db.tw](https://poe2db.tw/tw/Conquerors_of_Wraeclast_league)（瓦爾克拉斯征服者聯盟頁的 Troops 分頁）產生，不要手改。
- poe2db 的內容採 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)：本資料夾沿用同一授權，並註明出處為 poe2db.tw。
- 兵種名稱、詞綴文字與頭像圖片屬於 Grinding Gear Games。本工具為非官方粉絲工具，與 GGG 無關。
- `counters`、`traits`、`buffs` 由英文詞綴經 `src/core/mods.ts` 的對照表推導；遇到對照表沒有的詞綴時，資料建置會失敗。
- `elements.json` 是手動維護的：兵種怕哪種元素、抗哪種元素，poe2db 沒有列出，只在遊戲內兵種提示框頭像右上角以圖示顯示（紅色火焰、雪花、閃電是怕火、怕冰、怕電；金色圖示是強化特質）。把兵種的繁中名稱加進對應清單即可，查過但沒有任何元素圖示的兵種放進「查過沒有」，方便知道哪些還沒查。名稱打錯時測試會失敗。工具啟動時把它併入 `troops.json`，不需要重新執行 `npm run data`。
