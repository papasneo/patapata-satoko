// ぱたぱたさとこ ランキング（Google Apps Script）
// 使い方：script.google.com で「新しいプロジェクト」→ このコードを全部貼り付け →
//         デプロイ →「新しいデプロイ」→ 種類「ウェブアプリ」→ 実行ユーザー「自分」、アクセス「全員」→ デプロイ
//         表示された「ウェブアプリのURL」をゲームに入れる。
// 記録は「さとこ推しゲーランキング」の「ぱたぱた」シートにたまる。

const SHEET_ID = '1G1jP7-2IkyxSKzTnSIIf-uemjl9Hl_Itzr4ITtbFP4Y';
const SHEET_NAME = 'ぱたぱた';
const MAX_KM = 500000;   // これより大きい記録は受け付けない（ズル対策）
const TOP_N = 50;

function sheet_() {
  return SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function validBoard_(b) {
  return b === 'all' || b === 'free' || b === 'hell' || b === 'return' || /^week-\d{1,6}$/.test(b);
}

// board: 'all'（総合：地獄・帰り道以外の全部の記録）, 'week-番号'（今週）, 'hell'（地獄専用）, 'return'（帰り道「おかえり、梅田」専用）
// until（ミリ秒）を渡すと、その時刻までの記録だけで順位を出す（賞レースの締切時点の結果）
function ranking_(board, pid, until) {
  const rows = sheet_().getDataRange().getValues().slice(1);
  const best = {}, names = {};
  rows.forEach(function (r) {
    const id = String(r[1]); if (!id) return;
    if (until) { const t = r[0] instanceof Date ? r[0].getTime() : new Date(String(r[0])).getTime(); if (t > until) return; }
    names[id] = String(r[2]);                      // 名前は最新のものを使う
    const bd = String(r[3]);
    if (board === 'all' ? (bd === 'hell' || bd === 'return') : bd !== board) return;   // 総合には地獄・帰り道ランキングを入れない
    const km = Number(r[4]) || 0;
    if (!best[id] || km > best[id].km) {
      best[id] = { km: km, goal: r[5] === true || String(r[5]).toUpperCase() === 'TRUE', outfit: String(r[7] || '') };
    }
  });
  const list = Object.keys(best).map(function (id) {
    return { id: id, name: names[id], km: best[id].km, goal: best[id].goal, outfit: best[id].outfit };
  }).sort(function (a, b) { return b.km - a.km; });
  let me = null;
  list.forEach(function (x, i) {
    x.pos = (i > 0 && list[i - 1].km === x.km) ? list[i - 1].pos : i + 1;
    if (x.id === pid) me = { pos: x.pos, km: x.km };
  });
  const top = list.slice(0, TOP_N).map(function (x) {
    return { pos: x.pos, name: x.name, km: x.km, goal: x.goal, outfit: x.outfit, me: x.id === pid };
  });
  return { ok: true, board: board, total: list.length, top: top, me: me };
}

function doGet(e) {
  try {
    const p = e.parameter || {};
    const board = String(p.board || 'all');
    if (!validBoard_(board)) return json_({ ok: false, err: 'board' });
    return json_(ranking_(board, String(p.pid || ''), Number(p.until) || 0));
  } catch (err) {
    return json_({ ok: false, err: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const d = JSON.parse(e.postData.contents);
    const pid = String(d.pid || '').slice(0, 32);
    const name = String(d.name || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 12);
    const board = String(d.board || '');
    const km = Math.floor(Number(d.km));
    if (!pid || !name || !validBoard_(board) || board === 'all') return json_({ ok: false, err: 'bad' });
    if (!(km >= 0 && km <= MAX_KM)) return json_({ ok: false, err: 'km' });
    const rid = String(d.rid || '').slice(0, 32);
    const sh = sheet_();
    if (rid) {
      const last = sh.getLastRow();
      if (last > 1) {
        const start = Math.max(2, last - 300);
        const ids = sh.getRange(start, 9, last - start + 1, 1).getValues();
        if (ids.some(function (r) { return String(r[0]) === rid; })) return json_(ranking_(board, pid)); // 二重登録しない
      }
    }
    sh.appendRow([new Date(), pid, name, board, km, !!d.goal, Math.floor(Number(d.coins) || 0), String(d.outfit || '').slice(0, 20), rid]);
    return json_(ranking_(board, pid));
  } catch (err) {
    return json_({ ok: false, err: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}
