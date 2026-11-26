// 判定（judge.js）の試験
//
//   node tools/test-judge.js
//
// 言い方のゆれ・打ち消しの見分けが、思ったとおりに○×になるかを確かめる
'use strict';
global.window = {};
require('../kanji.js');
require('../yomi.js');
const J = require('../judge.js');

const word = (answers, opt = {}) => ({ kind: 'word', answers, dummies: [], goods: opt.goods || [], before: opt.before || '', after: opt.after || '' });
const sent = (model, kw, good = '') => ({
  kind: 'sentence', model,
  groups: kw.split(';').map(g => g.split(',').map(s => s.trim()).filter(Boolean)).filter(g => g.length),
  goods: good.split(',').filter(Boolean),
});

let fail = 0, n = 0;
function expect(label, got, want) {
  n++;
  if (got !== want) { fail++; console.log(`× ${label}: ${got}（期待 ${want}）`); }
}

// ---- 言葉の伏字 ----
const W = [
  // [正解, 前の本文, 後ろの本文, 入力, 期待の点]
  [['干した', 'ほした'], 'シャツを', '。', '干しました', 1],
  [['干した', 'ほした'], 'シャツを', '。', 'ほしました', 1],
  [['光って', 'ひかって'], '青く', 'いた。', '光っていた', 1],
  [['光って', 'ひかって'], '青く', 'いた。', 'ひかりまして', 1],
  [['雨', 'あめ'], 'ように', 'が降っている。', '雨が', 1],
  [['雨', 'あめ'], 'ように', 'が降っている。', '雨が降っている', 1],
  [['雨', 'あめ'], 'ように', 'が降っている。', 'ように雨', 1],
  [['乾か', 'かわか'], 'ちっとも', 'ない。', '乾かない', 1],
  [['乾か', 'かわか'], 'ちっとも', 'ない。', '乾きません', 1],
  [['迷って', 'まよって'], '道に', 'しまった。', '迷っちゃった', 1],
  [['書いている', 'かいている'], '手紙を', '。', '書いてる', 1],
  [['食べた', 'たべた'], 'パンを', '。', '食べました', 1],
  [['静かだった', 'しずかだった'], '', '。', '静かでした', 1],
  [['行った', 'いった'], '駅へ', '。', '行きました', 1],
  [['読んだ', 'よんだ'], '本を', '。', '読みました', 1],
  // まちがいは×のまま
  [['乾か', 'かわか'], 'ちっとも', 'ない。', '乾く', 0],
  [['干した', 'ほした'], 'シャツを', '。', '干さなかった', 0],
  [['雨', 'あめ'], 'ように', 'が降っている。', '雪が', 0],
  [['雨', 'あめ'], 'ように', 'が降っている。', 'が', 0],
  [['光って', 'ひかって'], '青く', 'いた。', '光らなくて', 0],
];
for (const [ans, before, after, v, want] of W) {
  expect(`言葉 [${ans[0]}] ← ${v}`, J.judgeWord(word(ans, { before, after }), v).score, want);
}

