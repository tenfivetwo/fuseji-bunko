// 答えの判定
// 遊ぶ画面（game.js）と、点検の道具（tools/check-stories.js・tools/test-judge.js）の両方で使う。
//
// - 読みで比べる（yomi.js）。漢字の書き方や送りがながちがっても、読みが同じなら○
// - 言い方のゆれをそろえる
//     「干しました」→「干した」、「光ってる」→「光っている」、「食べちゃった」→「食べてしまった」
//     前後の本文まで書いた答え（「雨が」の「が」が本文にあるとき）は、その分を除いて比べる
// - 句・文の伏字では、鍵語のすぐあとが打ち消し（ない・なかった・ず・ません）になっているかを見本と比べる
//     見本が「おいしかった」なのに「おいしくなかった」と書いたら、その鍵語は入っていないとみなす
//     「ずっと」「ずいぶん」「なくなる」など、打ち消しに見えるだけの言葉は数えない
(function (root) {
  'use strict';
  const Y = () => (root.Yomi && root.Yomi.ready ? root.Yomi : null);

  // 全角半角・カタカナひらがな・句読点や空白の違いは気にしない
  const norm = s => String(s).normalize('NFKC')
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s、。，．,.!?！？「」『』（）()…・〜~]/g, '')
    .toLowerCase();
  const isKana = s => /^[ぁ-ゖー]+$/.test(s);

  // ---- 言い方のゆれ ----
  // 五段の動詞：連用形（ます の前）の最後の字 → [た形, 終わる形, ない形の字]
  const GODAN = {
    り: ['った', 'る', 'ら'], ち: ['った', 'つ', 'た'], い: ['った', 'う', 'わ'],
    み: ['んだ', 'む', 'ま'], に: ['んだ', 'ぬ', 'な'], び: ['んだ', 'ぶ', 'ば'],
    き: ['いた', 'く', 'か'], ぎ: ['いだ', 'ぐ', 'が'], し: ['した', 'す', 'さ'],
  };
  const toTe = s => s.replace(/た$/, 'て').replace(/だ$/, 'で');
  // 連用形 stem から、ていねいでない形をつくる（五段か一段かはわからないので両方）
  function plainFrom(stem, kind) {
    const out = [];
    const c = stem.slice(-1), base = stem.slice(0, -1);
    // 一段（食べ・起き）とサ変（し）
    out.push(stem + { ta: 'た', te: 'て', ru: 'る', nai: 'ない', naita: 'なかった' }[kind]);
    if (c === 'し' && kind === 'ru') out.push(base + 'する');
    const g = GODAN[c];
    if (g) {
      const ta = /行き$/.test(stem) ? 'った' : g[0];
      if (kind === 'ta') out.push(base + ta);
      if (kind === 'te') out.push(base + toTe(ta));
      if (kind === 'ru') out.push(base + g[1]);
      if (kind === 'nai') out.push(base + g[2] + 'ない');
      if (kind === 'naita') out.push(base + g[2] + 'なかった');
    }
    return out;
  }
  // 終わりのていねいな言い方を、ふつうの言い方に
  const POLITE = [
    ['ませんでした', 'naita'], ['ません', 'nai'], ['ました', 'ta'], ['まして', 'te'], ['ます', 'ru'],
  ];
  const COPULA = [['でした', ['だった', '']], ['でしょう', ['だろう']], ['です', ['だ', '']]];
  // くだけた言い方（終わりだけ）
  const CASUAL = [
    ['ちゃった', 'てしまった'], ['じゃった', 'でしまった'], ['ちゃう', 'てしまう'], ['じゃう', 'でしまう'],
    ['ちゃって', 'てしまって'], ['じゃって', 'でしまって'],
    ['といた', 'ておいた'], ['どいた', 'でおいた'], ['とく', 'ておく'], ['どく', 'でおく'],
    ['てた', 'ていた'], ['でた', 'でいた'], ['てる', 'ている'], ['でる', 'でいる'], ['てて', 'ていて'],
  ];
  function endForms(s) {
    const out = new Set([s]);
    for (const [end, kind] of POLITE) {
      if (s.endsWith(end) && s.length > end.length) { plainFrom(s.slice(0, -end.length), kind).forEach(x => out.add(x)); break; }
    }
    for (const [end, to] of COPULA) {
      if (s.endsWith(end) && s.length > end.length) { to.forEach(t => out.add(s.slice(0, -end.length) + t)); break; }
    }
    for (const x of [...out]) {
      for (const [end, to] of CASUAL) if (x.endsWith(end) && x.length > end.length) out.add(x.slice(0, -end.length) + to);
    }
    return [...out].filter(Boolean);
  }
  // 前後の本文と重なる部分を除いた形（「雨が」で、本文が「が降っている」なら「雨」）
  function trimContext(s, before, after) {
    const out = new Set([s]);
    for (let k = 1; k <= Math.min(after.length, s.length - 1); k++) {
      if (s.endsWith(after.slice(0, k))) out.add(s.slice(0, -k));
    }
    for (const x of [...out]) {
      for (let k = 1; k <= Math.min(before.length, x.length - 1); k++) {
        if (x.startsWith(before.slice(-k))) out.add(x.slice(k));
      }
    }
    return [...out];
  }
  // 入力の言い方のゆれをそろえた形の一覧（はじめが入力そのまま）
  function wordForms(n, b) {
    const before = norm(b.before || ''), after = norm(b.after || '');
    const out = new Set([n]);
    for (const t of trimContext(n, before, after)) endForms(t).forEach(x => out.add(x));
    for (const e of endForms(n)) trimContext(e, before, after).forEach(x => out.add(x));
    return [...out];
  }

  // 正解の一覧と比べる。kana: 正解のうちひらがなだけのもの（読み）
  function matchList(forms, list) {
    const Yo = Y();
    const targets = new Set();
    list.map(norm).forEach(a => endForms(a).forEach(x => targets.add(x)));
    for (const f of forms) if (targets.has(f)) return { form: f };
    const readings = [...targets].filter(isKana);
    if (Yo) {
      for (const f of forms) {
        const r = readings.find(r => Yo.canRead(f, r));
        if (r) return { form: f, yomi: r };
      }
    }
    return null;
  }

  // 結果は { score: 1|0, yomi: 読みが同じで○にしたときの、その読み, great: 良い表現だったか,
  //          form: 言い方のゆれをそろえて○にしたか }
  function judgeWord(b, v) {
    const n = norm(v);
    if (!n) return { score: 0 };
    const forms = wordForms(n, b);
    const res = (m, great) => {
      const r = { score: 1 };
      if (great) r.great = true;
      if (m.yomi && m.yomi !== m.form) r.yomi = m.yomi;
      if (m.form !== n) r.form = true;
      return r;
    };
    const g = matchList(forms, b.goods);
    if (g) return res(g, true);
    const a = matchList(forms, b.answers);
    if (a) return res(a, false);
    // 正解にひらがなの読みがないときは、正解の漢字をそう読めるかを見る
    const Yo = Y();
    if (Yo && !b.answers.map(norm).some(isKana)) {
      const f = forms.find(f => isKana(f) && b.answers.some(x => Yo.canRead(norm(x), f)));
      if (f) return res({ form: f, yomi: f }, false);
    }
    return { score: 0 };
  }

  // ---- 打ち消し ----
  const isNegKey = k => /ない|なかっ|なく|なけれ|ません|ず$/.test(k);
  // 打ち消しに見えるが、ちがう言葉
  //   泣いた・内緒／失くした／〜なくちゃ・〜なければならない（しなければ、の意味）／〜ないわけがない・〜ないはずがない（打ち消しの打ち消し）
  const NOT_NAI = /^(?:ない(?:て|た|しょ|わけ[がは]な|はず[がは]な)|なく(?:し|す|さ|ちゃ|ては(?:なら|いけ|だめ))|なけれ(?:ばなら|ばいけ|ばだめ|ばと[思お言い]|ばと$)|なきゃ)/;
  //   ずっと・ずつ・ずいぶん・ずぶぬれ など／〜ずにはいられない
  const NOT_ZU = /^ず(?:っ|つ(?!ぶや|づけ|い[にて])|いぶん|いっと|ぶ|ら[りっ]|る(?:い|ず|ずる)|れ[てたる]|し[りん]|き(?:ず|ん)|んず|うず|たず|にはい[られ]|にはおら)/;
  const NEG = /^(?:ない|なかっ|なく|なけれ|ありません|ません|ず)/;
  // 鍵語から少し離れた打ち消し：笑っていない・笑ってくれなかった・笑おうとしなかった・〜とは思わなかった・〜わけではない・〜はずがない
  const FAR = /^[ぁ-ゖ]{0,3}?(?:[てで][はも]?(?:い|くれ|もらえ)|[うおこごそとのぼもろよ]うと[はも]?し|とは[思お](?:も)?わ|わけ(?:では|じゃ)|はず[はが])/;
  // 文字の並び chars の i 番目からが打ち消しか
  function isNegAt(chars, i) {
    const rest = chars.slice(i).join(''), prev = chars[i - 1] || '', before = chars.slice(Math.max(0, i - 3), i).join('');
    if (!NEG.test(rest) || NOT_NAI.test(rest) || NOT_ZU.test(rest)) return false;
    // 「ず」の前は、読まず・見ず・食べず のような形だけ（はずかしい・星くず は打ち消しではない）。「思わず」は、うっかり、の意味
    if (rest[0] === 'ず' && (/[うくすつぬふむゆるぐずづぶおそとのほもよろをごぞどぼはぁぃぅぇぉゃゅょっ]/.test(prev) || /(?:思|おも)わ$/.test(before))) return false;
    if (rest[0] === 'な' && /[少危切]$|すく$|あぶ$|しか$/.test(before)) return false; // 少ない・危ない・切ない・〜しかない
    // 「手紙はなくなった」は、物が無くなること。「笑わなくなった」「おいしくなくなった」は打ち消し
    if (/^なくな[っりるら]/.test(rest) && /[はもが]/.test(prev)) return false;
    if (/^ない(?:か|の|で(?:す|しょ))/.test(rest) && prev === 'ゃ') return false; // 〜じゃないか
    return true;
  }
  // s の位置 end（文字の番号）のすぐあとが打ち消しなら、打ち消しの始まる位置（なければ -1）
  // 間に2字までの送りがな（く・て・てい・られ・では）と、FAR の言い方を許す
  function negPos(s, end) {
    const chars = [...s];
    const at = i => isNegAt(chars, i);
    for (let k = 0; k <= 2; k++) {
      const mid = chars.slice(end, end + k).join('');
      if (k && (!/^[ぁ-ゖ]+$/.test(mid) || /[がをにへとのや]/.test(mid))) break;
      if (at(end + k)) return end + k;
    }
    const far = chars.slice(end).join('').match(FAR);
    if (far && at(end + [...far[0]].length)) return end + [...far[0]].length;
    return -1;
  }
  const negatedAt = (s, end) => negPos(s, end) >= 0;
  // 鍵語 k が文 n のどこで終わるか（文字の番号の一覧）。ひらがな3文字以上の鍵語は読みでも探す
  function keyEnds(n, k) {
    const nk = norm(k);
    const ends = [];
    if (!nk) return ends;
    const chars = [...n], kc = [...nk];
    for (let i = 0; i + kc.length <= chars.length; i++) {
      if (kc.every((c, j) => chars[i + j] === c)) ends.push(i + kc.length);
    }
    const Yo = Y();
    if (!ends.length && Yo && isKana(nk) && nk.length >= 3) ends.push(...Yo.readingEnds(n, nk));
    return ends;
  }
  // ていねいな言い方・くだけた言い方を、文の中のどこでもふつうの言い方に（五段と一段の2とおり）
  function sentenceForms(n) {
    const out = new Set([n]);
    // 「ありません」は「ない」、「ていません」は「ていない」（五段の決まりだと「あらない」「てわない」になってしまう）
    const base = n.replace(/ありませんでした/g, 'なかった').replace(/ありません/g, 'ない')
      .replace(/([てで])いませんでした/g, '$1いなかった').replace(/([てで])いません/g, '$1いない');
    for (const godan of [true, false]) {
      let s = base.replace(/(.)(ませんでした|ません|ました|まして|ます)/g, (all, c, end) => {
        const kind = { ませんでした: 'naita', ません: 'nai', ました: 'ta', まして: 'te', ます: 'ru' }[end];
        const f = plainFrom(c, kind);
        return godan && GODAN[c] ? f[f.length - 1] : f[0];
      });
      s = s.replace(/でした/g, 'だった').replace(/です/g, 'だ');
      for (const [end, to] of CASUAL) s = s.split(end).join(to);
      out.add(s);
    }
    return [...out];
  }
  // 見本に打ち消しがあるか。打ち消しのある見本（「何も言わなかった」）は、鍵語に打ち消しの意味が
  // 含まれていることがある（「話さ」「黙」）ので、向きは比べない
  const hasNeg = s => /ない|なかっ|なく|なけれ|ません|[ぁ-ゖ]ず(?:に|$)/.test(s);

  // 文の形 f の中で、鍵語を打ち消している言葉の始まる位置（打ち消しの鍵語「なかっ」がそこに付いていたら数えない）
  function flippedEnds(f, keys) {
    const out = [];
    for (const k of keys) {
      if (isNegKey(norm(k))) continue;
      for (const e of keyEnds(f, k)) { const at = negPos(f, e); if (at >= 0) out.push(at); }
    }
    return out;
  }
  // 組 g の鍵語が、文の形 forms のどれかに、打ち消されずに入っているか（check が false なら向きは見ない）
  // 戻り値 'hit' | 'flip'（入っているが打ち消されている） | ''
  function groupHit(forms, g, check, allKeys) {
    let flip = false;
    for (const f of forms) {
      const flipped = check ? flippedEnds(f, allKeys) : [];
      for (const k of g) {
        const ends = keyEnds(f, k);
        if (!ends.length) continue;
        const nk = norm(k);
        if (isNegKey(nk)) {
          const len = [...nk].length;
          if (ends.some(e => !flipped.includes(e - len))) return 'hit';
        } else if (!check || ends.some(e => !negatedAt(f, e))) return 'hit';
        flip = true;
      }
    }
    return flip ? 'flip' : '';
  }

  // 鍵語の組がすべて入っていれば○、一部なら△
  // 結果は { score, great, neg: 打ち消しで意味が反対になっていそうなとき }
  function judgeSentence(b, v) {
    const n = norm(v);
    if (!n) return { score: 0 };
    const model = norm(b.model);
    if (model === n) return { score: 1 };
    const forms = sentenceForms(n);
    const check = !sentenceForms(model).some(hasNeg);
    const allKeys = [...b.groups.flat(), ...b.goods];
    // 良い表現の言葉が、打ち消されずに入っていれば、ほかの鍵語がなくても○
    const goodHit = groupHit(forms, b.goods, check, allKeys);
    if (goodHit === 'hit') return { score: 1, great: true };
    const total = b.groups.length;
    if (!total) return { score: 0 };
    const hits = b.groups.map(g => groupHit(forms, g, check, allKeys));
    const hit = hits.filter(h => h === 'hit').length;
    const r = { score: hit === total ? 1 : hit > 0 ? 0.5 : 0 };
    if (hits.includes('flip') || goodHit === 'flip') r.neg = true;
    return r;
  }

  root.Judge = { norm, isKana, judgeWord, judgeSentence, wordForms, sentenceForms, endForms, negatedAt };
  if (typeof module === 'object' && module.exports) module.exports = root.Judge;
})(typeof window !== 'undefined' ? window : globalThis);
