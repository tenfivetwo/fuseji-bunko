// 青空文庫の名作から「名作の一節」の問題を作る
//
//   node tools/build-meisaku.js
//
// - 使うのは、青空文庫で著作権が切れている（作品・人物とも「著作権なし」）、新字新仮名の作品だけ
// - 本文は原文のまま。伏字の場所は autoblank.js の決まりで選び、まちがいの候補は同じ作品の言葉から選ぶ
// - 同じ作品・同じ設定なら、何度作り直しても同じ問題になる（乱数は作品名から決める）
// - 記録は話の番号で残るので、作品は WORKS の後ろにだけ足す（途中に入れたり順番を変えたりしない）
// - 青空文庫のファイルは tools/data/ にためておく（2回目からは取りに行かない）
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { unzipFirst, parseCsv, parseText, readSjis } = require('./aozora-lib.js');
const AutoBlank = require('../autoblank.js');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(__dirname, 'data');
const PER_WORK = 6; // 1作品から取る一節の数
const MIN_LEN = 200, MAX_LEN = 380; // 一節の長さ（字）

// [作品名, 姓の頭]（並びを変えない。足すときは後ろへ）
const WORKS = [
  ['羅生門', '芥川'], ['蜘蛛の糸', '芥川'], ['杜子春', '芥川'], ['鼻', '芥川'], ['トロッコ', '芥川'],
  ['注文の多い料理店', '宮沢'], ['よだかの星', '宮沢'], ['セロ弾きのゴーシュ', '宮沢'],
  ['ごん狐', '新美'], ['手袋を買いに', '新美'],
  ['走れメロス', '太宰'], ['夢十夜', '夏目'], ['坊っちゃん', '夏目'],
  ['山月記', '中島'], ['檸檬', '梶井'], ['高瀬舟', '森'], ['赤いろうそくと人魚', '小川'],
];

// curl で取る（Node の取り方だと http の別の場所へ回されて、つながらないことがあるため）
async function cached(url) {
  url = url.replace(/^http:\/\/www\.aozora\.gr\.jp/, 'https://www.aozora.gr.jp');
  const file = path.join(DATA, path.basename(url));
  if (!fs.existsSync(file)) {
    fs.mkdirSync(DATA, { recursive: true });
    // 途中で切れたファイルを使い続けないよう、別の名前で受け取り、終わってから名前を変える
    execFileSync('curl', ['-sSfL', '--max-time', '60', '-o', file + '.part', url]);
    fs.renameSync(file + '.part', file);
    await new Promise(r => setTimeout(r, 1000)); // 青空文庫に負担をかけないよう、1秒ずつ空ける
  }
  return fs.readFileSync(file);
}

// 作品名から決まる乱数
function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const isKata = w => /^[ァ-ヶー]+$/.test(w);
const kataToHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 段落をつないで、長さが MIN_LEN〜MAX_LEN の一節を作る。章の見出しのような短い行は区切りとして飛ばす
function passages(paras) {
  const out = [];
  // ※ は外字（パソコンで出ない字）の印なので、その段落は使わない
  const usable = paras.map(p => p.length >= 12 && !/[\[\]|^/※]/.test(p));
  const n = paras.length;
  for (let k = 0; k < PER_WORK; k++) {
    let i = Math.floor((n * k) / PER_WORK);
    for (; i < n; i++) {
      if (!usable[i]) continue;
      let text = '', j = i;
      while (j < n && usable[j] && (text + paras[j]).length <= MAX_LEN) { text += (text ? '\n' : '') + paras[j]; j++; }
      if (!text && usable[i] && paras[i].length > MAX_LEN) {
        // 1段落が長すぎるときは、文の切れ目で切る
        const sents = paras[i].match(/[^。]+。?/g) || [paras[i]];
        for (const s of sents) { if ((text + s).length > MAX_LEN) break; text += s; }
      }
      if (text.length >= MIN_LEN && !out.some(o => o.text === text)) { out.push({ at: i, text }); break; }
    }
  }
  return out;
}

