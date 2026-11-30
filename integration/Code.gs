/** Приём анкет AFTER DARK. Таблица остаётся доступной только владельцу. */
const RSVP_SHEET_ID = '1Ik8SLxMCETMdAjsymwoqlMo_POgS9GDT-EeoFqjyVv4';
const RSVP_TAB = 'Ответы';
const RSVP_ATTENDANCE = ['Да, с удовольствием!', 'К сожалению, не смогу'];
const RSVP_DRINKS = ['Игристое', 'Белое вино', 'Красное вино', 'Виски', 'Водка', 'Коньяк', 'Безалкогольные напитки'];
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ok: true, service: 'valentina-rsvp'})).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  const p = e && e.parameter || {};
  const id = String(p.requestId || '').slice(0, 100);
  let ok = false;
  let lock;
  try {
    if (!/^[a-zA-Z0-9-]{16,100}$/.test(id) || p.website) throw new Error('Invalid submission');
    const name = String(p.name || '').trim();
    const attendance = String(p.attendance || '');
    const attending = attendance === RSVP_ATTENDANCE[0];
    // otherDrink and checked drinks preserve compatibility with previously opened invitations.
    const drinkPreference = attending ? String(p.drinkPreference || p.otherDrink || '').trim() : '';
    const hookah = attending ? String(p.hookah || '') : '—';
    const drinks = attending ? [...new Set((e.parameters.drinks || []).map(String))] : [];
    if (!name || name.length > 120 || !RSVP_ATTENDANCE.includes(attendance) || drinkPreference.length > 250 ||
        drinks.length > RSVP_DRINKS.length || drinks.some(drink => !RSVP_DRINKS.includes(drink)) ||
        (attending && !['Да', 'Нет'].includes(hookah))) throw new Error('Invalid fields');
    lock = LockService.getScriptLock();
    lock.waitLock(15000);
    const sheet = SpreadsheetApp.openById(RSVP_SHEET_ID).getSheetByName(RSVP_TAB);
    if (!sheet) throw new Error('Response sheet missing');
    const lastRow = sheet.getLastRow();
    const existing = lastRow > 1 && sheet.getRange(2, 7, lastRow - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (!existing) {
      sheet.appendRow([new Date(), safeCell_(name), attendance,
        attending ? safeCell_([...drinks, drinkPreference].filter(Boolean).join(', ') || 'Без предпочтений') : '—', '—', hookah, id]);
      SpreadsheetApp.flush();
    }
    ok = true;
  } catch (error) {
    // Не записываем персональные ответы гостей в журнал выполнения.
    console.error('RSVP write failed: ' + error.message);
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
  const result = JSON.stringify({type: 'valentina-rsvp-result', requestId: id, ok: ok}).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput('<!doctype html><html><head><meta charset="utf-8"></head><body><script>window.top.postMessage(' + result + ',"*");</script></body></html>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function safeCell_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}
