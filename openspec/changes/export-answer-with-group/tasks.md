# Tasks

## 1. 匯出內容加上組別

- [x] 1.1 修改 `src/activity.js` 的 `exportEntries()`，讓每個項目的 `answer` 變成 `第 ${group} 組：${answer}`（只處理勝出組別），驗證：`test/activity.test.js` 的匯出測試預期 `第 1 組：CPU`，`npm test` 通過
- [x] 1.2 更新 `test/client.test.js` 匯出測試的輸入與預期值，確認 batchUpdate 寫入的是 `第 3 組：CPU`，驗證：`npm test` 通過
- [x] 1.3 更新 `test/server.test.js` 中匯出項目的預期值，例如 `[[1, '第 1 組：CPU'], [2, '第 2 組：0']]`，驗證：`npm test` 全部通過
- [x] 1.4 更新 README「操作流程」第 7 步，說明匯出內容格式為 `第 x 組：答案`，驗證：README 中可以看到該格式說明

## 2. 整合驗證

- [ ] 2.1 手動匯出到真的 Google Sheet，確認填空格內容為 `第 x 組：答案`，沒有人作答的題目保持原樣，驗證：在 Google Sheets 中目視確認
- [x] 2.2 commit 並推送到 GitHub，驗證：`git status` 顯示和 `origin/main` 同步
