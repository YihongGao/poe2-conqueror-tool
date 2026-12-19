# PoE2 征服者助手

Path of Exile 2「瓦爾克拉斯征服者」的小工具：在地圖上打開敵方據點的面板後按熱鍵，自動辨識敵方 2×4 陣容與兵力，並在面板旁顯示克制陣型、推薦兵種與避雷清單。

## 使用

1. 從 [Releases](https://github.com/YihongGao/poe2-conqueror-tool/releases/latest) 下載下列其中一種：
   - **安裝版** `PoE2-Conqueror-Helper-Setup-x.y.z.exe`：執行後可以選擇只裝給自己或所有使用者，以及安裝目錄。只裝給自己不需要系統管理員權限。之後的版本會在啟動時自動更新。
   - **免安裝版** `PoE2-Conqueror-Helper-x.y.z-portable.zip`：解壓縮到任一資料夾，執行裡面的 `PoE2 征服者助手.exe`。不會自動更新；有新版時，系統匣選單會出現「有新版本」，按下後開啟下載頁。

   兩種版本的設定與兵種清單都存在 `%APPDATA%\poe2-conqueror-tool`，彼此共用。第一次執行時 Windows SmartScreen 可能顯示「Windows 已保護您的電腦」：按「其他資訊」→「仍要執行」。程式目前沒有程式碼簽章。
2. 遊戲的顯示模式設為「無邊框視窗」（視窗化全螢幕）。獨佔全螢幕會蓋住 overlay。
3. 在世界地圖上點開敵方據點，看到「敵方戰力」與 2×4 陣容後，按 **Ctrl+Shift+Q**。
4. 結果面板會出現在敵方面板旁。左邊是推薦陣型，排列和遊戲的「你的軍隊」相同（I 前排在上、II 後排在下）；右邊是敵方陣容，辨識錯的格子可以點一下修正，推薦會立即重算。推薦兵種、輔助兵種、避雷與敵方組成預設收起，按面板下方的按鈕展開。想保留某格的兵種給別處用，按那格的「換一個」看下一個選擇；換過的格子左上角的 ↶ 或「還原」會找回原本的推薦。
5. 按 **F2** 隱藏面板，再按一次 F2 叫回上次看的內容（不會重新截圖）。Esc 也可以關閉。拖曳面板的標題列可以移動位置，位置會記住；雙擊標題列回到敵方面板旁。

### 只用你有的兵種

打開軍隊畫面（你的軍隊、預備部隊與各將領的軍隊），按同一個熱鍵。工具會記住畫面上所有兵種與數量，並切到「兵種庫」分頁讓你確認。之後的克制建議只用這些兵種，每個推薦格子會標出你擁有的數量。陣型會避開數量太少的兵種，並在標題旁顯示雙方戰力：我方是把陣型裡每個兵種全部投入的戰力，比敵方低時顯示紅色。戰力是數量乘上單位戰力的總和，和遊戲顯示的相同，不含克制效果。兵種有變動時，打開軍隊畫面再按一次熱鍵即可。

克制建議上方可以直接切換我方陣營、排除中立兵種、只用我有的兵種，以及兵種至少要有幾隻，選擇會保留到下次。其他設定（辨識熱鍵、顯示／隱藏熱鍵、同一兵種可分到多格）在面板右上角的齒輪或系統匣圖示的選單裡。F2 在工具執行時會被全系統攔截，和其他程式衝突時可以在設定裡換成別的鍵。

目前支援：繁體中文客戶端、3840×2160。其他解析度與英文介面之後加入。

## 這個工具做什麼、不做什麼

- 只在你按熱鍵時截一次畫面，在本機辨識與計算，不上傳截圖。
- 不送出任何鍵盤或滑鼠輸入給遊戲，不讀取遊戲記憶體。按一次熱鍵，遊戲裡不會發生任何動作。
- 網路只用來檢查本工具的更新。
- GGG 不為任何第三方工具背書，也不保證其是否被允許；本工具依照 GGG 對第三方工具「一次按鍵最多一個遊戲動作、不自動化」的原則設計為純顯示。疑問請洽 support@grindinggear.com。

## 推薦邏輯

依敵方各兵種的兵力權重（數量 × 戰力）計算陣容構成，對每個可用兵種打分：克制對方標籤（巨型、不死、野獸、人類、輕型）、抗遠程、抗物理、免疫不潔魔法、免疫目眩等加分；被對方克制的扣分；再依前後排與同列、相鄰的增益排出 2×4 陣型。規則參考 [SK POE2 planner](https://sk-poe2-planner.l-sk860722.workers.dev/#/conquerors) 的征服者頁面，程式與資料為本專案自行實作。

## 致謝

感謝 SK 的 [SK POE2 planner](https://sk-poe2-planner.l-sk860722.workers.dev/#/conquerors)。這個工具的構想來自它的征服者頁面：把敵方陣容整理成克制陣型，讓玩家不必自己翻每個兵種的詞綴。本工具把同樣的想法搬進遊戲裡，按一次熱鍵就能直接在遊戲畫面上看到建議。

## 資料來源與授權

- 兵種資料與頭像來自 [poe2db.tw](https://poe2db.tw/tw/Conquerors_of_Wraeclast_league)（CC BY-NC-SA 3.0），見 `data/README.md`。
- 遊戲名稱、文字與圖像屬於 Grinding Gear Games。本工具為非官方粉絲作品，與 GGG 無關。
- 程式碼採 MIT 授權（`LICENSE`）；`data/` 內容沿用 CC BY-NC-SA 3.0。

## 開發

```bash
npm install            # 也會下載 Electron
npm start              # 建置並啟動
npm test               # vitest
npm run typecheck      # tsc
npm run data           # 從 poe2db 重建 data/troops.json 與 data/portraits/
npm run oracle         # 開發用：與 SK 網站的推薦結果對答案（不進 repo、不隨工具發佈）
npm run package        # 產生 release/ 下的安裝檔
```

`fixtures/screenshots/` 是辨識用的 4K 遊戲截圖與正確答案。

## 發佈新版

GitHub Actions（`.github/workflows/ci.yml`）在每次 push 到 `main` 與每個 pull request 時執行型別檢查、測試與建置。發佈新版：

1. 把 `package.json` 的 `version` 改成新版號，例如 `0.2.0`。
2. 在 `docs/release-notes/v0.2.0.md` 寫給玩家看的更新說明。沒有這個檔案時，release 會使用 GitHub 自動產生的說明。
3. commit 並 push 到 `main`，再推上同名 tag：`git tag v0.2.0 && git push origin v0.2.0`。

CI 通過後，workflow 會打包並建立 GitHub release `v0.2.0`，附上安裝檔、`.blockmap`、`latest.yml` 與免安裝版 zip。安裝版依 `latest.yml` 自動更新；`latest.yml` 只列安裝檔，所以免安裝版只提示有新版，不會自動安裝。tag 與 `package.json` 的版本不一致時，發佈會失敗。
