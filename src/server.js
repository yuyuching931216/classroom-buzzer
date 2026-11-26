'use strict';

const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { Server } = require('socket.io');
const { Activity } = require('./activity');
const sheetsClient = require('./sheets/client');

const PORT = Number(process.env.PORT) || 3000;

function createApp({ sheets = sheetsClient } = {}) {
  const app = express();
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const server = http.createServer(app);
  const io = new Server(server);
  const activity = new Activity();
  let busy = false; // serializes slow Google Sheets operations

  /** Push role-filtered state to every connected client. */
  async function broadcast() {
    io.to('teacher').emit('teacher:state', activity.teacherSnapshot());
    const students = await io.in('students').fetchSockets();
    for (const s of students) sendStudentState(s);
  }

  /**
   * Send a student only their own view, and only when it actually changed, so other
   * groups' submissions cannot be inferred from update timing.
   */
  function sendStudentState(socket, { force = false } = {}) {
    const group = socket.data.group;
    let event;
    let snapshot;
    if (group && activity.isValidGroup(group)) {
      event = 'group:state';
      snapshot = activity.groupSnapshot(group);
    } else {
      if (group) socket.data.group = null;
      event = 'public:state';
      snapshot = activity.publicSnapshot();
    }
    const key = event + JSON.stringify(snapshot);
    if (!force && socket.data.lastSent === key) return;
    socket.data.lastSent = key;
    socket.emit(event, snapshot);
  }

  /** Wrap a handler so it always answers the ack with { ok, error?, ...data }. */
  function handle(fn) {
    return async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const data = await fn(payload ?? {});
        reply({ ok: true, ...(data || {}) });
      } catch (err) {
        reply({ ok: false, error: err.message || '發生未知錯誤' });
      }
    };
  }

  async function exclusive(fn) {
    if (busy) throw new Error('另一個匯入／匯出作業進行中，請稍候');
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  }

  io.on('connection', (socket) => {
    const role = socket.handshake.auth?.role;

    if (role === 'teacher') {
      socket.join('teacher');
      socket.emit('teacher:state', activity.teacherSnapshot());

      socket.on('teacher:setGroupCount', handle(async ({ groupCount }) => {
        activity.setGroupCount(groupCount);
        await broadcast();
      }));

      socket.on('teacher:import', handle(({ url }) => exclusive(async () => {
        if (!activity.isSetupPhase()) throw new Error('搶答開始後無法匯入題目');
        const { sheet, questions } = await sheets.importGuidedNotes(url);
        activity.importQuestions(sheet, questions);
        await broadcast();
        return { count: questions.length };
      })));

      socket.on('teacher:start', handle(async () => {
        activity.start();
        await broadcast();
      }));

      socket.on('teacher:end', handle(async () => {
        activity.end();
        await broadcast();
      }));

      socket.on('teacher:export', handle(() => exclusive(async () => {
        const entries = activity.exportEntries();
        const { updatedCells } = await sheets.exportAnswers(activity.sheet, entries);
        return { updatedCells };
      })));
      return;
    }

    // Students (default role)
    socket.join('students');
    sendStudentState(socket);

    socket.on('student:join', handle(async ({ group }) => {
      const g = Number(group);
      if (activity.groupCount === null) throw new Error('老師尚未開放選組');
      if (!activity.isValidGroup(g)) throw new Error('組別無效');
      socket.data.group = g;
      sendStudentState(socket, { force: true });
      return { group: g };
    }));

    socket.on('student:leave', handle(async () => {
      socket.data.group = null;
      sendStudentState(socket, { force: true });
    }));

    socket.on('student:submit', handle(async ({ questionNumber, answer }) => {
      const group = socket.data.group;
      if (!group) throw new Error('請先選擇組別');
      activity.submit(group, Number(questionNumber), answer);
      await broadcast();
    }));
  });

  return { app, server, io, activity };
}

if (require.main === module) {
  const { server } = createApp();
  server.listen(PORT, () => {
    console.log(`Classroom buzzer running at http://localhost:${PORT}`);
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      console.warn('[warn] GOOGLE_APPLICATION_CREDENTIALS is not set; Google Sheets import/export will fail.');
    }
  });
}

module.exports = { createApp };
