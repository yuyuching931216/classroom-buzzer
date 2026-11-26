'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { io: connect } = require('socket.io-client');
const { createApp } = require('../src/server');

const QUESTIONS = [1, 2, 3].map((n) => ({ number: n, answerCell: { row: 2 + n * 2, col: 6 } }));

function fakeSheets() {
  const exported = [];
  return {
    exported,
    importGuidedNotes: async (url) => {
      if (!url.includes('/spreadsheets/d/')) throw new Error('Google Sheets 網址格式錯誤');
      return { sheet: { spreadsheetId: 'id', sheetId: 0, sheetTitle: 'S', title: 'Notes' }, questions: QUESTIONS };
    },
    exportAnswers: async (sheet, entries) => {
      exported.push(...entries);
      return { updatedCells: entries.length };
    },
  };
}

async function setup(t) {
  const sheets = fakeSheets();
  const { server, io } = createApp({ sheets });
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const clients = [];
  t.after(async () => {
    clients.forEach((c) => c.close());
    io.close();
    await new Promise((r) => server.close(r));
  });

  // Client wrapper that records every event and lets tests await the next one.
  function client(role) {
    const socket = connect(url, { auth: { role }, transports: ['websocket'], forceNew: true });
    clients.push(socket);
    const log = [];
    const waiters = [];
    socket.onAny((event, payload) => {
      log.push({ event, payload });
      for (const w of waiters.splice(0)) w();
    });
    return {
      socket,
      log,
      call: (event, payload) => socket.timeout(5000).emitWithAck(event, payload),
      async next(event, predicate = () => true) {
        for (;;) {
          const hit = [...log].reverse().find((e) => e.event === event && predicate(e.payload));
          if (hit) return hit.payload;
          await new Promise((r) => waiters.push(r));
        }
      },
    };
  }
  return { client, sheets };
}

test('full activity flow with two groups', async (t) => {
  const { client, sheets } = await setup(t);
  const teacher = client('teacher');
  const s1 = client('student');
  const s2 = client('student');
  const s2b = client('student'); // second member of group 2

  assert.equal((await teacher.next('teacher:state')).phase, 'NOT_IMPORTED');
  await s1.next('public:state');

  // Joining before group count is set is refused
  assert.equal((await s1.call('student:join', { group: 1 })).ok, false);

  assert.deepEqual(await teacher.call('teacher:setGroupCount', { groupCount: 0 }), { ok: false, error: '組數必須為正整數' });
  assert.equal((await teacher.call('teacher:setGroupCount', { groupCount: 2 })).ok, true);
  assert.equal((await teacher.call('teacher:start')).ok, false); // no questions yet

  assert.equal((await teacher.call('teacher:import', { url: 'bad' })).ok, false);
  assert.deepEqual(await teacher.call('teacher:import', { url: 'https://docs.google.com/spreadsheets/d/abc/edit' }), {
    ok: true,
    count: 3,
  });

  assert.equal((await s1.call('student:join', { group: 1 })).ok, true);
  assert.equal((await s2.call('student:join', { group: 2 })).ok, true);
  assert.equal((await s2b.call('student:join', { group: 2 })).ok, true);
  assert.equal((await s1.call('student:join', { group: 3 })).ok, false);

  // Phase sync: students see ANSWERING without asking
  assert.equal((await teacher.call('teacher:start')).ok, true);
  await s1.next('group:state', (s) => s.phase === 'ANSWERING');
  await s2.next('group:state', (s) => s.phase === 'ANSWERING');
  assert.equal((await teacher.call('teacher:setGroupCount', { groupCount: 5 })).ok, false);
  assert.equal((await teacher.call('teacher:import', { url: 'https://docs.google.com/spreadsheets/d/abc' })).ok, false);

  // Group 1 wins Q1; group 2 submits later and is accepted but not adopted
  const s2EventsBefore = s2.log.length;
  assert.equal((await s1.call('student:submit', { questionNumber: 1, answer: 'CPU' })).ok, true);
  assert.equal((await s1.call('student:submit', { questionNumber: 1, answer: 'ALU' })).ok, false);
  assert.equal((await s1.call('student:submit', { questionNumber: 2, answer: '  ' })).ok, false);
  // Group 2 received nothing because of group 1's submission (no timing leak)
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(s2.log.length, s2EventsBefore);

  assert.equal((await s2.call('student:submit', { questionNumber: 1, answer: 'GPU' })).ok, true);
  // Group mate cannot resubmit for the group
  assert.equal((await s2b.call('student:submit', { questionNumber: 1, answer: 'XPU' })).ok, false);
  assert.equal((await s2.call('student:submit', { questionNumber: 2, answer: '0' })).ok, true);

  const g2 = await s2b.next('group:state', (s) => Object.keys(s.answers).length === 2);
  assert.deepEqual(g2.answers, { 1: 'GPU', 2: '0' });
  assert.ok(!JSON.stringify(g2).includes('CPU'), 'group 2 must not see group 1 answers');

  const tState = await teacher.next('teacher:state', (s) => s.questions[1].submissions.length === 1);
  assert.deepEqual(
    tState.questions[0].submissions.map((s) => [s.order, s.group, s.answer, s.isWinner]),
    [[1, 1, 'CPU', true], [2, 2, 'GPU', false]]
  );

  // Export not allowed before end
  assert.equal((await teacher.call('teacher:export')).ok, false);

  // End: everyone sees results, submissions closed
  assert.equal((await teacher.call('teacher:end')).ok, true);
  const res = await s2.next('group:state', (s) => s.phase === 'ENDED');
  assert.deepEqual(res.results, [
    { number: 1, winner: { group: 1, answer: 'CPU' } },
    { number: 2, winner: { group: 2, answer: '0' } },
    { number: 3, winner: null },
  ]);
  assert.equal((await s1.call('student:submit', { questionNumber: 3, answer: 'x' })).ok, false);

  // Export writes winners only
  assert.deepEqual(await teacher.call('teacher:export'), { ok: true, updatedCells: 2 });
  assert.deepEqual(sheets.exported.map((e) => [e.number, e.answer]), [[1, '第 1 組：CPU'], [2, '第 2 組：0']]);

  // Late joiner sees current phase immediately
  const late = client('student');
  await late.next('public:state', (s) => s.phase === 'ENDED');
});
