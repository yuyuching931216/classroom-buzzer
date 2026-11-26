# activity-lifecycle Specification

## Purpose

定義搶答活動的階段、老師如何切換階段，以及階段如何在老師與所有學生之間即時同步。

## Requirements

### Requirement: Activity phases
系統 SHALL 依序維護以下活動階段：未匯入、準備中（已匯入題目、尚未開始）、搶答中、已結束。同一時間只會有一個階段。

#### Scenario: Initial phase
- **WHEN** 系統剛啟動
- **THEN** 活動階段為「未匯入」

#### Scenario: Phase after import
- **WHEN** 老師成功匯入題目
- **THEN** 活動階段變為「準備中」

### Requirement: Teacher starts the activity
老師 SHALL 能在「準備中」階段開始搶答，開始後階段變為「搶答中」。開始搶答前 MUST 已經匯入題目並設定好組數。

#### Scenario: Start activity
- **WHEN** 階段為「準備中」且組數已設定，老師按下開始搶答
- **THEN** 階段變為「搶答中」

#### Scenario: Cannot start without questions
- **WHEN** 階段為「未匯入」，老師嘗試開始搶答
- **THEN** 系統不允許開始

### Requirement: Teacher ends the activity
老師 SHALL 能在「搶答中」階段結束搶答，結束後階段變為「已結束」。進入「已結束」後，系統 MUST NOT 再接受任何答案。

#### Scenario: End activity
- **WHEN** 階段為「搶答中」，老師按下結束搶答
- **THEN** 階段變為「已結束」

#### Scenario: Submission after end
- **WHEN** 階段為「已結束」，學生嘗試送出答案
- **THEN** 系統拒絕這次送出

### Requirement: Synchronize phase to all users
活動階段改變時，系統 SHALL 主動把新階段推送給所有已連線的老師端與學生端，使用者不需要重新整理頁面。新連線或重新整理的使用者 SHALL 立即取得目前的階段與相關資料。

#### Scenario: Students see start immediately
- **WHEN** 老師按下開始搶答
- **THEN** 所有已連線的學生端不需要重新整理，就切換成作答畫面

#### Scenario: Students see end immediately
- **WHEN** 老師按下結束搶答
- **THEN** 所有已連線的學生端不需要重新整理，就停止作答並顯示搶答結果

#### Scenario: Late joiner
- **WHEN** 搶答中有學生新開啟學生端並選擇組別
- **THEN** 該學生直接進入作答畫面，並看到自己組別已送出的答案
