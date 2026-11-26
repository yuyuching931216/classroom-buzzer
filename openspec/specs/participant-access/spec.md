# participant-access Specification

## Purpose

定義搶答系統中老師與學生兩種角色怎麼進入系統，包含老師設定組數，以及學生選擇自己所屬的組別。

## Requirements

### Requirement: Two user roles without password
系統 SHALL 提供「老師」與「學生」兩種角色，使用者進入系統時選擇角色，不需要帳號密碼驗證。老師端與學生端 SHALL 是兩個不同的操作介面。

#### Scenario: Enter as teacher
- **WHEN** 使用者在入口頁選擇「老師」
- **THEN** 系統顯示老師端介面，不要求輸入密碼

#### Scenario: Enter as student
- **WHEN** 使用者在入口頁選擇「學生」
- **THEN** 系統顯示選擇組別的畫面，不要求輸入密碼

### Requirement: Teacher configures group count
老師 SHALL 能在搶答開始前設定組數（正整數）。搶答中與搶答結束後，組數 MUST NOT 再被變更。

#### Scenario: Set group count before activity
- **WHEN** 老師在搶答開始前把組數設為 6
- **THEN** 學生的組別選單出現「第 1 組」到「第 6 組」

#### Scenario: Reject invalid group count
- **WHEN** 老師輸入 0、負數或非整數作為組數
- **THEN** 系統拒絕這次設定，並顯示錯誤訊息，原本的組數不變

#### Scenario: Group count locked during activity
- **WHEN** 搶答已經開始，老師嘗試變更組數
- **THEN** 系統不允許變更

### Requirement: Student selects a group
學生 SHALL 從老師設定的組別中選擇一組（「第 x 組」）後才能參與搶答。同一組可以有多位學生同時登入，他們代表同一個組別。

#### Scenario: Select group
- **WHEN** 學生在組別選單中選擇「第 3 組」
- **THEN** 該學生之後的作答與送出都以第 3 組的名義進行

#### Scenario: Group not configured yet
- **WHEN** 老師還沒設定組數，學生就開啟學生端
- **THEN** 系統提示尚未開放選組，學生不能進入作答畫面

#### Scenario: Multiple students in one group
- **WHEN** 兩位學生都選擇「第 2 組」
- **THEN** 兩人看到相同的第 2 組作答狀態，其中任何一人送出某題，就視為第 2 組已送出該題
