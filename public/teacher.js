const socket = io({ auth: { role: 'teacher' } });
let state = null;

socket.on('teacher:state', (s) => {
  state = s;
  render();
});

socket.on('disconnect', () => {
  $('phase').textContent = '連線中斷，重新連線中…';
  $('phase').className = 'badge';
});

function render() {
  const { phase, groupCount, questions, sheet } = state;
  setPhaseBadge($('phase'), phase);

  const setup = phase === 'NOT_IMPORTED' || phase === 'READY';
  $('groupCountInfo').textContent = groupCount ? `目前：${groupCount} 組` : '尚未設定';
  $('btnGroupCount').disabled = !setup;
  $('groupCount').disabled = !setup;
  $('btnImport').disabled = !setup;
  $('sheetUrl').disabled = !setup;
  $('btnStart').disabled = phase !== 'READY' || !groupCount;
  $('btnEnd').disabled = phase !== 'ANSWERING';
  $('btnExport').disabled = phase !== 'ENDED';

  $('importInfo').textContent = sheet
    ? `已匯入：${sheet.title}／${sheet.sheetTitle}，共 ${questions.length} 題（題號 ${questions.map((q) => q.number).join('、')}）`
    : '';

  $('tableTitle').textContent = phase === 'ENDED' ? '搶答結果' : '作答狀況';
  $('emptyHint').classList.toggle('hidden', questions.length > 0);
  $('statusTable').classList.toggle('hidden', questions.length === 0);

  const body = $('statusBody');
  body.replaceChildren();
  for (const q of questions) {
    const [winner, ...late] = q.submissions;
    const lateCell = el('td', { cls: 'late' });
    if (late.length) {
      lateCell.appendChild(
        el('ul', { cls: 'plain' }, late.map((s) => el('li', { text: `#${s.order} 第 ${s.group} 組：${s.answer}` })))
      );
    } else {
      lateCell.textContent = '—';
    }
    body.appendChild(
      el('tr', { cls: winner ? 'win' : '' }, [
        el('td', { text: `第 ${q.number} 題` }),
        el('td', { text: winner ? `第 ${winner.group} 組` : (phase === 'ENDED' ? '無人作答' : '尚未作答'), cls: winner ? 'winner' : 'muted' }),
        el('td', { text: winner ? winner.answer : '—' }),
        lateCell,
      ])
    );
  }
}

async function run(button, msgNode, event, payload, okText) {
  button.disabled = true;
  showMsg(msgNode, '處理中…');
  const res = await request(socket, event, payload);
  if (res.ok) {
    showMsg(msgNode, typeof okText === 'function' ? okText(res) : okText, 'ok');
  } else {
    showMsg(msgNode, res.error, 'error');
  }
  if (state) render();
}

$('btnGroupCount').addEventListener('click', () =>
  run($('btnGroupCount'), $('groupMsg'), 'teacher:setGroupCount', { groupCount: $('groupCount').value }, '組數已設定')
);

$('btnImport').addEventListener('click', () =>
  run($('btnImport'), $('importMsg'), 'teacher:import', { url: $('sheetUrl').value }, (r) => `匯入成功，共 ${r.count} 題`)
);

$('btnStart').addEventListener('click', () =>
  run($('btnStart'), $('controlMsg'), 'teacher:start', {}, '搶答已開始')
);

$('btnEnd').addEventListener('click', () => {
  if (!confirm('確定要結束搶答嗎？結束後學生將無法再送出答案。')) return;
  run($('btnEnd'), $('controlMsg'), 'teacher:end', {}, '搶答已結束');
});

$('btnExport').addEventListener('click', () =>
  run($('btnExport'), $('controlMsg'), 'teacher:export', {}, (r) => `匯出完成，已寫入 ${r.updatedCells} 個填空格`)
);