async function main() {
  const csv = parseCsv(unzipFirst(await cached('https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip')).toString('utf8'));
  const head = csv[0].map(h => h.replace(/^﻿/, ''));
  const col = name => head.indexOf(name);
  const works = [];
  const pages = [];
  for (const [title, family] of WORKS) {
    const row = csv.find(r => r[col('作品名')] === title && r[col('姓')].startsWith(family) && r[col('役割フラグ')] === '著者'
      && r[col('文字遣い種別')] === '新字新仮名' && r[col('作品著作権フラグ')] === 'なし' && r[col('人物著作権フラグ')] === 'なし');
    if (!row) throw new Error(`見つからない（または著作権が切れていない）: ${title}`);
    const raw = readSjis(unzipFirst(await cached(row[col('テキストファイルURL')]), n => n.endsWith('.txt')));
    const { paras, readings } = parseText(raw);
    const author = row[col('姓')] + row[col('名')];
    const workIndex = works.length;
    works.push({
      title, author,
      card: row[col('図書カードURL')],
      source: [row[col('底本名1')], row[col('底本出版社名1')], row[col('底本初版発行年1')]].filter(Boolean).join('、'),
      input: row[col('入力者')], proof: row[col('校正者')],
    });
    // まちがいの候補：この作品に出てくる言葉
    const words = AutoBlank.words(paras.join('\n'));
    const rand = seeded(title);
    passages(paras).forEach((ps, k) => {
      const picked = AutoBlank.pick(ps.text, { max: 4, gap: 40, rand });
      if (picked.length < 3) return; // 伏字が少なすぎる一節は使わない
      let text = '', last = 0;
      for (const c of picked) {
        const reading = readings[c.w] ? kataToHira(readings[c.w]) : isKata(c.w) ? kataToHira(c.w) : '';
        // 答えと同じ字を含む言葉（料理店と料理屋など）は、どちらも合いそうになるので候補にしない
        const others = Object.keys(words).filter(w => isKata(w) === isKata(c.w) && [...w].length === [...c.w].length
          && ![...w].some(ch => c.w.includes(ch)) && !picked.some(o => o.w === w));
        const dummies = [];
        while (dummies.length < 3 && others.length) dummies.push(others.splice(Math.floor(rand() * others.length), 1)[0]);
        if (dummies.length < 3) return; // 候補が足りなければこの一節は使わない
        text += ps.text.slice(last, c.at) + `[${c.w}${reading && reading !== c.w ? '/' + reading : ''}|${dummies.join('/')}]`;
        last = c.at + c.w.length;
      }
      text += ps.text.slice(last);
      pages.push({ level: 2, title: `${title}（${author}）その${k + 1}`, work: workIndex, text });
    });
    console.log(`${title}（${author}）: ${pages.filter(p => p.work === workIndex).length} 節`);
  }

  const js = `// 名作の一節（自動生成。手で直さない。作り直すときは tools/build-meisaku.js）
// 本文は青空文庫（https://www.aozora.gr.jp/）の、著作権の切れた作品から。くわしくは licenses/AOZORA.md
window.MEISAKU = ${JSON.stringify({ works, pages }, null, 0).replace(/\},\{/g, '},\n{')};
`;
  fs.mkdirSync(path.join(ROOT, 'meisaku'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'meisaku', 'data.js'), js);

  const md = [
    '# 名作の一節（meisaku/）の出典',
    '',
    '`meisaku/data.js` の本文は、[青空文庫](https://www.aozora.gr.jp/) で公開されている作品から取りました。',
    'どれも作品・作者とも著作権が切れている（青空文庫の「著作権なし」）、新字新仮名の版です。本文は書き換えていません。',
    '伏字の場所と、まちがいの候補（同じ作品に出てくる言葉）は、`tools/build-meisaku.js` が自動で選んでいます。',
    '',
    '青空文庫のファイルを入力・校正してくださった皆さんに感謝します。',
    '',
    '| 作品 | 作者 | 底本 | 入力 | 校正 | 図書カード |',
    '|---|---|---|---|---|---|',
    ...works.map(w => `| ${w.title} | ${w.author} | ${w.source} | ${w.input} | ${w.proof} | ${w.card} |`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(ROOT, 'licenses', 'AOZORA.md'), md);
  console.log(`合計 ${pages.length} 節を meisaku/data.js に書きました`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
