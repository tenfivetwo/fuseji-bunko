// KANJIDIC2 から、漢字ごとの「習う学年」と「旧 JLPT の級」だけを取り出して kanji-level.js を作る
//
//   node tools/build-kanji-level.js <kanjidic2.xml.gz のパス>
//
// 元データ: KANJIDIC2（Electronic Dictionary Research and Development Group, CC BY-SA 4.0）
//   https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
// 学年：1〜6 は小学校、8 は中学校までに習う常用漢字、9・10 は人名用漢字
// JLPT：2010年より前の4段階（4 がいちばんやさしい）。いまの N1〜N5 とは同じではない
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const src = process.argv[2];
if (!src) { console.error('使い方: node tools/build-kanji-level.js <kanjidic2.xml.gz>'); process.exit(1); }
const buf = fs.readFileSync(src);
const xml = (src.endsWith('.gz') ? zlib.gunzipSync(buf) : buf).toString('utf8');

const out = {};
for (const m of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
  const block = m[1];
  const literal = (block.match(/<literal>(.+?)<\/literal>/) || [])[1];
  const grade = (block.match(/<grade>(\d+)<\/grade>/) || [])[1] || '';
  const jlpt = (block.match(/<jlpt>(\d)<\/jlpt>/) || [])[1] || '';
  if (literal && (grade || jlpt)) out[literal] = `${grade}:${jlpt}`;
}
const js = `// 漢字の学年と旧 JLPT の級（自動生成。手で直さない。作り直すときは tools/build-kanji-level.js）
// 元データ: KANJIDIC2 — Electronic Dictionary Research and Development Group, CC BY-SA 4.0
//   https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
// 値は「学年:旧JLPT」。学年 1〜6 小学校、8 中学校（常用）、9・10 人名用。旧JLPT 4〜1（4 がやさしい）
window.KANJI_LEVEL = ${JSON.stringify(out)};
`;
fs.writeFileSync(path.join(__dirname, '..', 'kanji-level.js'), js);
console.log(`${Object.keys(out).length} 字を kanji-level.js に書きました（${Math.round(Buffer.byteLength(js) / 1024)}KB）`);
