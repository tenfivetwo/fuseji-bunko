// 伏字に答えを書き足す道具
//
//   node tools/add-answers.js <物語のファイル> <足すものの一覧>
//
// 足すものの一覧の書き方（1行に1つ）
//   @題名                 … この行より下は、その題名のページ
//   2 +答え/よみ/答え     … 2番目（0から数える）の言葉の伏字に、正解を足す
//   2 ^+良い表現/よみ     … 良い表現を足す（言葉の伏字・句や文の伏字のどちらも）
//   1 g0+鍵語,鍵語        … 句・文の伏字の、0番目の鍵語の組に鍵語を足す
//   # から始まる行は覚え書き
// すでにある答え・鍵語は足さない。足したあとは tools/check-stories.js と tools/test-judge.js で確かめる。
'use strict';
const fs = require('fs');
const [file, list] = process.argv.slice(2);
if (!file || !list) { console.log('使い方: node tools/add-answers.js <物語のファイル> <足すものの一覧>'); process.exit(1); }
let src = fs.readFileSync(file, 'utf8');
const re = /\[\[([\s\S]+?)\]\]|\[([^\[\]]+?)\]/g;

// 題名からページの本文の範囲を探す
function pageRange(title) {
  const key = `title: '${title}'`;
  const at = src.indexOf(key);
  if (at < 0 || src.indexOf(key, at + 1) >= 0) throw new Error(`題名「${title}」が見つからないか、2つある`);
  const start = src.indexOf('text: `', at) + 7;
  const end = src.indexOf('`', start);
  return [start, end];
}
const uniq = (a, b) => [...a, ...b.filter(x => !a.includes(x))];

function editWord(raw, op, items) {
  const [body, good = ''] = raw.split('^');
  const [ans, dum] = body.split('|');
  const cur = ans.split('/'), goods = good ? good.split('/') : [];
  const nAns = op === '+' ? uniq(cur, items.filter(x => !goods.includes(x))) : cur; // 良い表現にあるものは正解に足さない
  const nGood = op === '^+' ? uniq(goods, items) : goods;
  return nAns.join('/') + (dum !== undefined ? '|' + dum : '') + (nGood.length ? '^' + nGood.join('/') : '');
}
function editSentence(raw, op, items, gi) {
  const [body, good = ''] = raw.split('^');
  const [model, kw = ''] = body.split('|');
  const groups = kw.split(';').map(g => g.split(','));
  const goods = good ? good.split(',') : [];
  if (op === 'g') {
    if (!groups[gi]) throw new Error(`鍵語の組 ${gi} がない: ${raw}`);
    groups[gi] = uniq(groups[gi], items);
  }
  const nGood = op === '^+' ? uniq(goods, items) : goods;
  return model + '|' + groups.map(g => g.join(',')).join(';') + (nGood.length ? '^' + nGood.join(',') : '');
}

let title = null, count = 0;
for (const line of fs.readFileSync(list, 'utf8').split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  if (t.startsWith('@')) { title = t.slice(1).trim(); continue; }
  const m = t.match(/^(\d+)\s+(?:(\^\+)|(\+)|g(\d+)\+)(.+)$/);
  if (!m || !title) throw new Error(`読めない行: ${t}`);
  const idx = +m[1];
  const op = m[2] || m[3] || 'g';
  const [start, end] = pageRange(title);
  const text = src.slice(start, end);
  const all = [...text.matchAll(re)];
  const hit = all[idx];
  if (!hit) throw new Error(`「${title}」に ${idx} 番目の伏字がない`);
  const isSentence = hit[1] !== undefined;
  const items = m[5].split(isSentence ? ',' : '/').map(s => s.trim()).filter(Boolean);
  let next;
  if (isSentence) next = '[[' + editSentence(hit[1], op, items, +m[4]) + ']]';
  else {
    if (op === 'g') throw new Error(`「${title}」${idx} は言葉の伏字（g は使えない）`);
    next = '[' + editWord(hit[2], op, items) + ']';
  }
  const pos = start + hit.index;
  src = src.slice(0, pos) + next + src.slice(pos + hit[0].length);
  count++;
}
fs.writeFileSync(file, src);
console.log(`${file}: ${count} か所に書き足しました`);
