# 課堂搶答系統 (Classroom Buzzer)

2026 軟體工程期末專題（OpenSpec 組）。老師從雲端 Google Sheets 匯入填空式學習單 (Guided Notes)，學生分組線上搶答，最後把搶答成功的答案寫回原本的 Google Sheet。

規格文件在 [`openspec/changes/add-classroom-buzzer-system/`](openspec/changes/add-classroom-buzzer-system/)，包括 proposal、specs、design、tasks。

## 功能

- **老師端**
  - 設定組數。
  - 貼上 Google Sheets 網址匯入題目，只用題號表示，題數和 Guided Notes 一致。
  - 開始、結束搶答。
  - 即時查看每題的搶答成功組別，以及後來送出的組別與順序。
  - 搶答結束後，把答案匯出到原 Sheet 的作答填空格。
- **學生端**
  - 選擇「第 x 組」。
  - 搶答開始後以組別為單位作答，每組每題只能送出一次，送出後不能修改。
  - 搶答結束後查看結果。
- **搶答規則**
  - 每題獨立判定，最早送出的組別勝出。
  - 題目被搶走後仍然可以送出，但後到的答案只會列在老師端，不會被採用。
- **可見範圍**：搶答結束前，學生只看得到自己組別的答案，也看不出某題是否已被搶走。
- **同步**：所有使用者的活動階段即時同步（未匯入 → 準備中 → 搶答中 → 已結束），不需要重新整理頁面。

## 環境需求

- Node.js 20.12 以上（開發時使用 v24）
- 一個 Google Cloud Service Account（用來讀寫 Google Sheets）

## 設定 Google Sheets 存取

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立或選擇一個專案。
2. 在「API 和服務 → 程式庫」啟用 **Google Sheets API**。
3. 在「IAM 與管理 → 服務帳戶」建立一個服務帳戶，然後在「金鑰」分頁新增一把 **JSON** 金鑰並下載。
4. 把金鑰檔放到專案的 `credentials/service-account.json`。這個資料夾已經列在 `.gitignore`，**金鑰絕對不能 commit**。
5. 複製環境變數範本：
   ```bash
   cp .env.example .env
   ```
   `.env` 內容如下，可以視需要修改：
   ```
   GOOGLE_APPLICATION_CREDENTIALS=./credentials/service-account.json
   PORT=3000
   ```
6. 打開要使用的 Guided Notes Google Sheet，按「共用」，把服務帳戶的 email（金鑰 JSON 裡的 `client_email`）加為**編輯者**。

## 安裝與啟動

```bash
npm install
npm start
```

開啟 http://localhost:3000，選擇「我是老師」或「我是學生」。要模擬多個組別，可以開多個瀏覽器分頁或視窗，每個學生分頁各自選一組。

## 操作流程

1. **老師**：設定組數，貼上 Google Sheets 網址後按「匯入」。網址可以帶 `#gid=` 指定工作表；不帶的話就用第一個工作表。
2. **學生**：選擇組別後加入，等待老師開始。
3. **老師**：按「開始搶答」，所有學生端會立刻進入作答畫面。
4. **學生**：在各題輸入答案並送出。
5. **老師**：即時查看作答狀況，再按「結束搶答」。
6. **所有人**：查看搶答結果。
7. **老師**：按「匯出答案至 Google Sheet」，各題搶答成功的組別與答案會以「`第 x 組：答案`」的格式（例如 `第 3 組：CPU`）寫進原 Sheet 的填空格。

## Guided Notes 格式需求

系統依**欄位標題文字**動態定位題目，不寫死任何儲存格位置：

- Sheet 中必須有一列同時包含「**題號**」與「**作答**」兩個標題儲存格，標題中的空白會被忽略。
- 「題號」欄下方的每個數字儲存格（例如 `1`、`2`）就是一題。題號之間可以有空白列。
- 每題的填空格是**同一列**中「作答」欄的儲存格。如果是合併儲存格，會寫入合併範圍的左上角。
- 題目敘述不會被匯入，系統只以題號表示題目。
- 範例見 [`sample/軟工期末專案_單題_範例.xlsx`](sample/)。題組格式屬於額外功能，本系統不支援。

## 開發

```bash
npm test   # node:test unit tests and Socket.IO integration test (no Google access needed)
```

| 路徑 | 說明 |
|---|---|
| `src/server.js` | Express 加上 Socket.IO，負責事件處理與依角色過濾的推播 |
| `src/activity.js` | 活動狀態機、搶答判定、各角色的 snapshot |
| `src/sheets/locator.js` | Guided Notes 定位、網址解析、A1 notation、合併儲存格處理 |
| `src/sheets/client.js` | Google Sheets API 匯入與匯出，以及錯誤訊息轉換 |
| `public/` | 入口頁、老師端、學生端（純 HTML/JS） |
| `test/` | 單元測試與整合測試 |

## 限制

- 狀態只存在伺服器記憶體中，重啟伺服器後活動會重置。
- 系統只在本機執行，同一時間只支援一場活動。
- 不需要密碼驗證，因此學生可以自由選擇組別。
