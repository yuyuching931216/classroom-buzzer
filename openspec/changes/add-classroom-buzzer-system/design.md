# Design

## Context

- 這是全新專案，沒有任何既有程式碼。動機請見 proposal.md 的 Why。
- 規格要求：直接串接雲端 Google Sheets 讀寫、不能用靜態儲存格匯入或匯出（助教會換一份 Guided Notes 測試）、不能洩漏金鑰、只需要在本機模擬，不必架設對外伺服器。
- 範本結構（`sample/軟工期末專案_單題_範例.xlsx`）：第 4 列是標題列（B 欄「題號」、C:F 合併「題目」、G:H 合併「作答」），題號 1 到 6 在 B5、B7…B15，各題之間隔一列空白，作答填空格是同一列的 G:H 合併儲存格。
- 本機環境：Node.js v24、npm 12、git 2.41、gh CLI。

## Goals / Non-Goals

**Goals:**
- 單一 Node.js process 同時提供 HTTP 頁面與即時推播，用 `npm start` 就能啟動。
- 匯入與匯出的定位邏輯是純函式，不需要連線 Google 就能用單元測試驗證。
- 搶答判定在伺服器端完成，前端只負責顯示。

**Non-Goals:**
- 不做資料持久化。server 重啟後活動狀態重置。
- 不支援多個同時進行的活動或教室，系統只有一個全域活動。
- 不處理題組（同一題號下的多個子填空）及其他 [額外功能]。
- 不做使用者身分驗證或防作弊（例如學生冒用其他組別）。

## Decisions

### D1. 技術選型：Node.js + Express + Socket.IO + googleapis，前端用純 HTML/JS
- Express 提供靜態頁面與少量 REST API，Socket.IO 負責階段同步與作答即時推播，`googleapis` 是官方的 Sheets API client。
- 前端不使用框架，以免多一層 build 流程，降低四天內完成的風險。
- 替代方案：Python (FastAPI + websockets) 也可行，但 Node 的 Socket.IO 在斷線重連、room 管理上比較省事。Polling 則無法滿足「即時同步」的體驗。

### D2. 狀態只存在伺服器記憶體中，用單一 `Activity` 物件管理
```
Activity {
  phase: 'NOT_IMPORTED' | 'READY' | 'ANSWERING' | 'ENDED'
  groupCount: number | null
  sheet: { spreadsheetId, sheetId, sheetTitle } | null
  questions: [{ number, answerCell: { row, col } }]   // 0-based grid coordinates
  submissions: Map<questionNumber, [{ group, answer, receivedAt }]>  // in arrival order
}
```
- 勝者就是 `submissions[q][0]`；後到的答案也放在同一個陣列，只用來顯示給老師看。規格允許不保存，但放在記憶體裡就能讓老師重新整理後仍然看得到，成本很低。匯出時只取 index 0。
- 「每組每題一次」的檢查是看 `submissions[q]` 裡有沒有同一組。
- 判定先後的依據是伺服器處理 socket 事件的順序。Node 是單執行緒 event loop，同一題的「檢查加寫入」本身就是原子操作，不需要加鎖。
- 階段轉移集中在 `Activity` 的方法裡，非法轉移一律回傳錯誤：
```
NOT_IMPORTED --import--> READY --start--> ANSWERING --end--> ENDED
                 READY --import(re)--> READY
```
- 組數在 `NOT_IMPORTED` 或 `READY` 階段可以設定，`start` 時必須已經設定。

### D3. Guided Notes 定位演算法（純函式 `locateQuestions(grid)`）
輸入是二維字串陣列（Sheets API 的 formatted values），輸出是題目清單或錯誤：
1. 由上往下逐列掃描，找到第一列同時存在儲存格內容（trim 後）等於「題號」與「作答」的列，當作標題列，記下 `numberCol` 與 `answerCol`。
2. 從標題列的下一列開始，往下掃 `numberCol`：內容符合 `^\d+(\.0+)?$` 的儲存格就是一題，題號取整數，`answerCell = { row, col: answerCol }`。
3. 找不到標題列，或掃不到任何題目，都回傳錯誤。題號重複也回傳錯誤。
- 讀取時使用 `FORMATTED_VALUE`，因為範本題號在 Sheets 中顯示為 `1`，而 xlsx 匯出時可能是 `1.0`，regex 兩種都能接受。
- 替代方案：在填空格放佔位符。這需要修改助教的 Guided Notes，不採用；依標題文字定位就能處理助教的新檔。