// ---- 句・文の伏字（打ち消し） ----
const S = [
  // [見本, 鍵語, 良い表現, 入力, 期待の点]
  ['いつもよりおいしかった', 'おいし,美味,うま,格別,最高', '格別', 'とてもおいしかった', 1],
  ['いつもよりおいしかった', 'おいし,美味,うま,格別,最高', '格別', 'おいしくなかった', 0],
  ['いつもよりおいしかった', 'おいし,美味,うま,格別,最高', '格別', 'あまりうまくない', 0],
  ['いつもよりおいしかった', 'おいし,美味,うま,格別,最高', '格別', 'おいしいです', 1],
  ['傘を持ってくるのを忘れた', '傘,かさ,雨具;忘,わす,ない,なかっ,置いて,おいて', '', '傘を忘れてしまった', 1],
  ['傘を持ってくるのを忘れた', '傘,かさ,雨具;忘,わす,ない,なかっ,置いて,おいて', '', '傘がなかった', 1],
  ['傘を持ってくるのを忘れた', '傘,かさ,雨具;忘,わす,ない,なかっ,置いて,おいて', '', '傘を持っていませんでした', 1],
  ['傘を持ってくるのを忘れた', '傘,かさ,雨具;忘,わす,ない,なかっ,置いて,おいて', '', '傘を忘れなかった', 0.5],
  ['二人とも、しばらく何も言わなかった。', '何も,なにも,黙,だま,無言,話さ,はなさ', '沈黙', 'ずっと黙っていた', 1],
  ['二人とも、しばらく何も言わなかった。', '何も,なにも,黙,だま,無言,話さ,はなさ', '沈黙', 'ずっと話さなかった', 1],
  ['二人とも、しばらく何も言わなかった。', '何も,なにも,黙,だま,無言,話さ,はなさ', '沈黙', 'たくさん話した', 0],
  ['二人とも、しばらく何も言わなかった。', '何も,なにも,黙,だま,無言,話さ,はなさ', '沈黙', '沈黙が続いた', 1],
  ['にやりと笑って', '笑,わら,にや,にこ,ほほえ', '不敵', 'にっこり笑って', 1],
  ['にやりと笑って', '笑,わら,にや,にこ,ほほえ', '不敵', '笑わずに', 0],
  ['雨がやまなければいい', 'やま,止ま,降り続,ふりつづ,このまま,ずっと', 'いつまでも', '雨がやまないでほしい', 1],
  ['自分の傘を広げて', '傘,かさ;広げ,ひろげ,開,さし,差し', '', '傘を差して', 1],
  ['自分の傘を広げて', '傘,かさ;広げ,ひろげ,開,さし,差し', '', '傘を広げずに', 0.5],
];
for (const [model, kw, good, v, want] of S) {
  expect(`文「${model}」← ${v}`, J.judgeSentence(sent(model, kw, good), v).score, want);
}

// ---- 物語の全部の伏字 ----
// 書いてある正解・良い表現・見本はかならず○、選択肢のダミーは×のまま
require('../stories.js');
const fs = require('fs');
const path = require('path');
for (const dir of ['shorts', 'shorts2']) {
  const d = path.join(__dirname, '..', dir);
  for (const f of fs.readdirSync(d).filter(f => f.endsWith('.js')).sort()) require(path.join(d, f));
}
require('../meisaku/data.js');
const pages = [...window.STORIES.flatMap(s => s.pages), ...window.SHORTS, ...window.SHORTS2, ...((window.MEISAKU && window.MEISAKU.pages) || [])];
const re = /\[\[([\s\S]+?)\]\]|\[([^\[\]]+?)\]/g;
let blanks = 0;
for (const pg of pages) {
  for (const line of pg.text.split('\n')) {
    const found = [];
    let m, last = 0;
    while ((m = re.exec(line))) {
      found.push({ m, before: line.slice(last, m.index).slice(-8), at: re.lastIndex });
      last = re.lastIndex;
    }
    found.forEach((x, k) => {
      const end = k + 1 < found.length ? found[k + 1].m.index : line.length;
      const after = line.slice(x.at, end).slice(0, 8);
      const where = `「${pg.title}」`;
      blanks++;
      if (x.m[1] !== undefined) {
        const [body, good = ''] = x.m[1].split('^');
        const [model, kw = ''] = body.split('|');
        const b = sent(model.trim(), kw, good);
        expect(`${where} 見本「${model}」`, J.judgeSentence(b, model).score, 1);
        return;
      }
      const [body, good = ''] = x.m[2].split('^');
      const [ans, dum = ''] = body.split('|');
      const b = word(ans.split('/').map(s => s.trim()).filter(Boolean), { before: x.before, after, goods: good.split('/').filter(Boolean) });
      b.answers.forEach(a => expect(`${where} 正解「${a}」`, J.judgeWord(b, a).score, 1));
      b.goods.forEach(g => expect(`${where} 良い表現「${g}」`, !!J.judgeWord(b, g).great, true));
      dum.split('/').filter(Boolean).forEach(d => expect(`${where} ダミー「${d}」`, J.judgeWord(b, d).score, 0));
    });
  }
}
console.log(`物語の伏字 ${blanks} 個を見ました`);

console.log(fail ? `\n${fail} / ${n} 件がちがいます` : `\n${n} 件すべて思ったとおりです`);
process.exitCode = fail ? 1 : 0;
