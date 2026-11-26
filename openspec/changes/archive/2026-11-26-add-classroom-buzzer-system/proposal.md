# Proposal

## Why

課堂上用填空式學習單 (Guided Notes) 進行搶答時，目前的做法是讓學生上台把答案寫在黑板上，相當耗時。我們要把這個活動搬到線上：老師直接從雲端 Google Sheets 匯入題目，各組在線上搶答，最後再把勝出的答案寫回原本的 Guided Notes。本 change 只實作《期末專題說明》中的 [核心功能]，不包含任何 [額外功能]。

## What Changes

- 新增一套在本機執行的 Web 搶答系統，有「老師」與「學生」兩種角色，不需要密碼驗證。
- 老師貼上 Google Sheets 網址，系統透過 Google Sheets API 讀取 Guided Notes，依「題號」、「作答」欄位標題動態定位題目與填空格，以題號表示題目，題數與 Guided Notes 一致。
- 老師預先設定組數，學生登入時自選「第 x 組」。
- 老師可以開始、結束搶答，所有使用者的活動階段（未匯入 → 準備中 → 搶答中 → 已結束）即時同步。
- 學生在搶答中以組別為單位作答並送出。每組每題只能送出一次，送出後不能修改。題目已被其他組搶走時，仍然可以送出。
- 每題獨立計算，最早送出的組別勝出。後到的答案只即時列在老師端，不保存、不採用、不匯出。
- 搶答結束前，學生只看得到自己組別的答案，看不到其他組的作答狀況。結束後才能檢視搶答結果。
- 老師可以即時檢視作答狀況與搶答結果，並把各題勝出組別的答案寫回原 Google Sheet 的作答填空格。
- 不包含：題組匯入、CSV 匯出、公平搶答機制，以及其他 [額外功能]。

## Capabilities

### New Capabilities
- `participant-access`: 老師與學生兩種角色的進入方式、老師設定組數、學生選擇組別。
- `guided-notes-sheets`: 透過 Google Sheets API 匯入 Guided Notes 題目（動態定位題號與填空格），以及把勝出答案匯出寫回原 Sheet。
- `activity-lifecycle`: 搶答活動的階段（未匯入、準備中、搶答中、已結束）、老師開始與結束搶答，以及階段在所有使用者之間的即時同步。
- `buzz-answering`: 學生依組別作答與送出、每題最早送出者勝出的判定、送出限制、各角色的可見範圍，以及搶答結果檢視。

### Modified Capabilities
（無）

## Impact

- 全新專案，目前沒有既有程式碼。會新增一個 Node.js 應用程式（後端 server 加上老師端、學生端兩個網頁）。
- 新增外部相依：Google Sheets API（`googleapis`）、即時通訊函式庫（Socket.IO）、Web framework（Express）。
- 需要 Google Cloud Service Account 憑證。憑證只放在本機，以環境變數指定路徑，並排除在 git 之外，不能進 repo。
- 使用者必須把 Guided Notes 的 Google Sheet 共用給 Service Account 的 email，並給予編輯權限。
- 專案需要 `git init` 並同步到 GitHub repo。
