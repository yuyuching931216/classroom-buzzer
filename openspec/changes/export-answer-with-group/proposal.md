# Proposal

## Why

目前匯出時，填空格只會寫入勝出答案（例如 `CPU`），老師回頭看 Guided Notes 時無法知道是哪一組答對的。答案前加上組別，匯出結果就能直接當作搶答紀錄。

## What Changes

- 匯出寫入填空格的內容，從「答案」改為「`第 <組別> 組：<答案>`」，例如 `第 3 組：CPU`。數字前後各有一個空格，冒號是全形「：」，冒號後面沒有空格。這和老師端畫面的寫法一致。
- 其他匯出行為不變：只寫入有勝出組別的題目、合併儲存格寫入左上角、沒有勝出組別的題目保持原樣、只能在搶答結束後匯出、錯誤處理方式不變。
- 畫面顯示、搶答判定，以及學生端與老師端的資料內容都不受影響。

## Capabilities

### New Capabilities
（無）

### Modified Capabilities
- `guided-notes-sheets`：修改「Export winning answers to original Sheet」，規定寫入填空格的內容格式為 `第 <組別> 組：<答案>`。

## Impact

- `src/activity.js`：匯出項目要帶上組別，並組出寫入用的文字。
- `test/activity.test.js`、`test/client.test.js`：更新匯出內容的預期值。
- `src/sheets/client.js`、Google Sheets API 的呼叫方式和 UI 都不需要修改。
- 這次改變了匯出結果，需要通知 SpecKit 小組，讓兩組系統功能保持一致。
