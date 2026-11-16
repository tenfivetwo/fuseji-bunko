// 文章から伏字にする言葉を自動で選ぶ
// 先生用の問題づくり（game.js）と、名作の一節づくり（tools/build-meisaku.js）の両方で使う
//
// 選び方
// - 漢字2〜4字のつながり、またはカタカナ3〜8字の言葉
// - 数だけの言葉（三十・何百など）や、どこにでも出る言葉は選ばない
// - 前に同じ言葉が出ている2回目以降を選ぶ（前の文が手がかりになる）
// - 前が句読点や「の・が・を」など、後ろが「が・を・に・は」などで区切れている言葉（名詞らしいもの）だけを選ぶ
// - 伏字どうしは、間を空ける
(function (root) {
  'use strict';
  const STOP = new Set(['自分', '一人', '二人', '一緒', '一度', '時間', '今度', '何度', '場合', '様子', '今日', '毎日', '最初', '最後', '全部', '本当', '大分', '大抵', '一体', '一番', '只今', '御座', '仕舞']);
  const NUMERIC = /^[一二三四五六七八九十百千万億〇零半何幾数]+$/;
  // 言葉の前後の区切り。漢字のつながりが2つの言葉にまたがる（「その時母さん」の「時母」など）のを避ける
  const AFTER = /^[がをにはへとでのもやかよね、。，．」』）！？\s]/;
  const BEFORE = /[がをにはへとでのもやかなね、。，．「『（！？\s　]$/;
  const bounded = (text, at, w) => {
    const before = text.slice(Math.max(0, at - 1), at);
    const after = text.slice(at + w.length, at + w.length + 1);
    return (!before || BEFORE.test(before)) && (!after || AFTER.test(after));
  };

  // 返すのは [{ w: 言葉, at: 位置 }]（位置の順）
  function pick(text, opt = {}) {
    const max = opt.max || 5;
    const gap = opt.gap || 25;
    const rand = opt.rand || Math.random;
    const all = [...text.matchAll(/[㐀-鿿々〆ヶ]+|[ァ-ヶー]+/g)].filter(x => {
      const n = [...x[0]].length;
      return /^[ァ-ヶー]+$/.test(x[0]) ? n >= 3 && n <= 8 : n >= 2 && n <= 4;
    });
    const count = {};
    all.forEach(x => { count[x[0]] = (count[x[0]] || 0) + 1; });
    const seen = {};
    const cands = [];
    for (const x of all) {
      const w = x[0];
      seen[w] = (seen[w] || 0) + 1;
      if (NUMERIC.test(w) || STOP.has(w) || w.startsWith('ー')) continue;
      if (x.index < 8) continue; // 書き出しのすぐ後ろは手がかりが少ない
      if (!bounded(text, x.index, w)) continue;
      const score = (seen[w] > 1 ? 3 : 0) + ([...w].length <= 3 ? 1 : 0);
      cands.push({ w, at: x.index, score, r: rand() });
    }
    cands.sort((a, b) => b.score - a.score || a.r - b.r);
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= max) break;
      if (chosen.some(o => o.w === c.w || Math.abs(o.at - c.at) < gap)) continue;
      chosen.push(c);
    }
    return chosen.sort((a, b) => a.at - b.at).map(c => ({ w: c.w, at: c.at }));
  }

  // 選んだ言葉を [言葉] で囲んだ文章を返す。opt.reading(言葉, 位置) が読みを返せば [言葉/よみ] にする
  function apply(text, opt = {}) {
    let out = '';
    let last = 0;
    for (const c of pick(text, opt)) {
      const r = opt.reading ? opt.reading(c.w, c.at) : '';
      out += text.slice(last, c.at) + '[' + c.w + (r ? '/' + r : '') + ']';
      last = c.at + c.w.length;
    }
    return out + text.slice(last);
  }

  // 文章の中の、前後がきちんと区切れている言葉（まちがいの候補を集めるのに使う）
  function words(text) {
    const out = {};
    for (const x of text.matchAll(/[㐀-鿿々〆ヶ]+|[ァ-ヶー]+/g)) {
      const w = x[0];
      const n = [...w].length;
      const ok = /^[ァ-ヶー]+$/.test(w) ? n >= 3 && n <= 8 : n >= 2 && n <= 4;
      if (ok && !NUMERIC.test(w) && !STOP.has(w) && bounded(text, x.index, w)) out[w] = (out[w] || 0) + 1;
    }
    return out;
  }

  root.AutoBlank = { pick, apply, words };
  if (typeof module === 'object' && module.exports) module.exports = root.AutoBlank;
})(typeof window !== 'undefined' ? window : globalThis);
