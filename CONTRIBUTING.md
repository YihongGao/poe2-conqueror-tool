# 開發指南

給想修改或建置 PoE2 征服者助手的人。使用說明見 [README.md](README.md)。

## 環境

- Windows 10 或 11
- Node.js 24（和 CI 相同）

```bash
npm install            # 也會下載 Electron
npm start              # 建置並啟動
npm test               # vitest
npm run typecheck      # tsc
npm run data           # 從 poe2db 重建 data/troops.json 與 data/portraits/
npm run oracle         # 與 SK 網站的推薦結果對答案（開發用，不進 repo、不隨工具發佈）
npm run package        # 產生 release/ 下的安裝檔
```

## 開發用參數

只在未打包的開發版有效，例如 `node_modules/electron/dist/electron.exe . --frame fixtures/screenshots/army-01.png`。

| 參數 | 作用 |
|---|---|
| `--frame <png>` | 用這張截圖代替螢幕截圖，啟動後立刻分析一次 |
| `--plan-fixture <json>` | 不辨識也不計算，直接顯示這份結果 |
| `--capture` | 啟動後立刻截一次真正的螢幕並分析 |
| `--save-frame <png 或資料夾>` | 把截到的畫面存檔，檢查辨識器看到什麼；給資料夾時每次截圖各存一張 |
| `--shot <png>` | 面板畫好後存一張截圖 |
| `--fake-update <版本>` | 假裝是安裝版並找到這個新版本，可以走完更新提示與下載進度 |
| `--data-dir <資料夾>` | 改用這個資料夾存設定與兵種庫，例如空資料夾可以看第一次啟動的樣子 |

開發版的資料存在 `%APPDATA%\poe2-conqueror-tool-dev`，正式版存在 `%APPDATA%\poe2-conqueror-tool`。

`fixtures/screenshots/` 是辨識用的遊戲截圖與正確答案，涵蓋 3840×2160、2560×1440 與 1920×1080。

## 推薦邏輯

- 依敵方各兵種的兵力權重（數量 × 戰力）計算陣容構成，對每個可用兵種打分：克制對方標籤（巨型、不死、野獸、人類、輕型）、抗遠程、抗物理、免疫不潔魔法、免疫目眩等加分，被對方克制的扣分。
- 排陣型時，推薦理由看正對面的敵兵；弱點看同一列的兩個敵兵（前排與後排）。這和遊戲一致：同一列有幾個敵兵剋它，就有幾個紅色箭頭。
- 每格挑完兵後，同一排再兩兩交換位置，找更合適的配置。仍然被剋的格子用紅框與 ⚠ 標出，被幾個敵兵剋就有幾個 ⚠。
- 推薦兵種與避雷清單看整支敵軍。
- 怕火、怕冰、怕電也算被剋。這項資料 poe2db 沒有，來自遊戲內提示框的圖示，記在 [`data/elements.json`](data/elements.json)，還在補齊（見 [issue #1](https://github.com/YihongGao/poe2-conqueror-tool/issues/1)）；沒列到的兵種當作不怕任何元素。
- 互剋（雙方都對彼此造成加倍傷害）時，我方這格戰力高於那個敵兵才算打平，否則當成弱點避開。
- 規則參考 [SK POE2 planner](https://sk-poe2-planner.l-sk860722.workers.dev/#/conquerors) 的征服者頁面，程式與資料為本專案自行實作。`npm run oracle` 會列出和 SK 不同之處；刻意不同的地方寫在 `tools/oracle.ts` 開頭。

## 發佈新版

GitHub Actions（`.github/workflows/ci.yml`）在每次 push 到 `main` 與每個 pull request 時執行型別檢查、測試與建置。只有推上 `v*` tag 才會發佈，所以 push 到 `main` 不會發新版。

1. 把 `package.json` 的 `version` 改成新版號，例如 `0.2.0`。
2. 在 `docs/release-notes/v0.2.0.md` 寫給玩家看的更新說明。沒有這個檔案時，release 會使用 GitHub 自動產生的說明。只寫這版的變更與安裝方式；致謝只放在 README，不寫進 release 說明。
3. commit 並 push 到 `main`，再推上同名 tag：`git tag -a v0.2.0 -m v0.2.0 && git push origin v0.2.0`。

CI 通過後，workflow 會打包並建立 GitHub release `v0.2.0`，附上安裝檔、`.blockmap`、`latest.yml` 與免安裝版 zip。安裝版依 `latest.yml` 下載更新；`latest.yml` 只列安裝檔，所以免安裝版只提示有新版，不會自動安裝。tag 與 `package.json` 的版本不一致時，發佈會失敗。
