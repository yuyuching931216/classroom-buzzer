'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { importGuidedNotes, exportAnswers, SheetsError } = require('../src/sheets/client');

// Fake Sheets API mirroring the single-question template (header on row 4, numbers in B, answers in G:H merged).
function fakeApi({ getError } = {}) {
  const calls = { batchUpdate: [] };
  const values = [
    ['計算機概論基礎 學習單'],
    [],
    ['題號', '題目', '', '', '', '作答'],
    ['1', 'Q1'],
    [],
    ['2', 'Q2'],
  ];
  const api = {
    spreadsheets: {
      get: async () => {
        if (getError) throw getError;
        return {
          data: {
            properties: { title: 'Notes' },
            sheets: [
              { properties: { sheetId: 0, title: '其他' }, merges: [] },
              {
                properties: { sheetId: 42, title: '學習單' },
                merges: [
                  { startRowIndex: 4, endRowIndex: 5, startColumnIndex: 6, endColumnIndex: 8 },
                  { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 6, endColumnIndex: 8 },
                ],
              },
            ],
          },
        };
      },
      values: {
        // Values API trims leading empty rows/columns; range tells where data starts.
        get: async () => ({ data: { range: "'學習單'!B2:G7", values } }),
        batchUpdate: async (req) => {
          calls.batchUpdate.push(req);
          return { data: { totalUpdatedCells: req.requestBody.data.length } };
        },
      },
    },
  };
  return { api, calls };
}

const URL = 'https://docs.google.com/spreadsheets/d/abc123/edit#gid=42';

test('import uses gid sheet and locates questions relative to A1', async () => {
  const { api } = fakeApi();
  const { sheet, questions } = await importGuidedNotes(URL, api);
  assert.deepEqual(sheet, { spreadsheetId: 'abc123', sheetId: 42, sheetTitle: '學習單', title: 'Notes' });
  assert.deepEqual(questions, [
    { number: 1, answerCell: { row: 4, col: 6 } },
    { number: 2, answerCell: { row: 6, col: 6 } },
  ]);
});

test('export writes winners into merged blank cells', async () => {
  const { api, calls } = fakeApi();
  const sheet = { spreadsheetId: 'abc123', sheetId: 42, sheetTitle: '學習單' };
  const res = await exportAnswers(sheet, [{ number: 1, answerCell: { row: 4, col: 7 }, answer: '第 3 組：CPU' }], api);
  assert.equal(res.updatedCells, 1);
  assert.deepEqual(calls.batchUpdate[0].requestBody, {
    valueInputOption: 'RAW',
    data: [{ range: "'學習單'!G5", values: [['第 3 組：CPU']] }],
  });
});

test('export with no winners makes no API call', async () => {
  const { api, calls } = fakeApi();
  assert.deepEqual(await exportAnswers({ spreadsheetId: 'x', sheetId: 0 }, [], api), { updatedCells: 0 });
  assert.equal(calls.batchUpdate.length, 0);
});

test('invalid URL rejected before any API call', async () => {
  const { api } = fakeApi();
  await assert.rejects(importGuidedNotes('not a url', api), { code: 'INVALID_URL' });
});

test('API errors become readable messages', async () => {
  const cases = [
    [{ code: 404 }, /找不到這份 Google Sheet/],
    [{ code: 403 }, /沒有存取權限/],
    [{ code: 'ENOENT' }, /找不到 Service Account 金鑰檔/],
  ];
  for (const [e, pattern] of cases) {
    const err = Object.assign(new Error('boom'), e);
    const { api } = fakeApi({ getError: err });
    await assert.rejects(importGuidedNotes(URL, api), (got) => got instanceof SheetsError && pattern.test(got.message));
  }
});

test('missing gid sheet reported', async () => {
  const { api } = fakeApi();
  await assert.rejects(
    importGuidedNotes('https://docs.google.com/spreadsheets/d/abc123/edit#gid=999', api),
    /找不到指定的工作表/
  );
});
