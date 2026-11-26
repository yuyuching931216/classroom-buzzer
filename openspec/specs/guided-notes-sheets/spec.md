# guided-notes-sheets Specification

## Purpose

定義系統怎麼透過 Google Sheets API，從雲端 Google Sheets 匯入 Guided Notes 題目，以及怎麼把搶答勝出的答案寫回原本的填空格。

## Requirements

### Requirement: Import Guided Notes from Google Sheets
老師 SHALL 能貼上 Google Sheets 網址，讓系統直接從雲端讀取 Guided Notes。系統 MUST NOT 要求老師先下載檔案。匯入的題目只以題號表示，不需要匯入題目敘述。

#### Scenario: Import by URL
- **WHEN** 老師貼上一份已共用給系統服務帳號的 Google Sheets 網址並按下匯入
- **THEN** 系統從該 Sheet 讀取資料，在老師端列出所有題號

#### Scenario: Sheet not accessible
- **WHEN** 老師貼上的網址無效，或該 Sheet 沒有共用給系統服務帳號
- **THEN** 系統顯示匯入失敗及原因（例如網址錯誤、沒有權限），不改變目前的活動狀態

### Requirement: Locate questions dynamically
系統 MUST 依內容動態定位題目與填空格，MUST NOT 寫死任何儲存格位置。系統 SHALL 找出同一列中同時含有「題號」與「作答」的標題列。題號欄之下每個數字儲存格算一題，該題的填空格是同一列的作答欄儲存格。

#### Scenario: Standard template
- **WHEN** 匯入的 Sheet 是單題範本（標題列在第 4 列，題號 1 到 6 分布在 B 欄，作答在 G 欄）
- **THEN** 系統識別出 6 題，第 n 題的填空格位於該題所在列的 G 欄

#### Scenario: Different layout
- **WHEN** 匯入另一份 Guided Notes，標題列、題號欄與作答欄位在不同的列或欄
- **THEN** 系統依標題文字重新定位，仍然正確識別出所有題目與填空格

#### Scenario: Header not found
- **WHEN** 匯入的 Sheet 找不到同時含有「題號」與「作答」的標題列
- **THEN** 系統顯示格式不符的錯誤，不匯入任何題目

### Requirement: Question count matches Guided Notes
匯入後的題數 MUST 等於 Guided Notes 中題號欄的題目數量，題號 SHALL 沿用 Guided Notes 上的題號。

#### Scenario: Count matches
- **WHEN** Guided Notes 有 6 個題號
- **THEN** 系統匯入 6 題，題號依序為 1 到 6

### Requirement: Import only before activity starts
系統 SHALL 只在搶答開始前允許匯入（或重新匯入）題目。

#### Scenario: Re-import before start
- **WHEN** 搶答還沒開始，老師重新匯入另一份 Sheet
- **THEN** 系統以新的題目清單取代舊的

#### Scenario: Import blocked during activity
- **WHEN** 搶答中或搶答結束後，老師嘗試匯入
- **THEN** 系統拒絕匯入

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
