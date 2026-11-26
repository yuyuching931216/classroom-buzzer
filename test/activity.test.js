'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Activity, Phase } = require('../src/activity');

const SHEET = { spreadsheetId: 'id', sheetId: 0, sheetTitle: 'Sheet1', title: 'Notes' };
const QUESTIONS = [1, 2, 3, 4].map((n) => ({ number: n, answerCell: { row: 3 + n * 2, col: 6 } }));

function ready(groups = 6) {
  const a = new Activity();
  a.setGroupCount(groups);
  a.importQuestions(SHEET, QUESTIONS);
  return a;
}

function answering(groups = 6) {
  const a = ready(groups);
  a.start();
  return a;
}

function assertCode(fn, code) {
  assert.throws(fn, (err) => err.code === code);
}

// --- activity-lifecycle ---

test('initial phase is NOT_IMPORTED', () => {
  assert.equal(new Activity().phase, Phase.NOT_IMPORTED);
});

test('import moves phase to READY', () => {
  assert.equal(ready().phase, Phase.READY);
});

test('re-import before start replaces questions', () => {
  const a = ready();
  a.importQuestions(SHEET, [{ number: 1, answerCell: { row: 1, col: 1 } }]);
  assert.deepEqual(a.questionNumbers(), [1]);
  assert.equal(a.phase, Phase.READY);
});

test('cannot start without questions', () => {
  const a = new Activity();
  a.setGroupCount(3);
  assertCode(() => a.start(), 'CANNOT_START');
});

test('cannot start without group count', () => {
  const a = new Activity();
  a.importQuestions(SHEET, QUESTIONS);
  assertCode(() => a.start(), 'NO_GROUP_COUNT');
});

test('start then end', () => {
  const a = answering();
  assert.equal(a.phase, Phase.ANSWERING);
  a.end();
  assert.equal(a.phase, Phase.ENDED);
});

test('cannot end unless answering', () => {
  assertCode(() => ready().end(), 'CANNOT_END');
});

test('import blocked during and after activity', () => {
  const a = answering();
  assertCode(() => a.importQuestions(SHEET, QUESTIONS), 'IMPORT_LOCKED');
  a.end();
  assertCode(() => a.importQuestions(SHEET, QUESTIONS), 'IMPORT_LOCKED');
});

test('submission after end is rejected', () => {
  const a = answering();
  a.end();
  assertCode(() => a.submit(1, 1, 'CPU'), 'NOT_ANSWERING');
});

// --- participant-access: group count ---

test('valid group count is accepted', () => {
  const a = new Activity();
  a.setGroupCount(6);
  assert.equal(a.groupCount, 6);
  a.setGroupCount('4');
  assert.equal(a.groupCount, 4);
});

test('invalid group counts are rejected and keep previous value', () => {
  const a = new Activity();
  a.setGroupCount(5);
  for (const bad of [0, -1, 2.5, 'abc', '', null]) {
    assertCode(() => a.setGroupCount(bad), 'INVALID_GROUP_COUNT');
  }
  assert.equal(a.groupCount, 5);
});

test('group count locked during activity', () => {
  const a = answering();
  assertCode(() => a.setGroupCount(3), 'GROUP_COUNT_LOCKED');
});

// --- buzz-answering ---

test('first group wins', () => {
  const a = answering();
  a.submit(3, 1, 'CPU', 100);
  a.submit(1, 1, 'GPU', 200);
  assert.deepEqual(a.results()[0], { number: 1, winner: { group: 3, answer: 'CPU' } });
});

test('questions judged independently', () => {
  const a = answering();
  a.submit(3, 1, 'CPU');
  a.submit(1, 2, '0');
  const r = a.results();
  assert.equal(r[0].winner.group, 3);
  assert.equal(r[1].winner.group, 1);
});

test('resubmit same question is rejected and keeps first answer', () => {
  const a = answering();
  a.submit(2, 1, 'CPU');
  assertCode(() => a.submit(2, 1, 'ALU'), 'ALREADY_SUBMITTED');
  assert.equal(a.groupSnapshot(2).answers[1], 'CPU');
});

test('submit after question taken is accepted but not adopted', () => {
  const a = answering();
  a.submit(3, 1, 'CPU');
  a.submit(5, 1, 'MPU');
  const t = a.teacherSnapshot().questions[0].submissions;
  assert.deepEqual(t.map((s) => [s.order, s.group, s.isWinner]), [[1, 3, true], [2, 5, false]]);
  assert.equal(a.results()[0].winner.group, 3);
  assert.equal(a.groupSnapshot(5).answers[1], 'MPU');
});

test('empty answer rejected', () => {
  assertCode(() => answering().submit(1, 1, '   '), 'EMPTY_ANSWER');
});

test('submit rejected when not answering', () => {
  assertCode(() => ready().submit(1, 1, 'CPU'), 'NOT_ANSWERING');
});

test('invalid group or question rejected', () => {
  const a = answering(3);
  assertCode(() => a.submit(4, 1, 'x'), 'INVALID_GROUP');
  assertCode(() => a.submit(1, 99, 'x'), 'INVALID_QUESTION');
});

// --- visibility snapshots ---

test('group snapshot contains only own answers and no hint of taken questions', () => {
  const a = answering();
  a.submit(3, 1, 'CPU');
  a.submit(2, 2, '0');
  const snap = a.groupSnapshot(2);
  assert.deepEqual(snap.answers, { 2: '0' });
  assert.equal(snap.results, null);
  const json = JSON.stringify(snap);
  assert.ok(!json.includes('CPU'));
  assert.ok(!('questions' in snap));
});

test('results shown after end, unanswered questions have null winner', () => {
  const a = answering();
  a.submit(1, 1, 'CPU');
  a.end();
  const snap = a.groupSnapshot(2);
  assert.equal(snap.results.length, 4);
  assert.deepEqual(snap.results[0].winner, { group: 1, answer: 'CPU' });
  assert.equal(snap.results[3].winner, null);
  assert.ok(a.teacherSnapshot().results);
});

test('export entries contain winners only and require ENDED', () => {
  const a = answering();
  a.submit(1, 1, 'CPU');
  a.submit(2, 1, 'X');
  assertCode(() => a.exportEntries(), 'CANNOT_EXPORT');
  a.end();
  assert.deepEqual(a.exportEntries(), [{ number: 1, answerCell: QUESTIONS[0].answerCell, answer: '第 1 組：CPU' }]);
});

test('export value format is "第 <group> 組：<answer>"', () => {
  const a = answering();
  a.submit(3, 1, 'CPU');
  a.end();
  assert.equal(a.exportEntries()[0].answer, '第 3 組：CPU');
});