### D4. Sheets API 存取
- 認證：使用 Service Account，金鑰 JSON 路徑由環境變數 `GOOGLE_APPLICATION_CREDENTIALS` 指定（`googleapis` 原生支援）。建議放在專案內的 `credentials/` 並列入 `.gitignore`，另外提供 `.env.example` 說明。
- 解析網址：從網址抓出 `/spreadsheets/d/<id>`，以及（如果有）`#gid=<sheetId>`。沒有 gid 就用第一個工作表。
- 匯入：先呼叫 `spreadsheets.get`（fields 只取 `sheets(properties(sheetId,title),merges)`）找出目標工作表與合併範圍，再呼叫 `spreadsheets.values.get` 讀取整張工作表的 formatted values，交給 `locateQuestions`。
- 匯出：對每個有勝者的題目，如果 `answerCell` 落在某個合併範圍內，就改用該範圍的左上角，然後用一次 `spreadsheets.values.batchUpdate`（`valueInputOption: RAW`）以 A1 notation 寫入。座標轉 A1 的邏輯同樣是可測試的純函式。
- 錯誤處理：API 錯誤（404、403 等）轉成使用者看得懂的訊息回傳給老師端，`Activity` 狀態維持不變。

### D5. 即時通訊與可見範圍控制
- Socket.IO rooms：老師加入 `teacher`，學生選組後加入 `group:<n>`。
- 廣播：
  - `phase` 變更（附上題號清單、組數）→ 所有人
  - `teacher:state`（完整的 submissions）→ 只送 `teacher`
  - `group:state`（只含該組自己的答案）→ 只送 `group:<n>`
  - `results`（每題的勝者）→ 只在 `ENDED` 時送給所有人
- 可見範圍完全由伺服器端過濾：學生端收到的資料裡根本不會有其他組的資訊，避免透過 DevTools 偷看。
- 送出答案用 Socket.IO 的 acknowledgement 回報成功或錯誤原因（例如空白、重複送出、不在搶答中），但回應內容 MUST NOT 透露該題是否已被搶走。
- 新連線時伺服器主動送出目前的 snapshot（依角色過濾），處理晚加入與重新整理的情況。

### D6. 專案結構
```
package.json
src/
  server.js            # Express + Socket.IO wiring
  activity.js          # Activity state machine (pure, unit-tested)
  sheets/locator.js    # locateQuestions, A1 conversion, merge resolution (pure, unit-tested)
  sheets/client.js     # googleapis calls (import / export)
public/
  index.html           # role selection
  teacher.html + teacher.js
  student.html + student.js
  style.css
test/                  # node:test unit tests
```
- 測試使用 Node 內建的 `node:test`，不另外引入測試框架。

## Risks / Trade-offs

- [助教的 Guided Notes 標題文字和範本不同，例如「題 號」或「答案」] → 比對前先移除空白；關鍵字集中定義成常數，必要時好修改。README 註明格式需求。
- [助教沒有我們的 Service Account 金鑰] → README 寫清楚如何建立自己的 Service Account、啟用 Sheets API、共用 Sheet。金鑰絕不進 repo。
- [server 重啟就遺失進行中的活動] → 本機 demo 可以接受；這是刻意的取捨（見 Non-Goals）。
- [學生可以任意選擇其他組別冒名送出] → 規格不要求驗證，接受這個限制。
- [多位組員同時送出同一題] → 伺服器依接收順序只接受第一筆，第二筆回傳「本組已送出」。
- [Sheets API 有配額限制] → 匯入與匯出各只有少數幾次呼叫，匯出時使用 batchUpdate 一次寫完。
