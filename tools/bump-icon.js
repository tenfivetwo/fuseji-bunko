// アイコンを変えたら、アイコンのアドレスの ?v= をまとめて上げる道具
//
//   node tools/bump-icon.js            … 今日の日付の番号（例 2026112801）にする。同じ日に2回目なら 02
//   node tools/bump-icon.js 2026112803 … 番号を指定する
//
// なぜ要るか
//   iPhone の Safari やスマホの Chrome は、同じアドレスのアイコンをしまっておくので、
//   絵を差しかえても、ホーム画面に追加し直したアイコンが古いままになることがある。
//   アドレスの後ろの ?v= を変えると、別のものとして取り直してくれる。
//
// 直すファイル：index.html・en.html・teachers.html（apple-touch-icon・favicon・manifest）、manifest.webmanifest（アイコン）
// OGP の画像（icons/og.png）は対象外。
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const FILES = ['index.html', 'en.html', 'teachers.html', 'manifest.webmanifest'];
const RE = /((?:icon\.svg|icons\/(?!og\.png)[\w-]+\.png|manifest\.webmanifest))(?:\?v=(\d+))?/g;

// 今の番号（いちばん大きいもの）
let cur = 0;
for (const f of FILES) {
  for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(RE)) if (m[2]) cur = Math.max(cur, +m[2]);
}
let next = process.argv[2];
if (!next) {
  const d = new Date();
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const n = String(cur).startsWith(day) ? +String(cur).slice(8) + 1 : 1;
  next = day + String(n).padStart(2, '0');
}
if (!/^\d{10}$/.test(next)) { console.log('番号は 10 けた（年月日＋2けた）で指定する'); process.exit(1); }

let count = 0;
for (const f of FILES) {
  const p = path.join(root, f);
  const s = fs.readFileSync(p, 'utf8');
  const t = s.replace(RE, (all, url) => { count++; return `${url}?v=${next}`; });
  if (t !== s) fs.writeFileSync(p, t);
}
console.log(`アイコンの番号: ${cur || 'なし'} → ${next}（${count} か所）`);
console.log('公開したら、スマホではホーム画面のアイコンを消して、追加し直す');
