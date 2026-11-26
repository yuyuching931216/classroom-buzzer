// Shared helpers for teacher and student pages.
const PHASE_LABEL = {
  NOT_IMPORTED: '尚未匯入題目',
  READY: '準備中',
  ANSWERING: '搶答中',
  ENDED: '搶答已結束',
};

function $(id) {
  return document.getElementById(id);
}

/** Create an element with text content only (no innerHTML, avoids XSS). */
function el(tag, { text, cls, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) node.appendChild(c);
  return node;
}

function setPhaseBadge(node, phase) {
  node.textContent = PHASE_LABEL[phase] || phase;
  node.className = `badge ${phase}`;
}

function showMsg(node, text, kind) {
  node.textContent = text || '';
  node.className = `msg ${kind || ''}`;
}

/** Emit with acknowledgement as a promise resolving to { ok, error, ... }. */
function request(socket, event, payload) {
  return new Promise((resolve) => {
    socket.timeout(30000).emit(event, payload, (err, res) => {
      resolve(err ? { ok: false, error: '伺服器沒有回應' } : res);
    });
  });
}
