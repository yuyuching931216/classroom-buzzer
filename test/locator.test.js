'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/sheets/locator');

// Grid mirroring sample/軟工期末專案_單題_範例.xlsx (0-based; row 3 = sheet row 4, col 1 = B, col 6 = G)
function singleTemplateGrid(numberFormat = (n) => String(n)) {
  const grid = [[], ['', '計算機概論基礎 學習單'], [], ['', '題號', '題目', '', '', '', '作答']];
  for (let n = 1; n <= 6; n++) {
    grid.push(['', numberFormat(n), `題目敘述 ${n}`]);
    if (n < 6) grid.push([]);
  }
  return grid;
}

test('single template: 6 questions with answer cells in column G', () => {
  const qs = L.locateQuestions(singleTemplateGrid());
  assert.deepEqual(qs.map((q) => q.number), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(
    qs.map((q) => L.toA1('Sheet1', q.answerCell.row, q.answerCell.col)),
    ['G5', 'G7', 'G9', 'G11', 'G13', 'G15'].map((c) => `'Sheet1'!${c}`)
  );
});

test('accepts "1.0" style numbers and whitespace in headers', () => {
  const grid = singleTemplateGrid((n) => `${n}.0`);
  grid[3][1] = ' 題 號 ';
  assert.equal(L.locateQuestions(grid).length, 6);
});

test('different layout: header and columns shifted', () => {
  const grid = [
    [],
    [],
    [],
    [],
    [],
    ['', '', '', '作答', '說明', '題號'],
    ['', '', '', '', '', '1'],
    ['', '', '', '', '', '2'],
    ['', '', '', '', '', ''],
    ['', '', '', '', '', '3'],
    ['', '', '', '', '', '備註'],
  ];
  const qs = L.locateQuestions(grid);
  assert.deepEqual(qs, [
    { number: 1, answerCell: { row: 6, col: 3 } },
    { number: 2, answerCell: { row: 7, col: 3 } },
    { number: 3, answerCell: { row: 9, col: 3 } },
  ]);
});

test('header not found', () => {
  assert.throws(() => L.locateQuestions([['題號', '題目', '答案'], ['1']]), { code: 'HEADER_NOT_FOUND' });
});

test('no questions under header', () => {
  assert.throws(() => L.locateQuestions([['題號', '作答'], ['x']]), { code: 'NO_QUESTIONS' });
});

test('duplicate question numbers', () => {
  assert.throws(() => L.locateQuestions([['題號', '作答'], ['1'], ['1']]), { code: 'DUPLICATE_NUMBER' });
});

test('parseSheetUrl extracts id and gid', () => {
  assert.deepEqual(L.parseSheetUrl('https://docs.google.com/spreadsheets/d/abc_DEF-123/edit#gid=456'), {
    spreadsheetId: 'abc_DEF-123',
    sheetId: 456,
  });
  assert.deepEqual(L.parseSheetUrl('https://docs.google.com/spreadsheets/d/xyz/edit?usp=sharing'), {
    spreadsheetId: 'xyz',
    sheetId: null,
  });
  assert.throws(() => L.parseSheetUrl('https://example.com/foo'), { code: 'INVALID_URL' });
});

test('column letters round trip', () => {
  for (const [i, s] of [[0, 'A'], [6, 'G'], [25, 'Z'], [26, 'AA'], [701, 'ZZ'], [702, 'AAA']]) {
    assert.equal(L.columnToLetters(i), s);
    assert.equal(L.lettersToColumn(s), i);
  }
});

test('toA1 quotes sheet titles with spaces and apostrophes', () => {
  assert.equal(L.toA1("Bob's Sheet", 4, 6), "'Bob''s Sheet'!G5");
});

test('rangeStart and anchorGrid', () => {
  assert.deepEqual(L.rangeStart("'工作表1'!B3:H20"), { row: 2, col: 1 });
  assert.deepEqual(L.rangeStart('Sheet1!A1:Z9'), { row: 0, col: 0 });
  const grid = L.anchorGrid([['題號', 'x']], { row: 1, col: 2 });
  assert.deepEqual(grid, [[], ['', '', '題號', 'x']]);
});

test('resolveMergedCell returns top-left of merge', () => {
  const merges = [{ startRowIndex: 4, endRowIndex: 5, startColumnIndex: 6, endColumnIndex: 8 }];
  assert.deepEqual(L.resolveMergedCell({ row: 4, col: 7 }, merges), { row: 4, col: 6 });
  assert.deepEqual(L.resolveMergedCell({ row: 4, col: 6 }, merges), { row: 4, col: 6 });
  assert.deepEqual(L.resolveMergedCell({ row: 6, col: 6 }, merges), { row: 6, col: 6 });
});
