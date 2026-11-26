# Spec Delta

## MODIFIED Requirements

### Requirement: Export winning answers to original Sheet
搶答結束後，老師 SHALL 能把每題勝出組別的答案寫回原本那份 Google Sheet 中該題的作答填空格。寫入內容 MUST 為「`第 <組別> 組：<答案>`」：組別數字前後各有一個半形空格，接著是全形冒號「：」，冒號後面直接接答案、沒有空格。如果填空格是合併儲存格，系統 SHALL 寫入合併範圍的左上角儲存格。沒有勝出組別的題目，填空格 MUST 保持不變。

#### Scenario: Export after activity ends
- **WHEN** 搶答已經結束，老師按下匯出
- **THEN** 原 Google Sheet 中每題作答欄填空格的內容變成該題勝出組別與答案，其他儲存格不受影響

#### Scenario: Export content includes group
- **WHEN** 第 1 題由第 3 組以「CPU」勝出，老師匯出
- **THEN** 第 1 題的填空格內容為 `第 3 組：CPU`

#### Scenario: Question without winner
- **WHEN** 匯出時第 4 題沒有任何組別送出答案
- **THEN** 第 4 題的填空格保持原樣

#### Scenario: Export blocked before end
- **WHEN** 搶答還沒結束，老師嘗試匯出
- **THEN** 系統不允許匯出

#### Scenario: Export failure
- **WHEN** 匯出時 Google Sheets API 回傳錯誤（例如服務帳號沒有編輯權限）
- **THEN** 系統顯示匯出失敗及原因，搶答結果保留，老師可以重試
