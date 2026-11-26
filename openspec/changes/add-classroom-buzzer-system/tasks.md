# Tasks

## 1. 專案初始化與版本控制

- [ ] 1.1 執行 `git init`，建立 `.gitignore`（排除 `node_modules/`、`credentials/`、`.env`），驗證：`git status` 中看不到 credentials 與 .env
- [ ] 1.2 建立 `package.json`，安裝 `express`、`socket.io`、`googleapis`，設定 `npm start` 與 `npm test`（`node --test`），驗證：`npm install` 成功，`npm test` 可以執行（此時 0 個測試）
- [ ] 1.3 建立 design D6 的目錄結構與 `.env.example`（只寫 `GOOGLE_APPLICATION_CREDENTIALS=./credentials/service-account.json`、`PORT=3000`），驗證：檔案存在且不含真實金鑰
- [ ] 1.4 使用 `gh repo create` 建立 GitHub repo 並推送初始 commit，驗證：`git remote -v` 有 origin，GitHub 上看得到 commit

## 2. 活動狀態機（activity-lifecycle、participant-access、buzz-answering 的核心邏輯）

- [ ] 2.1 實作 `src/activity.js`：階段轉移（import/start/end）、組數設定與鎖定、非法轉移回傳錯誤，驗證：`test/activity.test.js` 涵蓋 activity-lifecycle 各 scenario 與組數驗證，全部通過
- [ ] 2.2 實作送出邏輯：空白拒絕、非搶答中拒絕、每組每題一次、依接收順序判定勝者、後到答案保留但不採用，驗證：測試涵蓋 buzz-answering 的「First group wins」、「Questions judged independently」、「Resubmit same question」、「Submit after question taken」，全部通過
- [ ] 2.3 實作依角色過濾的 snapshot（teacher 完整資料／group 只有自己的答案／ENDED 時的 results，沒人作答顯示為無），驗證：測試確認 group snapshot 不含其他組資料，也看不出題目是否已被搶走

## 3. Guided Notes 定位（guided-notes-sheets 純邏輯）

- [ ] 3.1 實作 `src/sheets/locator.js` 的 `locateQuestions(grid)`：依「題號」、「作答」標題列定位、題號 regex、錯誤（沒有標題列、沒有題目、題號重複），驗證：以單題範本內容建立 fixture，測試得到 6 題、填空格都在 G 欄的對應列
- [ ] 3.2 加入「不同版面」測試：標題列與欄位移位後仍然能正確定位；找不到標題列時回傳錯誤，驗證：`npm test` 通過
- [ ] 3.3 實作 Sheets URL 解析（spreadsheetId、gid）、0-based 座標轉 A1 notation（含工作表名稱的 quoting）、合併儲存格轉左上角，驗證：單元測試通過

## 4. Google Sheets API 串接

- [ ] 4.1 實作 `src/sheets/client.js` 的匯入：`spreadsheets.get`（properties、merges）加上 `values.get`（FORMATTED_VALUE），再交給 locator，驗證：以 Service Account 對一份共用的單題範本副本手動匯入，得到 6 題
- [ ] 4.2 實作匯出：只寫有勝者的題目，處理合併儲存格，使用 `values.batchUpdate`（RAW），驗證：手動匯出後在 Google Sheets 中確認答案寫在原本的作答格，其他儲存格不變
- [ ] 4.3 把 API 錯誤（無效網址、403 沒有權限、404）轉成中文錯誤訊息，驗證：分別用錯誤網址與沒有共用的 Sheet 測試，老師端顯示對應訊息且狀態不變

## 5. 伺服器與即時同步

- [ ] 5.1 實作 `src/server.js`：Express 靜態頁面、Socket.IO rooms（teacher、group:n）、老師事件（setGroupCount/import/start/end/export）、學生事件（joinGroup/submit with ack），驗證：`npm start` 後伺服器啟動，console 沒有錯誤
- [ ] 5.2 實作連線時送出 snapshot，以及每次狀態變更時依 design D5 廣播，驗證：開兩個學生分頁加一個老師分頁，老師開始或結束搶答時，學生分頁不需要重新整理就切換畫面

## 6. 前端介面

- [ ] 6.1 `public/index.html`：選擇老師或學生，驗證：點選後分別進入對應頁面，不要求密碼
- [ ] 6.2 老師端：組數設定、貼網址匯入（顯示題號清單或錯誤）、開始／結束按鈕（依階段啟用或停用）、即時作答狀況表（每題的勝者與後到答案、順序）、結果與匯出按鈕，驗證：依 participant-access、activity-lifecycle、guided-notes-sheets 的 scenario 手動操作一遍
- [ ] 6.3 學生端：選組（組數未設定時顯示提示）、依階段顯示等待／作答／結果畫面、每題的輸入框與送出鈕（送出後鎖定並顯示自己的答案）、錯誤提示，驗證：依 buzz-answering 的 scenario 手動操作，確認看不到其他組資訊

## 7. 文件與整合驗證

- [ ] 7.1 撰寫 `README.md`：功能簡介、Service Account 建立與 Sheets API 啟用步驟、Sheet 共用、`.env` 設定、啟動方式、Guided Notes 格式需求（「題號」、「作答」標題），驗證：依 README 從零開始操作可以成功啟動
- [ ] 7.2 端對端手動驗證：老師加上至少 2 組學生走完「設定組數 → 匯入 → 開始 → 多組搶答（含後到、重複送出）→ 結束 → 檢視結果 → 匯出」，並用一份版面不同的自製 Guided Notes 再跑一次匯入與匯出，驗證：所有 spec scenario 都符合，Google Sheet 寫入正確
- [ ] 7.3 掃描 repo 確認沒有金鑰或機敏資料（`git ls-files` 加上 grep `private_key`），提交並推送到 GitHub，驗證：GitHub repo 是最新版本且不含 credentials

## Workflow follow-up

- 實作與驗證完成後，執行 `/opsx:verify` 再 `/opsx:archive`，並把封存結果推送到 GitHub。
