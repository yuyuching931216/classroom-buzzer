'use strict';

const { google } = require('googleapis');
const L = require('./locator');

const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

class SheetsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SheetsError';
  }
}

let cachedAuth = null;

function getAuth() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new SheetsError('尚未設定 GOOGLE_APPLICATION_CREDENTIALS（Service Account 金鑰路徑），請參考 README');
  }
  if (!cachedAuth) cachedAuth = new google.auth.GoogleAuth({ scopes: SCOPES });
  return cachedAuth;
}

function createSheetsApi() {
  return google.sheets({ version: 'v4', auth: getAuth() });
}

/** Service account email, used in permission error messages. */
async function serviceAccountEmail() {
  try {
    const creds = await getAuth().getCredentials();
    return creds.client_email || null;
  } catch {
    return null;
  }
}

/** Convert googleapis / filesystem errors into a user-facing zh-TW message. */
async function toSheetsError(err) {
  if (err instanceof SheetsError || err instanceof L.LocateError) return err;
  const status = err?.code ?? err?.response?.status;
  if (status === 'ENOENT') {
    return new SheetsError('找不到 Service Account 金鑰檔，請確認 GOOGLE_APPLICATION_CREDENTIALS 路徑');
  }
  if (status === 404) {
    return new SheetsError('找不到這份 Google Sheet，請確認網址是否正確');
  }
  if (status === 403) {
    const email = await serviceAccountEmail();
    const who = email ? `服務帳號 ${email}` : '服務帳號';
    return new SheetsError(`沒有存取權限，請將 Google Sheet 以「編輯者」權限共用給${who}`);
  }
  if (status === 400) {
    return new SheetsError(`Google Sheets 拒絕了這個請求：${err?.message ?? '格式錯誤'}`);
  }
  return new SheetsError(`存取 Google Sheets 失敗：${err?.message ?? '未知錯誤'}`);
}

/** Pick the sheet by gid, or the first sheet when gid is absent. */
function pickSheet(spreadsheet, sheetId) {
  const sheets = spreadsheet.sheets || [];
  const found = sheetId === null ? sheets[0] : sheets.find((s) => s.properties.sheetId === sheetId);
  if (!found) throw new SheetsError('在這份試算表中找不到指定的工作表');
  return found;
}

async function fetchSheetMeta(api, spreadsheetId, sheetId) {
  const { data } = await api.spreadsheets.get({
    spreadsheetId,
    fields: 'properties(title),sheets(properties(sheetId,title),merges)',
  });
  const sheet = pickSheet(data, sheetId);
  return {
    title: data.properties?.title ?? '',
    sheetId: sheet.properties.sheetId,
    sheetTitle: sheet.properties.title,
    merges: sheet.merges || [],
  };
}

/**
 * Read Guided Notes from a Google Sheets URL.
 * Returns { sheet: { spreadsheetId, sheetId, sheetTitle, title }, questions }.
 */
async function importGuidedNotes(url, api = createSheetsApi()) {
  try {
    const { spreadsheetId, sheetId } = L.parseSheetUrl(url);
    const meta = await fetchSheetMeta(api, spreadsheetId, sheetId);
    const { data } = await api.spreadsheets.values.get({
      spreadsheetId,
      range: L.toA1(meta.sheetTitle, 0, 0).split('!')[0],
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const grid = L.anchorGrid(data.values || [], L.rangeStart(data.range));
    const questions = L.locateQuestions(grid);
    return {
      sheet: { spreadsheetId, sheetId: meta.sheetId, sheetTitle: meta.sheetTitle, title: meta.title },
      questions,
    };
  } catch (err) {
    throw await toSheetsError(err);
  }
}

/**
 * Write winning answers into each question's blank cell of the original sheet.
 * entries: [{ number, answerCell: { row, col }, answer }]
 */
async function exportAnswers(sheet, entries, api = createSheetsApi()) {
  if (entries.length === 0) return { updatedCells: 0 };
  try {
    // Re-read metadata so merges and sheet title reflect the sheet's current state.
    const meta = await fetchSheetMeta(api, sheet.spreadsheetId, sheet.sheetId);
    const data = entries.map(({ answerCell, answer }) => {
      const cell = L.resolveMergedCell(answerCell, meta.merges);
      return { range: L.toA1(meta.sheetTitle, cell.row, cell.col), values: [[answer]] };
    });
    const res = await api.spreadsheets.values.batchUpdate({
      spreadsheetId: sheet.spreadsheetId,
      requestBody: { valueInputOption: 'RAW', data },
    });
    return { updatedCells: res.data.totalUpdatedCells ?? data.length };
  } catch (err) {
    throw await toSheetsError(err);
  }
}

module.exports = { SheetsError, importGuidedNotes, exportAnswers, toSheetsError };
