// 青空文庫のファイルを読むための小さな道具（build-meisaku.js で使う）
'use strict';
const fs = require('fs');
const zlib = require('zlib');

// zip の中の最初のファイル（または名前が合うファイル）を取り出す。外部の道具を使わない
function unzipFirst(buf, match = () => true) {
  // 中央ディレクトリの終わりを探す
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('zip が読めない');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString('latin1');
    p += 46 + nameLen + extraLen + commentLen;
    if (!match(name)) continue;
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const data = buf.slice(local + 30 + lNameLen + lExtraLen, local + 30 + lNameLen + lExtraLen + csize);
    return method === 0 ? data : zlib.inflateRawSync(data);
  }
  throw new Error('zip の中に目当てのファイルがない');
}

// CSV（引用符つき）を行の配列に
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// 本文を読む：ルビ《》を取り除いて読みを覚え、注記［＃…］を消し、前書き・後書き（底本の情報）を分ける
function parseText(raw) {
  const lines = raw.replace(/\r/g, '').split('\n');
  // 前書き：「-------」で囲まれた記号の説明を飛ばす
  let start = 0;
  const dash = lines.map((l, i) => /^-{20,}/.test(l) ? i : -1).filter(i => i >= 0);
  if (dash.length >= 2 && dash[1] < 60) start = dash[1] + 1;
  // 後書き：「底本：」から下
  let end = lines.findIndex((l, i) => i > start && /^底本：/.test(l));
  if (end < 0) end = lines.length;
  const footer = lines.slice(end).join('\n');
  const readings = {}; // 漢字のつながり → 読み
  const body = lines.slice(start, end).map(l => {
    let s = l.replace(/［＃[^］]*］/g, '');
    // ｜漢字《よみ》 と 漢字《よみ》
    s = s.replace(/｜([^《]+)《([^》]+)》/g, (_, w, r) => { readings[w] = readings[w] || r; return w; });
    s = s.replace(/([㐀-鿿々〆ヶ]+)《([^》]+)》/g, (_, w, r) => { readings[w] = readings[w] || r; return w; });
    s = s.replace(/《[^》]*》/g, '');
    return s.replace(/^[\s　]+/, '').trimEnd();
  });
  return { paras: body.filter(l => l.trim()), readings, footer };
}

module.exports = { unzipFirst, parseCsv, parseText, readSjis: buf => new TextDecoder('shift_jis').decode(buf) };
if (require.main === module) console.log('aozora-lib: build-meisaku.js から使う');
void fs;
