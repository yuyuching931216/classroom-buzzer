'use strict';

// Header keywords used to locate the question table dynamically (no hard-coded cells).
const NUMBER_HEADER = '題號';
const ANSWER_HEADER = '作答';
const QUESTION_NUMBER_PATTERN = /^\d+(\.0+)?$/;

class LocateError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LocateError';
    this.code = code;
  }
}

function normalize(value) {
  return String(value ?? '').replace(/\s+/g, '');
}

/**
 * Find questions in a 2-D grid of formatted cell values (0-based, anchored at A1).
 * Returns [{ number, answerCell: { row, col } }].
 */
function locateQuestions(grid, { numberHeader = NUMBER_HEADER, answerHeader = ANSWER_HEADER } = {}) {
  const rows = Array.isArray(grid) ? grid : [];
  let headerRow = -1;
  let numberCol = -1;
  let answerCol = -1;

  for (let r = 0; r < rows.length && headerRow < 0; r++) {
    const cells = (rows[r] || []).map(normalize);
    const n = cells.indexOf(numberHeader);
    const a = cells.indexOf(answerHeader);
    if (n >= 0 && a >= 0) {
      headerRow = r;
      numberCol = n;
      answerCol = a;
    }
  }
  if (headerRow < 0) {
    throw new LocateError(
      'HEADER_NOT_FOUND',
      `找不到同時包含「${numberHeader}」與「${answerHeader}」的標題列，Guided Notes 格式不符`
    );
  }

  const questions = [];
  const seen = new Set();
  for (let r = headerRow + 1; r < rows.length; r++) {
    const raw = normalize((rows[r] || [])[numberCol]);
    if (!QUESTION_NUMBER_PATTERN.test(raw)) continue;
    const number = Math.trunc(Number(raw));
    if (seen.has(number)) {
      throw new LocateError('DUPLICATE_NUMBER', `題號 ${number} 重複出現`);
    }
    seen.add(number);
    questions.push({ number, answerCell: { row: r, col: answerCol } });
  }
  if (questions.length === 0) {
    throw new LocateError('NO_QUESTIONS', `「${numberHeader}」欄下方沒有任何題號`);
  }
  return questions;
}

/** Extract spreadsheetId and optional gid from a Google Sheets URL. */
function parseSheetUrl(url) {
  const text = String(url ?? '').trim();
  const idMatch = text.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!idMatch) {
    throw new LocateError('INVALID_URL', 'Google Sheets 網址格式錯誤');
  }
  const gidMatch = text.match(/[#?&]gid=(\d+)/);
  return { spreadsheetId: idMatch[1], sheetId: gidMatch ? Number(gidMatch[1]) : null };
}

/** 0-based column index -> letters (0 -> A, 25 -> Z, 26 -> AA). */
function columnToLetters(col) {
  let n = col + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Letters -> 0-based column index. */
function lettersToColumn(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function quoteSheetTitle(title) {
  return `'${String(title).replace(/'/g, "''")}'`;
}

/** 0-based (row, col) -> A1 notation with quoted sheet title. */
function toA1(sheetTitle, row, col) {
  return `${quoteSheetTitle(sheetTitle)}!${columnToLetters(col)}${row + 1}`;
}

/** Parse the start cell of an A1 range like "'Sheet 1'!B3:H20" -> { row, col } (0-based). */
function rangeStart(a1Range) {
  const ref = String(a1Range ?? '').split('!').pop();
  const m = ref.match(/^\$?([A-Za-z]+)\$?(\d+)/);
  if (!m) return { row: 0, col: 0 };
  return { row: Number(m[2]) - 1, col: lettersToColumn(m[1]) };
}

/**
 * Shift a values grid that starts at `start` so that grid[0][0] is A1.
 */
function anchorGrid(values, start) {
  const pad = (arr, n) => Array.from({ length: n }, () => '').concat(arr);
  const rows = (values || []).map((row) => pad(row || [], start.col));
  return pad(rows, start.row).map((r) => (Array.isArray(r) ? r : []));
}

/**
 * If cell lies inside a merged range, return the merge's top-left cell; otherwise the cell itself.
 * merges use Sheets API GridRange: start inclusive, end exclusive, 0-based.
 */
function resolveMergedCell(cell, merges = []) {
  for (const m of merges) {
    const r0 = m.startRowIndex ?? 0;
    const c0 = m.startColumnIndex ?? 0;
    if (cell.row >= r0 && cell.row < m.endRowIndex && cell.col >= c0 && cell.col < m.endColumnIndex) {
      return { row: r0, col: c0 };
    }
  }
  return cell;
}

module.exports = {
  NUMBER_HEADER,
  ANSWER_HEADER,
  LocateError,
  locateQuestions,
  parseSheetUrl,
  columnToLetters,
  lettersToColumn,
  toA1,
  rangeStart,
  anchorGrid,
  resolveMergedCell,
};
