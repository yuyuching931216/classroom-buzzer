'use strict';

// Activity phases (see spec: activity-lifecycle)
const Phase = Object.freeze({
  NOT_IMPORTED: 'NOT_IMPORTED',
  READY: 'READY',
  ANSWERING: 'ANSWERING',
  ENDED: 'ENDED',
});

class ActivityError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ActivityError';
    this.code = code;
  }
}

/**
 * In-memory state machine for a single buzzer activity.
 * All judging and visibility filtering happens here so the server only wires events.
 */
class Activity {
  constructor() {
    this.phase = Phase.NOT_IMPORTED;
    this.groupCount = null;
    this.sheet = null; // { spreadsheetId, sheetId, sheetTitle, title }
    this.questions = []; // [{ number, answerCell: { row, col } }]
    // questionNumber -> [{ group, answer, receivedAt }] in server arrival order; index 0 is the winner
    this.submissions = new Map();
  }

  isSetupPhase() {
    return this.phase === Phase.NOT_IMPORTED || this.phase === Phase.READY;
  }

  setGroupCount(value) {
    if (!this.isSetupPhase()) {
      throw new ActivityError('GROUP_COUNT_LOCKED', '搶答已開始，無法變更組數');
    }
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (!Number.isInteger(n) || n <= 0) {
      throw new ActivityError('INVALID_GROUP_COUNT', '組數必須為正整數');
    }
    this.groupCount = n;
  }

  importQuestions(sheet, questions) {
    if (!this.isSetupPhase()) {
      throw new ActivityError('IMPORT_LOCKED', '搶答開始後無法匯入題目');
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      throw new ActivityError('NO_QUESTIONS', '匯入的 Guided Notes 沒有任何題目');
    }
    this.sheet = sheet;
    this.questions = questions.map((q) => ({ number: q.number, answerCell: { ...q.answerCell } }));
    this.submissions = new Map(this.questions.map((q) => [q.number, []]));
    this.phase = Phase.READY;
  }

  start() {
    if (this.phase !== Phase.READY) {
      throw new ActivityError('CANNOT_START', '必須先匯入題目才能開始搶答');
    }
    if (this.groupCount === null) {
      throw new ActivityError('NO_GROUP_COUNT', '必須先設定組數才能開始搶答');
    }
    this.phase = Phase.ANSWERING;
  }

  end() {
    if (this.phase !== Phase.ANSWERING) {
      throw new ActivityError('CANNOT_END', '目前不在搶答中，無法結束');
    }
    this.phase = Phase.ENDED;
  }

  isValidGroup(group) {
    return this.groupCount !== null && Number.isInteger(group) && group >= 1 && group <= this.groupCount;
  }

  /**
   * Record a group's answer. Returns nothing on success, throws ActivityError otherwise.
   * Error responses never reveal whether another group already took the question.
   */
  submit(group, questionNumber, answer, now = Date.now()) {
    if (this.phase !== Phase.ANSWERING) {
      throw new ActivityError('NOT_ANSWERING', '目前不在搶答時間，無法送出');
    }
    if (!this.isValidGroup(group)) {
      throw new ActivityError('INVALID_GROUP', '組別無效');
    }
    const list = this.submissions.get(questionNumber);
    if (!list) {
      throw new ActivityError('INVALID_QUESTION', '題號不存在');
    }
    const text = typeof answer === 'string' ? answer.trim() : '';
    if (text === '') {
      throw new ActivityError('EMPTY_ANSWER', '答案不可為空');
    }
    if (list.some((s) => s.group === group)) {
      throw new ActivityError('ALREADY_SUBMITTED', '本組已送出此題，無法修改');
    }
    list.push({ group, answer: text, receivedAt: now });
  }

  questionNumbers() {
    return this.questions.map((q) => q.number);
  }

  publicSnapshot() {
    return {
      phase: this.phase,
      groupCount: this.groupCount,
      questionNumbers: this.questionNumbers(),
    };
  }

  /** Winner per question; null when nobody answered. */
  results() {
    return this.questions.map((q) => {
      const first = this.submissions.get(q.number)[0];
      return { number: q.number, winner: first ? { group: first.group, answer: first.answer } : null };
    });
  }

  teacherSnapshot() {
    return {
      ...this.publicSnapshot(),
      sheet: this.sheet ? { title: this.sheet.title, sheetTitle: this.sheet.sheetTitle } : null,
      questions: this.questions.map((q) => ({
        number: q.number,
        submissions: this.submissions.get(q.number).map((s, i) => ({
          order: i + 1,
          group: s.group,
          answer: s.answer,
          receivedAt: s.receivedAt,
          isWinner: i === 0,
        })),
      })),
      results: this.phase === Phase.ENDED ? this.results() : null,
    };
  }

  /** Only the given group's own answers; results of all groups only after the activity ends. */
  groupSnapshot(group) {
    const answers = {};
    for (const q of this.questions) {
      const own = this.submissions.get(q.number).find((s) => s.group === group);
      if (own) answers[q.number] = own.answer;
    }
    return {
      ...this.publicSnapshot(),
      group,
      answers,
      results: this.phase === Phase.ENDED ? this.results() : null,
    };
  }

  /** Answers to write back: winners only, with their target cell. */
  exportEntries() {
    if (this.phase !== Phase.ENDED) {
      throw new ActivityError('CANNOT_EXPORT', '搶答結束後才能匯出');
    }
    return this.questions
      .map((q) => ({ q, first: this.submissions.get(q.number)[0] }))
      .filter(({ first }) => first)
      .map(({ q, first }) => ({
        number: q.number,
        answerCell: q.answerCell,
        answer: formatExportValue(first.group, first.answer),
      }));
  }
}

/** Text written into the Guided Notes blank cell, e.g. "第 3 組：CPU". */
function formatExportValue(group, answer) {
  return `第 ${group} 組：${answer}`;
}

module.exports = { Activity, ActivityError, Phase, formatExportValue };
