const socket = io({ auth: { role: 'student' } });
const GROUP_KEY = 'buzzer.group';
const VIEWS = ['viewJoin', 'viewWaiting', 'viewAnswering', 'viewResults'];
const drafts = {}; // unsent input text per question, kept across re-renders

let publicState = null;
let groupState = null;

function savedGroup() {
  try {
    return Number(sessionStorage.getItem(GROUP_KEY)) || null;
  } catch {
    return null;
  }
}

function saveGroup(group) {
  try {
    if (group) sessionStorage.setItem(GROUP_KEY, String(group));
    else sessionStorage.removeItem(GROUP_KEY);
  } catch {
    // storage unavailable; group selection just won't survive a refresh
  }
}

function show(view) {
  for (const v of VIEWS) $(v).classList.toggle('hidden', v !== view);
}

// Not in a group (yet): server only sends public state.
socket.on('public:state', async (s) => {
  publicState = s;
  groupState = null;
  const g = savedGroup();
  if (g && s.groupCount && g <= s.groupCount) {
    const res = await request(socket, 'student:join', { group: g });
    if (res.ok) return;
  }
  if (g && (!s.groupCount || g > s.groupCount)) saveGroup(null);
  renderJoin();
});

socket.on('group:state', (s) => {
  groupState = s;
  publicState = s;
  renderGroup();
});

socket.on('disconnect', () => {
  $('phase').textContent = '連線中斷，重新連線中…';
  $('phase').className = 'badge';
});

function renderJoin() {
  setPhaseBadge($('phase'), publicState.phase);
  $('title').textContent = '學生端';
  $('btnLeave').classList.add('hidden');
  show('viewJoin');
  const n = publicState.groupCount;
  $('joinClosed').classList.toggle('hidden', !!n);
  $('joinForm').classList.toggle('hidden', !n);
  if (n) {
    const select = $('groupSelect');
    const current = select.value;
    select.replaceChildren(
      ...Array.from({ length: n }, (_, i) => el('option', { text: `第 ${i + 1} 組`, attrs: { value: String(i + 1) } }))
    );
    if (current && Number(current) <= n) select.value = current;
  }
}

function renderGroup() {
  const { phase, group } = groupState;
  setPhaseBadge($('phase'), phase);
  $('title').textContent = `學生端｜第 ${group} 組`;
  $('btnLeave').classList.remove('hidden');

  if (phase === 'ANSWERING') {
    show('viewAnswering');
    renderQuestions();
  } else if (phase === 'ENDED') {
    show('viewResults');
    renderResults();
  } else {
    show('viewWaiting');
  }
}

function renderQuestions() {
  const { questionNumbers, answers } = groupState;
  const list = $('questionList');
  const focused = document.activeElement?.dataset?.question;
  list.replaceChildren();
  for (const n of questionNumbers) {
    const label = el('span', { cls: 'label', text: `第 ${n} 題` });
    if (answers[n] !== undefined) {
      list.appendChild(el('div', { cls: 'question' }, [label, el('span', { cls: 'submitted', text: `已送出：${answers[n]}` })]));
      continue;
    }
    const input = el('input', { attrs: { type: 'text', placeholder: '輸入答案', 'data-question': String(n) } });
    input.value = drafts[n] || '';
    input.addEventListener('input', () => { drafts[n] = input.value; });
    const button = el('button', { cls: 'btn primary', text: '送出' });
    const submit = async () => {
      button.disabled = true;
      const res = await request(socket, 'student:submit', { questionNumber: n, answer: input.value });
      if (res.ok) {
        delete drafts[n];
        showMsg($('answerMsg'), `第 ${n} 題已送出`, 'ok');
      } else {
        button.disabled = false;
        showMsg($('answerMsg'), `第 ${n} 題：${res.error}`, 'error');
      }
    };
    button.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    list.appendChild(el('div', { cls: 'question' }, [label, input, button]));
    if (focused === String(n)) input.focus();
  }
}

function renderResults() {
  const { results, answers, group } = groupState;
  const body = $('resultBody');
  body.replaceChildren();
  for (const r of results || []) {
    const mine = r.winner && r.winner.group === group;
    body.appendChild(
      el('tr', { cls: mine ? 'win' : '' }, [
        el('td', { text: `第 ${r.number} 題` }),
        el('td', { text: r.winner ? `第 ${r.winner.group} 組` : '無人作答', cls: r.winner ? 'winner' : 'muted' }),
        el('td', { text: r.winner ? r.winner.answer : '—' }),
        el('td', { text: answers[r.number] ?? '—' }),
      ])
    );
  }
}

$('btnJoin').addEventListener('click', async () => {
  const group = Number($('groupSelect').value);
  const res = await request(socket, 'student:join', { group });
  if (res.ok) {
    saveGroup(group);
    showMsg($('joinMsg'), '');
  } else {
    showMsg($('joinMsg'), res.error, 'error');
  }
});

$('btnLeave').addEventListener('click', async () => {
  saveGroup(null);
  await request(socket, 'student:leave', {});
});
