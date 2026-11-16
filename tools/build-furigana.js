// 物語にふりがなを付けたデータ（furigana.js）を作る
//
//   cd tools && npm install   （はじめの一度だけ。kuromoji という読みの辞書を入れる）
//   node tools/build-furigana.js
//
// - 伏字の外の漢字にだけ読みを付ける（伏字の答えは見せない）
// - 読みは kuromoji（形態素解析）で自動で付けるので、まれにまちがいがある
// - 形：{ 題名: ふりがな入りの本文 }。ふりがなは ｛漢字｜よみ｝ の形で本文に入れる
// - 物語や名作を足したり直したりしたら、作り直す
'use strict';
const fs = require('fs');
const path = require('path');
const kuromoji = require('kuromoji');

const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'stories.js'));
for (const dir of ['shorts', 'shorts2']) {
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).sort()) require(path.join(ROOT, dir, f));
}
require(path.join(ROOT, 'meisaku', 'data.js'));

const KANJI = /[㐀-鿿々〆ヶ]/;
const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 1語ぶん：漢字の部分にだけ読みを当てる（「炊き」タキ → ｛炊｜た｝き）
function rubyToken(surface, reading) {
  if (!KANJI.test(surface) || !reading || reading === '*') return surface;
  const r = toHira(reading);
  const parts = surface.match(/[㐀-鿿々〆ヶ]+|[^㐀-鿿々〆ヶ]+/g);
  const re = new RegExp('^' + parts.map(p => KANJI.test(p) ? '(.+?)' : escRe(toHira(p))).join('') + '$');
  const m = r.match(re);
  if (!m) return surface; // 読みがうまく割り当てられないときは付けない
  let k = 1;
  return parts.map(p => KANJI.test(p) ? `｛${p}｜${m[k++]}｝` : p).join('');
}

kuromoji.builder({ dicPath: path.join(__dirname, 'node_modules', 'kuromoji', 'dict') }).build((err, tokenizer) => {
  if (err) { console.error(err); process.exit(1); }
  const pages = [
    ...window.STORIES.flatMap(st => st.pages),
    ...window.SHORTS, ...window.SHORTS2,
    ...window.MEISAKU.pages,
  ];
  const out = {};
  const blank = /\[\[[\s\S]+?\]\]|\[[^\[\]]+?\]/g;
  for (const pg of pages) {
    if (out[pg.title]) { console.error('題名が重なっている（ふりがなが取り違えられる）:', pg.title); process.exit(1); }
    // 伏字の外だけを読みに直す
    out[pg.title] = pg.text.replace(/[^\[\]]+(?=\[|$)|\][^\[\]]+/g, seg => {
      const head = seg.startsWith(']') ? ']' : '';
      const body = head ? seg.slice(1) : seg;
      return head + body.split('\n').map(line => tokenizer.tokenize(line).map(t => rubyToken(t.surface_form, t.reading)).join('')).join('\n');
    });
    // 伏字が崩れていないかを確かめる
    const a = (pg.text.match(blank) || []).join('');
    const b = (out[pg.title].match(blank) || []).join('');
    if (a !== b) { console.error('伏字が崩れた:', pg.title); process.exit(1); }
  }
  const js = `// ふりがな（自動生成。手で直さない。作り直すときは tools/build-furigana.js）
// 読みは kuromoji（IPA 辞書）で自動で付けたもの。｛漢字｜よみ｝の形
window.FURIGANA = ${JSON.stringify(out).replace(/","/g, '",\n"')};
`;
  fs.writeFileSync(path.join(ROOT, 'furigana.js'), js);
  console.log(`${Object.keys(out).length} ページぶんのふりがなを furigana.js に書きました（${Math.round(Buffer.byteLength(js) / 1024)}KB）`);
});
