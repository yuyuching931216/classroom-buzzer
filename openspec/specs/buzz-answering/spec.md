# buzz-answering Specification

## Purpose

定義學生依組別作答與送出的規則、每題最早送出者勝出的判定方式、老師與學生各自看得到的資訊範圍，以及搶答結果的檢視。

## Requirements

### Requirement: Group answers and submits per question
在「搶答中」階段，學生 SHALL 能以組別為單位，針對任一題輸入簡答文字並送出。每題各自獨立送出。空白答案 MUST 被拒絕。

#### Scenario: Submit an answer
- **WHEN** 搶答中，第 2 組學生在第 1 題輸入「CPU」並送出
- **THEN** 系統記錄第 2 組對第 1 題的答案與送出時間

#### Scenario: Empty answer
- **WHEN** 學生送出只有空白的答案
- **THEN** 系統拒絕送出，並提示答案不能為空

#### Scenario: Not in answering phase
- **WHEN** 階段不是「搶答中」，學生嘗試送出
- **THEN** 系統拒絕送出

### Requirement: One submission per group per question
每組每題 MUST 只能送出一次，送出後不能修改或撤回。

#### Scenario: Resubmit same question
- **WHEN** 第 2 組已經送出第 1 題，同組學生（同一人或另一位組員）再次送出第 1 題
- **THEN** 系統拒絕這次送出，第 2 組第 1 題的答案維持第一次送出的內容

### Requirement: Earliest submission wins
每題 SHALL 以伺服器接收的先後順序判定勝者：最早送出該題的組別就是該題的勝出組別，其答案就是該題的搶答結果。勝者一經判定 MUST NOT 被之後的送出取代。

#### Scenario: First group wins
- **WHEN** 第 3 組先送出第 1 題，之後第 1 組也送出第 1 題
- **THEN** 第 1 題的勝出組別是第 3 組，搶答結果是第 3 組的答案

#### Scenario: Questions judged independently
- **WHEN** 第 3 組最先送出第 1 題，第 1 組最先送出第 2 題
- **THEN** 第 1 題由第 3 組勝出，第 2 題由第 1 組勝出

### Requirement: Late submissions accepted but not adopted
某題已經有勝出組別後，其他尚未送出該題的組別 SHALL 仍然可以送出。這些後到的答案只顯示在老師端，MUST NOT 被採用為結果、MUST NOT 被匯出，也不需要保存。

#### Scenario: Submit after question taken
- **WHEN** 第 1 題已由第 3 組勝出，第 5 組送出第 1 題
- **THEN** 系統接受送出，第 5 組看到自己的答案已送出，老師端在第 1 題下列出第 5 組的答案，第 1 題的結果仍然是第 3 組

### Requirement: Students cannot see other groups before end
在「已結束」之前，學生端 MUST 只顯示自己組別的作答狀況與答案，MUST NOT 顯示或透露其他組別的答案、送出狀態，或某題是否已被搶走。

#### Scenario: Own answers visible
- **WHEN** 搶答中，第 2 組已送出第 1 題
- **THEN** 第 2 組的學生端顯示第 1 題已送出及其答案內容

#### Scenario: Other groups hidden
- **WHEN** 搶答中，第 3 組已經搶下第 1 題
- **THEN** 第 2 組的學生端看不到第 3 組的答案，也看不出第 1 題已被搶走，仍然可以作答第 1 題

### Requirement: Teacher monitors answering status
老師端 SHALL 在搶答中即時顯示每題的作答狀況，包括勝出組別及其答案，以及後到組別的答案與送出順序，不需要重新整理頁面。

#### Scenario: Live update on submission
- **WHEN** 搶答中有任一組送出答案
- **THEN** 老師端立即在對應題目下顯示該組及其答案，並標示是否為勝出組別

### Requirement: View results after end
進入「已結束」後，老師與學生 SHALL 都能檢視搶答結果：每題的題號、勝出組別與勝出答案。沒有任何組別送出的題目 SHALL 顯示為無人作答。

#### Scenario: Student views results
- **WHEN** 老師結束搶答
- **THEN** 學生端顯示每題的勝出組別與答案

#### Scenario: Question without submissions
- **WHEN** 搶答結束時第 4 題沒有任何組別送出
- **THEN** 結果中第 4 題顯示為無人作答
