'use strict';
(() => {
  // 難易度ごとの遊び方
  const LEVELS = {
    1: { name: 'やさしい', mode: 'choice', desc: '3つの中から選びます', en: 'Easy', enDesc: 'Pick from 3 choices' },
    2: { name: 'ふつう', mode: 'choice', desc: '4つの中から選びます。まぎらわしい答えもあります', en: 'Normal', enDesc: 'Pick from 4 choices, some of them tricky' },
    3: { name: 'ややむずかしい', mode: 'input', lengthHint: true, desc: '自分で書きます。□の数が文字数のヒントです', en: 'Hard', enDesc: 'Type the word. The number of □ shows its length' },
    4: { name: 'むずかしい', mode: 'input', desc: '自分で書きます。文字数のヒントはなく、伏字が増えます', en: 'Harder', enDesc: 'Type the word, no length hint, more blanks' },
    5: { name: 'とてもむずかしい', mode: 'input', desc: '言葉のかたまり（句）を書きます', en: 'Very hard', enDesc: 'Write a phrase' },
    6: { name: '達人', mode: 'input', desc: '文をまるごと書きます。前後の流れに合っていれば正解です', en: 'Master', enDesc: 'Write a whole sentence that fits the story' },
  };
  const STORE_KEY = 'fuseji-bunko-v1';
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  const STORIES = window.STORIES || [];
  // 1ページで終わる短い話は「ひとページ文庫」として目次のいちばん上に置く
  // 記録は pages の番号で残す。話を足すときは shorts2 の後ろに足し、今ある話の番号を変えない（変えると記録がずれる）
  // 読む順番（難易度順）は order に持つ
  const SHORTS = window.SHORTS || [];
  const SHORTS2 = window.SHORTS2 || [];
  if (SHORTS.length) {
    const pages = [...SHORTS].sort((a, b) => a.level - b.level).concat(SHORTS2);
    STORIES.unshift({
      id: 'hyakuwa',
      title: 'ひとページ文庫',
      titleEn: 'One-Page Stories',
      introEn: 'Stories that fit on one page, from easy to hard. Finish 3 stories at a level to open the next one.',
      introOpenEn: 'Stories that fit on one page. All levels are open, so start anywhere.',
      daily: pg => pg.level === 3 || pg.level === 4, // 今日の一話に出す話
      intro: '1ページで終わる短い話。やさしい話から順に並んでいます。同じ難易度を3話こなすと、次の難易度が開きます。',
      introOpen: '1ページで終わる短い話。ロックを外しているので、どの難易度からでも読めます。',
      collection: true,
      pages,
      order: pages.map((_, i) => i).sort((a, b) => pages[a].level - pages[b].level || a - b),
    });
  }
  // 青空文庫の名作の一節（meisaku/data.js。tools/build-meisaku.js で作る）。記録の番号がずれないよう、作品は後ろに足す
  const MEISAKU = window.MEISAKU;
  if (MEISAKU && MEISAKU.pages.length) {
    const pages = MEISAKU.pages.map(pg => {
      const w = MEISAKU.works[pg.work];
      return { ...pg, credit: `${w.author}『${w.title}』（青空文庫。底本：${w.source}。入力：${w.input}、校正：${w.proof}）` };
    });
    STORIES.splice(SHORTS.length ? 1 : 0, 0, {
      id: 'meisaku',
      title: '名作の一節',
      titleEn: 'Passages from the Classics',
      introEn: 'Passages from famous Japanese works in the public domain (from Aozora Bunko). Pick from 4 choices. The blanks are chosen automatically, so a few may feel odd.',
      intro: '青空文庫の名作（著作権の切れた作品）から取った一節です。4つの中から選びます。伏字の場所は道具が自動で選んでいるので、ときどき不自然なところがあります。',
      collection: true,
      pages,
      order: pages.map((_, i) => i),
      daily: () => true,
    });
  }
  // 短編集で目次に出す番号（第何話か）
  const storyNo = (st, pi) => st.order.indexOf(pi) + 1;
  const UNLOCK_COUNT = 3;
  const app = document.getElementById('app');
  const sheet = document.getElementById('sheet');
  const reader = document.getElementById('reader');
  const editor = document.getElementById('editor');
  // スマホ（指で操作する端末）では、書く伏字を押すと画面の上に入力窓を出す。?ui=touch で試せる
  const touchUI = () => window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('ui') === 'touch';

  const num = i => CIRCLED[i] || `(${i + 1})`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIR_KEY = 'fuseji-bunko-dir';
  let dir = (() => { try { return localStorage.getItem(DIR_KEY) || 'v'; } catch (e) { return 'v'; } })();
  // ---- 設定（ブラウザ内だけ） ----
  // entry: 入口（はじめて・子ども／大人の腕だめし／書く練習）
  // unlockAll: 難易度のロックを外す　pick: Lv.3〜4 を書かずに候補から選ぶ　font: 本文の文字の大きさ
  const PREFS_KEY = 'fuseji-bunko-prefs';
  // furi: ふりがな（none なし／low Lv.1〜2 だけ／all すべて）　lang: 画面の言葉（ja／en）
  const prefs = Object.assign({ entry: '', unlockAll: false, pick: false, font: 'm', furi: 'none', lang: 'ja' },
    (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { return {}; } })());
  const savePrefs = () => storageSet(PREFS_KEY, JSON.stringify(prefs));
  // ?lang=en で開いたとき（英語の入口ページから）：画面を英語に、横書き、ふりがなをすべてに
  {
    const params = new URLSearchParams(location.search);
    const q = params.get('lang');
    if ((q === 'en' || q === 'ja') && q !== prefs.lang) {
      prefs.lang = q;
      if (q === 'en') { prefs.furi = 'all'; dir = 'h'; try { localStorage.setItem('fuseji-bunko-dir', 'h'); } catch (e) { /* 保存できなくても遊べる */ } }
      savePrefs();
    }
    // 一度使ったらアドレスから外す（残すと、設定で日本語に戻しても、読み込み直すたびに英語になる）
    if (q !== null) {
      params.delete('lang');
      const rest = params.toString();
      try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* 変えられなくても遊べる */ }
    }
  }
  const en = () => prefs.lang === 'en';
  const tr = (ja, eng) => en() ? eng : ja;
  const stTitle = st => en() && st.titleEn ? st.titleEn : st.title;
  const stIntro = st => (prefs.unlockAll && tr(st.introOpen, st.introOpenEn)) || tr(st.intro, st.introEn) || st.intro || '';
  const lvName = l => en() ? l.en : l.name;
  const lvDesc = l => en() ? l.enDesc : l.desc;
  const ENTRIES = {
    kids: { name: 'はじめて・子ども', desc: 'Lv.1 の選ぶ問題から。同じ難易度を3話こなすと、次の難易度が開きます', lv: 1, unlock: false,
      en: 'Beginner', enDesc: 'Start at Lv.1 (multiple choice). Finish 3 stories to open the next level' },
    adult: { name: '大人の腕だめし', desc: 'Lv.3 の書く問題から。どの難易度もすぐに遊べます', lv: 3, unlock: true,
      en: 'Test yourself', enDesc: 'Start at Lv.3 (type the word). Every level is open' },
    write: { name: '書く練習', desc: 'Lv.5〜6 の句や文を書く問題から。良い表現で書くと点が上がります', lv: 5, unlock: true,
      en: 'Writing practice', enDesc: 'Lv.5–6: write phrases and sentences. Better wording earns more points' },
  };
  const FONTS = { m: ['標準', 'Normal'], l: ['大きい', 'Large'], xl: ['とても大きい', 'Extra large'] };
  const FURI = { none: ['なし', 'Off'], low: ['Lv.1〜2 だけ', 'Lv.1–2 only'], all: ['すべて', 'Everywhere'] };

  // ---- ふりがな・漢字の目安 ----
  // ふりがなは furigana.js（大きいので、使うときだけ読み込む）。｛漢字｜よみ｝の形
  let furiLoading = false;
  const furiOn = page => prefs.furi === 'all' || (prefs.furi === 'low' && page.level <= 2);
  function ensureFurigana() {
    if (window.FURIGANA || furiLoading) return;
    furiLoading = true;
    const sc = document.createElement('script');
    sc.src = 'furigana.js';
    sc.onload = showFurigana;
    sc.onerror = () => { furiLoading = false; sc.remove(); }; // 次に描き直すとき、もう一度取りに行く
    document.head.appendChild(sc);
  }
  // 届いたふりがなを付ける。本文の中で書いている途中なら、書き終わるまで待つ（描き直すと入力が途切れる）
  function showFurigana() {
    if (!S || S.furiShown || !furiOn(S.page)) return;
    const a = document.activeElement;
    if (a && app.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) {
      a.addEventListener('blur', () => setTimeout(showFurigana, 500), { once: true });
      return;
    }
    renderPage(true);
  }
  const rubyHtml = s => esc(s).replace(/｛([^｜｝]+)｜([^｝]+)｝/g, '<ruby>$1<rt>$2</rt></ruby>');
  // 漢字の目安：そのページの漢字のうち、いちばん後で習う学年と、いちばん難しい旧 JLPT の級
  function kanjiLevel(page) {
    const T = window.KANJI_LEVEL || {};
    let grade = 0, jlpt = 5, outside = false, any = false;
    // 見える本文と、いちばんの正解だけで数える（まちがいの候補・別解・良い表現は数えない）
    const shown = page.text
      .replace(/\[\[([\s\S]+?)\]\]/g, (_, x) => x.split('|')[0])
      .replace(/\[([^\[\]]+)\]/g, (_, x) => x.split(/[/|^]/)[0]);
    for (const ch of shown) {
      if (!/[㐀-鿿々]/.test(ch) || ch === '々') continue;
      any = true;
      const v = T[ch];
      if (!v) { outside = true; jlpt = 0; continue; }
      const [g, j] = v.split(':');
      if (g && Number(g) <= 8) grade = Math.max(grade, Number(g)); else outside = true; // 9・10 は人名用（常用外）
      jlpt = Math.min(jlpt, j ? Number(j) : 1); // 旧 JLPT に無い常用漢字は1級あつかい
    }
    if (!any) return '';
    const g = outside ? tr('常用外の漢字あり', 'some rare kanji') : grade === 8 ? tr('中学までの漢字', 'kanji up to junior high') : tr(`小${grade}までの漢字`, `kanji up to grade ${grade}`);
    const n = jlpt === 0 ? 'N1+' : { 4: 'N5', 3: 'N4', 2: 'N3–N2', 1: 'N1' }[jlpt] || 'N5';
    return `${g}・JLPT ${n}${tr('程度', '')}`;
  }
  const stars = r => r > 1 ? '★★★✦' : r >= 0.9 ? '★★★' : r >= 0.6 ? '★★☆' : r > 0 ? '★☆☆' : '☆☆☆';

  // ---- 記録（ブラウザ内だけ） ----
  function loadAll() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; } }
  function saveAll(d) { try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch (e) { /* 保存できなくても遊べる */ } }
  function getProg(id) { const p = loadAll()[id] || {}; return { reached: p.reached || 0, best: p.best || {} }; }
  function setProg(id, p) { const all = loadAll(); all[id] = p; saveAll(all); }

  // ---- 記録の書き出し・読み込み ----
  // ホーム画面のアイコンを入れ替えたり端末を替えたりしても、記録を持ち運べるようにする。
  // 記録（STORE_KEY）・読みの地図・今日の一話の結果・文字の向き（DIR_KEY）を JSON にして、「FUSEJI1:」付きの文字列（base64）にする
  const EXPORTED_KEY = 'fuseji-bunko-exported'; // 最後に書き出した日
  const LASTLV_KEY = 'fuseji-bunko-lastlv'; // 短編集で最後に開いた話の難易度（目次でその難易度を開いておく）
  const LAST_KEY = 'fuseji-bunko-last'; // 最後に開いた物語と難易度 { id, lv }（目次ではそこだけを開いておく）
  function loadLast() {
    try { const v = JSON.parse(storageGet(LAST_KEY)); if (v && v.id) return v; } catch (e) { /* なければ下へ */ }
    // 前の版の記録（短編集の難易度だけ）から
    const lv = Number(storageGet(LASTLV_KEY));
    return lv ? { id: 'hyakuwa', lv } : null;
  }
  function saveLast(id, lv) { storageSet(LAST_KEY, JSON.stringify({ id, lv })); }
  const CODE_HEAD = 'FUSEJI1:';
  function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storageRemove(k) { try { localStorage.removeItem(k); } catch (e) { /* 使えなくても遊べる */ } }
  function storageSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  function exportCode() {
    const json = JSON.stringify({ app: 'fuseji-bunko', v: 1, at: new Date().toISOString(), progress: loadAll(), kinds: loadKinds(), daily: loadDaily(), dir });
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return CODE_HEAD + btoa(bin);
  }
  // 読めない文字列なら null
  function parseCode(text) {
    const t = String(text || '').replace(/\s+/g, '');
    if (!t.startsWith(CODE_HEAD)) return null;
    try {
      const bin = atob(t.slice(CODE_HEAD.length));
      const json = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
      const d = JSON.parse(json);
      return d && d.app === 'fuseji-bunko' && d.progress && typeof d.progress === 'object' ? d : null;
    } catch (e) { return null; }
  }
  // 今の記録と合わせる：どこまで進んだかと点数は、高いほうを残す
  // 読み込む文字列はこわれていることもあるので、知っている物語・ページだけを、ありうる点の範囲に収めて入れる
  const clamp = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function mergeProgress(cur, inc) {
    for (const st of STORIES) {
      const b = inc[st.id];
      if (!isObj(b)) continue;
      const a = cur[st.id] || { reached: 0, best: {} };
      const end = st.pages.length - 1;
      a.reached = Math.floor(Math.max(clamp(a.reached, end), clamp(b.reached, end)));
      a.best = a.best || {};
      for (const [k, v] of Object.entries(isObj(b.best) ? b.best : {})) {
        if (/^\d+$/.test(k) && Number(k) <= end && Number.isFinite(v)) a.best[Number(k)] = Math.max(clamp(a.best[Number(k)], GREAT_POINT), clamp(v, GREAT_POINT));
      }
      if (b.done) a.done = true;
      cur[st.id] = a;
    }
    return cur;
  }
  // 読みの地図：今の端末に無いページの分だけ足す（今の端末の記録を優先）
  function mergeKinds(cur, inc) {
    for (const st of STORIES) {
      (NOTES[st.id] || []).forEach((n, pi) => {
        const key = `${st.id}/${pi}`;
        const r = isObj(inc) && inc[key];
        if (cur[key] || !n || !n.kinds || !Array.isArray(r) || r.length !== n.kinds.length || !r.every(Number.isFinite)) return;
        cur[key] = r.map(v => clamp(v, 1));
      });
    }
    return cur;
  }
  // 今日の一話：今の端末に無い日の分だけ足す
  function mergeDaily(cur, inc) {
    for (const [k, r] of Object.entries(isObj(inc) ? inc : {})) {
      const d = Number(k);
      if (!/^\d+$/.test(k) || d < FIRST_DAY || d > today() || cur[d] || !isObj(r)) continue;
      const marks = String(r.marks || '');
      if (!/^[◎○△×]{1,40}$/.test(marks)) continue;
      cur[d] = { no: dailyNoOf(d), marks, got: fmt(clamp(r.got, marks.length * GREAT_POINT)), total: marks.length, pick: !!r.pick, tries: clamp(r.tries, 3) };
    }
    return cur;
  }
  const countPlayed = progress => Object.values(progress).reduce((n, p) => n + Object.keys((p && p.best) || {}).length, 0);

  // ブラウザに「この記録は消さないで」と頼む（空き容量が少ないときなどに勝手に消されないように）
  let persisted = false;
  async function askPersist() {
    try {
      if (!navigator.storage || !navigator.storage.persist) return;
      persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    } catch (e) { /* 頼めなくても遊べる */ }
  }
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { persisted = v; }).catch(() => {});

  // ---- 本文の読み取り ----
  // [正解/別解|ダミー/ダミー] と [[見本|鍵語,鍵語;鍵語]] を伏字に変える
  function parseLine(line, blanks) {
    const parts = [];
    const re = /\[\[([\s\S]+?)\]\]|\[([^\[\]]+?)\]/g;
    let last = 0, m;
    while ((m = re.exec(line))) {
      let b;
      if (m[1] !== undefined) {
        const [body, good = ''] = m[1].split('^');
        const [model, kw = ''] = body.split('|');
        b = {
          kind: 'sentence',
          model: model.trim(),
          groups: kw.split(';').map(g => g.split(',').map(s => s.trim()).filter(Boolean)).filter(g => g.length),
          goods: good.split(',').map(s => s.trim()).filter(Boolean),
        };
      } else {
        const [body, good = ''] = m[2].split('^');
        const [ans, dum = ''] = body.split('|');
        b = {
          kind: 'word',
          answers: ans.split('/').map(s => s.trim()).filter(Boolean),
          dummies: dum.split('/').map(s => s.trim()).filter(Boolean),
          goods: good.split('/').map(s => s.trim()).filter(Boolean),
        };
        if (!b.answers.length) continue; // 答えが空の [ ] は、伏字にせず文字のまま出す（先生の文章に混じることがある）
      }
      if (m.index > last) parts.push({ t: 'text', v: line.slice(last, m.index) });
      parts.push({ t: 'blank', i: blanks.length });
      blanks.push(b);
      last = re.lastIndex;
    }
    if (last < line.length) parts.push({ t: 'text', v: line.slice(last) });
    // 伏字の前後の本文（判定で「本文まで書いた答え」を見分けるのに使う）
    parts.forEach((p, k) => {
      if (p.t !== 'blank') return;
      const prev = parts[k - 1], next = parts[k + 1];
      blanks[p.i].before = prev && prev.t === 'text' ? prev.v.slice(-8) : '';
      blanks[p.i].after = next && next.t === 'text' ? next.v.slice(0, 8) : '';
    });
    return parts;
  }

  function parsePage(text) {
    const blanks = [];
    const paras = text.split('\n').filter(l => l.trim()).map(l => {
      const letter = l.startsWith('>');
      return { letter, parts: parseLine(letter ? l.slice(1).trim() : l, blanks) };
    });
    return { blanks, paras };
  }

  // ---- 読み解き（notes.js：伏字の種類・響き合う言葉・読みどころ。答え合わせのあとに出す）----
  const NOTES = window.NOTES || {};
  const KINDS = {
    'ようす': ['ようす', 'Scene', '場面や物のようすから決まる', 'Decided by the scene or objects'],
    '気持ち': ['気持ち', 'Feelings', '人の気持ちを読む', 'Reading how people feel'],
    '理由': ['理由', 'Reasons', 'なぜそうなるかをたどる', 'Tracing cause and effect'],
    '流れ': ['流れ', 'Sequence', '前後の出来事や時の順番から決まる', 'Decided by what happens before and after'],
    '言い回し': ['言い回し', 'Expressions', '決まった言い方・言葉の組み合わせ', 'Set phrases and word pairs'],
    'つながり': ['つながり', 'Connections', '離れたページや遠くの文に手がかりがある', 'The clue is far away, even on another page'],
  };
  const kindName = k => (KINDS[k] ? (en() ? KINDS[k][1] : KINDS[k][0]) : k);
  const notesOf = (story, pi) => (!story.made && NOTES[story.id] && NOTES[story.id][pi]) || null;
  const KINDS_KEY = 'fuseji-bunko-kinds'; // 読みの地図：{ "物語id/ページ": [伏字ごとの点（0〜1）] }。最後に解いた結果を残す
  function loadKinds() { try { return JSON.parse(storageGet(KINDS_KEY)) || {}; } catch (e) { return {}; } }
  function saveKinds() {
    if (!S.notes || !S.notes.kinds || S.daily !== null) return;
    const rec = loadKinds();
    rec[`${S.story.id}/${S.pi}`] = S.blanks.map((_, i) => Math.round(Math.min(1, scoreOf(i)) * 100) / 100);
    storageSet(KINDS_KEY, JSON.stringify(rec));
  }

  // 本文に響き合う言葉の印を付ける（ふりがなの ｛漢字｜かな｝ は1つのかたまりとして扱う）
  function echoHtml(s) {
    const echoes = (S && S.checked && S.notes && S.notes.echoes) || null;
    if (!echoes) return rubyHtml(s);
    const toks = [];
    const tre = /｛([^｜｝]+)｜([^｝]+)｝|[\s\S]/gu;
    let m;
    while ((m = tre.exec(s))) toks.push(m[1] !== undefined ? { base: m[1], html: `<ruby>${esc(m[1])}<rt>${esc(m[2])}</rt></ruby>` } : { base: m[0], html: esc(m[0]) });
    const plain = toks.map(t => t.base).join('');
    const at = [];
    toks.forEach((t, k) => { for (let c = 0; c < t.base.length; c++) at.push(k); });
    const marks = toks.map(() => null);
    for (const [i, e] of Object.entries(echoes)) {
      for (const w of e.words || []) {
        let from = 0, x;
        while (w && (x = plain.indexOf(w, from)) >= 0) {
          for (let c = x; c < x + w.length; c++) { const k = at[c]; marks[k] = marks[k] || new Set(); marks[k].add(i); }
          from = x + w.length;
        }
      }
    }
    let out = '', cur = null;
    toks.forEach((t, k) => {
      const key = marks[k] ? [...marks[k]].join(' ') : null;
      if (key !== cur) {
        if (cur) out += '</span>';
        if (key) out += `<span class="echo" data-e="${key}">`;
        cur = key;
      }
      out += t.html;
    });
    if (cur) out += '</span>';
    return out;
  }

  // 答え合わせのあとの「読み解き」：伏字ごとの種類と、響き合う言葉の一言、読みどころ
  function renderNotes() {
    const n = S.notes;
    if (!S.checked || !n) return '';
    const rows = S.blanks.map((b, i) => {
      const k = n.kinds && n.kinds[i];
      const e = n.echoes && n.echoes[i];
      if (!k && !e) return '';
      const lit = e && e.words && e.words.length;
      return `<li><button class="echo-btn" data-act="echo" data-i="${i}" ${lit ? '' : 'disabled'} title="${tr('本文の言葉を光らせる', 'Light up the words')}"><span class="num">${num(i)}</span>${k ? `<span class="kind-chip">${esc(kindName(k))}</span>` : ''}</button><span class="echo-note">${e ? esc(e.note) : ''}</span></li>`;
    }).join('');
    return `<section class="notes">
      <h3>${tr('読み解き', 'Reading notes')}</h3>
      <p class="muted small">${tr('番号を押すと、本文の中で響き合う言葉が光ります。', 'Press a number to light up the related words in the text.')}</p>
      <ol class="echo-list">${rows}</ol>
      ${n.point ? `<div class="point"><b>${tr('読みどころ', 'What to notice')}</b><p>${esc(n.point)}</p></div>` : ''}
    </section>`;
  }
  function lightEcho(i) {
    const spans = [...app.querySelectorAll('.paper .echo')].filter(el => el.dataset.e.split(' ').includes(String(i)));
    app.querySelectorAll('.paper .echo.glow').forEach(el => el.classList.remove('glow'));
    app.querySelectorAll('.echo-btn.on').forEach(el => el.classList.remove('on'));
    const btn = app.querySelector(`.echo-btn[data-i="${i}"]`);
    if (btn) btn.classList.add('on');
    spans.forEach(el => { void el.offsetWidth; el.classList.add('glow'); });
    if (spans[0]) spans[0].scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  }

  // 目次の「読みの地図」：伏字の種類ごとの、最後に解いたときの点の平均
  function renderReadMap() {
    if (!STORIES.some(st => NOTES[st.id])) return '';
    const rec = loadKinds();
    const sum = {};
    for (const st of STORIES) {
      (NOTES[st.id] || []).forEach((n, pi) => {
        const r = rec[`${st.id}/${pi}`];
        if (!r || !n || !n.kinds) return;
        n.kinds.forEach((k, i) => {
          if (typeof r[i] !== 'number') return;
          sum[k] = sum[k] || { n: 0, s: 0 };
          sum[k].n++;
          sum[k].s += r[i];
        });
      });
    }
    const ks = Object.keys(KINDS).filter(k => sum[k]);
    const names = STORIES.filter(st => NOTES[st.id]).map(st => st.title).join('・');
    const head = `<h2>${tr('読みの地図', 'Your reading map')}</h2>`;
    if (!ks.length) {
      return `<section class="story readmap">${head}<p class="muted">${tr(`長編（${names}）を解くと、伏字の種類ごとに、得意なところともう一歩のところがここに出ます。`, 'Solve the long stories to see which kinds of blanks you are good at.')}</p></section>`;
    }
    const rate = k => sum[k].s / sum[k].n;
    const enough = ks.filter(k => sum[k].n >= 3);
    const best = enough.length >= 2 ? enough.reduce((a, b) => rate(b) > rate(a) ? b : a) : null;
    const worst = enough.length >= 2 ? enough.reduce((a, b) => rate(b) < rate(a) ? b : a) : null;
    const gap = best && worst && rate(best) - rate(worst) >= 0.1;
    const rows = Object.keys(KINDS).map(k => {
      const d = KINDS[k];
      const desc = en() ? d[3] : d[2];
      if (!sum[k]) return `<li class="rm-row empty"><span class="rm-name">${esc(kindName(k))}</span><span class="rm-desc muted small">${esc(desc)}</span><span class="rm-bar"><i style="inline-size:0"></i></span><span class="rm-num muted small">${tr('まだ', '—')}</span></li>`;
      const p = Math.round(rate(k) * 100);
      const tag = gap && k === best ? `<span class="rm-tag good">${tr('得意', 'Strong')}</span>` : gap && k === worst ? `<span class="rm-tag">${tr('もう一歩', 'To work on')}</span>` : '';
      return `<li class="rm-row"><span class="rm-name">${esc(kindName(k))}${tag}</span><span class="rm-desc muted small">${esc(desc)}</span><span class="rm-bar"><i style="inline-size:${p}%"></i></span><span class="rm-num small">${p}%<span class="muted">${tr(`（${sum[k].n}問）`, ` (${sum[k].n})`)}</span></span></li>`;
    }).join('');
    const tip = gap ? tr(`「${kindName(worst)}」の伏字は、${KINDS[worst][2]}問題です。答え合わせのあとの「読み解き」で、手がかりの場所を確かめてみましょう。`, `Check the reading notes after each page to see where the clues for "${kindName(worst)}" were.`) : '';
    return `<section class="story readmap">${head}
      <p class="muted small">${tr(`長編（${names}）の伏字を、読み方の種類に分けました。それぞれのページを最後に解いたときの点です。`, 'Blanks in the long stories, grouped by the kind of reading they need (your latest try on each page).')}</p>
      <ul class="rm">${rows}</ul>
      ${tip ? `<p class="small rm-tip">${esc(tip)}</p>` : ''}
    </section>`;
  }

  // ---- 判定（judge.js）----
  const { norm, isKana, judgeWord, judgeSentence } = window.Judge;
  const Yomi = window.Yomi && window.Yomi.ready ? window.Yomi : null;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---- 縦書き／横書き ----
  const dirSwitch = () => `<span class="seg" role="group" aria-label="${tr('文字の向き', 'Text direction')}"><button class="seg-btn" data-act="dir" data-v="v">${tr('縦書き', 'Vertical')}</button><button class="seg-btn" data-act="dir" data-v="h">${tr('横書き', 'Horizontal')}</button></span>`;
  const scrollHint = () => `<p class="scroll-hint" hidden>${tr('◀ 左へスクロールすると続きがあります', '◀ Scroll left to read on')}</p>`;

  function applyDir() {
    document.body.classList.toggle('vertical', dir === 'v');
    document.body.dataset.font = prefs.font;
    document.querySelectorAll('[data-act="dir"]').forEach(b => b.classList.toggle('on', b.dataset.v === dir));
    updateScrollHint();
  }
  // 縦書きで本文がはみ出しているあいだだけ「左へ」の案内を出す
  function updateScrollHint() {
    document.querySelectorAll('.paper').forEach(paper => {
      const hint = paper.nextElementSibling;
      if (!hint || !hint.classList.contains('scroll-hint')) return;
      const more = dir === 'v' && paper.scrollWidth > paper.clientWidth + 2
        && Math.abs(paper.scrollLeft) + paper.clientWidth < paper.scrollWidth - 2;
      hint.hidden = !more;
    });
  }

  // ---- 開いているかどうか ----
  // 物語：読み進めたページまで。短編集：難易度ごとに、1つ下の難易度を UNLOCK_COUNT 話こなすと開く
  const levelsOf = st => [...new Set(st.pages.map(pg => pg.level))].sort((a, b) => a - b);
  const playedAt = (st, p, lv) => Object.keys(p.best).filter(i => st.pages[i] && st.pages[i].level === lv).length;
  function levelOpen(st, p, lv) {
    if (prefs.unlockAll) return true;
    const lvs = levelsOf(st);
    const k = lvs.indexOf(lv);
    if (k <= 0) return true;
    const prev = lvs[k - 1];
    const need = Math.min(UNLOCK_COUNT, st.pages.filter(pg => pg.level === prev).length);
    return levelOpen(st, p, prev) && playedAt(st, p, prev) >= need;
  }
  function isOpen(st, p, pi) {
    return st.collection ? levelOpen(st, p, st.pages[pi].level) : pi <= p.reached;
  }
  // まだ読んでいない開いている話のうち、いちばん前のもの（なければ -1）
  function firstUnread(st, p) {
    const k = st.order.find(k => isOpen(st, p, k) && p.best[k] === undefined);
    return k === undefined ? -1 : k;
  }
  // 次に開く話：pi より後ろで開いているもの → なければ、まだ読んでいない開いている話
  function nextOpen(st, pi) {
    const p = getProg(st.id);
    const later = st.order.slice(st.order.indexOf(pi) + 1);
    const k = later.find(k => isOpen(st, p, k));
    return k !== undefined ? k : firstUnread(st, p);
  }

  // ---- 状態 ----
  let S = null; // 今開いているページ

  // ---- 今日の一話 ----
  // 全員が同じ日に同じ話を読む（日本時間の日付で決める）。結果は ◎○△× の並びで、話の中身を出さずに共有できる
  const DAILY_KEY = 'fuseji-bunko-daily';
  const SITE_URL = 'https://tenfivetwo.github.io/fuseji-bunko/';
  const DAY_MS = 86400000;
  const FIRST_DAY = Math.floor(Date.UTC(2026, 10, 16) / DAY_MS); // 第1回（日本時間 2026年11月16日）
  const today = () => Math.floor((Date.now() + 9 * 3600000) / DAY_MS);
  const dayLabel = d => { const t = new Date(d * DAY_MS); return `${t.getUTCMonth() + 1}/${t.getUTCDate()}`; };
  const dailyNoOf = d => Math.max(1, d - FIRST_DAY + 1);
  const hashOf = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // 毎日の並び：話ごとに題名から決まる値で並べる（だれの端末でも同じ並びになる）
  let dailyOrder = null;
  function dailyPick(d) {
    if (!dailyOrder) {
      dailyOrder = [];
      STORIES.forEach((st, si) => {
        if (!st.daily) return;
        st.pages.forEach((pg, pi) => { if (st.daily(pg)) dailyOrder.push({ si, pi, h: hashOf(`${st.id}/${pg.title}`) }); });
      });
      dailyOrder.sort((a, b) => a.h - b.h);
    }
    return dailyOrder.length ? dailyOrder[(dailyNoOf(d) - 1) % dailyOrder.length] : null;
  }
  function loadDaily() { try { return JSON.parse(localStorage.getItem(DAILY_KEY)) || {}; } catch (e) { return {}; } }
  // 続けた日数：今日（まだなら昨日）からさかのぼって、毎日読んでいる日数
  function streak(rec) {
    let d = today();
    if (!rec[d]) d--;
    let n = 0;
    while (rec[d]) { n++; d--; }
    return n;
  }
  const resultMarks = () => S.blanks.map((_, i) => S.great[i] ? '◎' : S.raw[i] === 1 ? '○' : S.raw[i] > 0 ? '△' : '×').join('');
  // その日の最初の結果だけを残す（読み直しても変わらない）
  function saveDaily() {
    const rec = loadDaily();
    if (rec[S.daily]) return;
    const got = S.blanks.reduce((a, _, i) => a + scoreOf(i), 0);
    rec[S.daily] = { no: dailyNoOf(S.daily), marks: resultMarks(), got: fmt(got), total: S.blanks.length, pick: !!S.pick, tries: S.attempt };
    storageSet(DAILY_KEY, JSON.stringify(rec));
  }
  function shareText(d) {
    const rec = loadDaily();
    const r = rec[d];
    if (!r) return '';
    return [
      tr(`ふせじ文庫 今日の一話 #${r.no}（${dayLabel(d)}）`, `Fuseji Bunko — today's story #${r.no} (${dayLabel(d)})`),
      r.marks,
      tr(`${r.got} / ${r.total}点${r.pick ? '（選んで答えた）' : ''}・連続${streak(rec)}日`, `${r.got} / ${r.total}${r.pick ? ' (multiple choice)' : ''} · ${streak(rec)}-day streak`),
      `${SITE_URL}#today`,
    ].join('\n');
  }
  function renderShare(d) {
    return `<div class="share">
      <p class="share-head">${tr('今日の一話の結果（話の中身は出ません）', "Today's result (no spoilers)")}</p>
      <textarea class="code" id="share-text" readonly rows="4">${esc(shareText(d))}</textarea>
      <div class="row center"><button class="primary" data-act="share-copy">${tr('結果をコピー', 'Copy')}</button>${navigator.share ? `<button data-act="share">${tr('共有する', 'Share')}</button>` : ''}</div>
      <p class="modal-msg" id="share-msg"></p>
    </div>`;
  }
  function renderDaily() {
    const d = today();
    if (!dailyPick(d)) return '';
    const rec = loadDaily();
    const r = rec[d];
    const n = streak(rec);
    return `<section class="daily">
      <div class="daily-head"><h2>${tr('今日の一話', "Today's story")}</h2><span class="muted">#${dailyNoOf(d)}（${dayLabel(d)}）</span>${n ? `<span class="streak">${tr(`連続${n}日`, `${n}-day streak`)}</span>` : ''}</div>
      <p class="small">${tr('毎日1話、みんなが同じ話を読みます（日本時間の0時に変わります）。入口やロックに関係なく読めます。', 'One story a day, the same for everyone (changes at midnight Japan time).')}</p>
      ${r
        ? `<p class="daily-done">${tr('今日の結果：', "Today's result: ")}<b>${esc(r.marks)}</b>　${esc(r.got)} / ${r.total}${tr('点', '')}</p>
           <div class="row"><button class="primary" data-act="daily-share">${tr('結果を共有する', 'Share result')}</button><button data-act="daily">${tr('もう一度読む', 'Read again')}</button></div>`
        : `<div class="row"><button class="primary" data-act="daily">${tr('今日の一話を読む', "Read today's story")}</button></div>`}
    </section>`;
  }
  function openDaily() {
    const d = today();
    const pk = dailyPick(d);
    if (pk) openPage(pk.si, pk.pi, { daily: d });
  }

  // ---- 直リンク ----
  // #today … 今日の一話　#hyakuwa/35 … ひとページ文庫の第35話　#amayadori/3 … 物語の3ページ目
  function pageHash(si, pi) {
    const st = STORIES[si];
    return `#${st.id}/${st.collection ? storyNo(st, pi) : pi + 1}`;
  }
  function setHash(h) {
    try { history.replaceState(null, '', h || location.pathname + location.search); } catch (e) { /* 変えられなくても遊べる */ }
  }
  const pageUrl = h => SITE_URL + h;
  function route() {
    let h;
    try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { return false; } // こわれたリンクは目次へ
    if (h === 'today') { openDaily(); return true; }
    if (h === 'make') { renderMake(); return true; }
    if (h.startsWith('make=')) return openMadeFromHash(h.slice(5));
    const m = h.match(/^([a-z0-9-]+)\/(\d+)$/);
    if (!m) return false;
    const si = STORIES.findIndex(st => st.id === m[1]);
    if (si < 0) return false;
    const st = STORIES[si];
    const n = Number(m[2]) - 1;
    const pi = st.collection ? st.order[n] : n;
    if (pi === undefined || !st.pages[pi]) return false;
    openPage(si, pi);
    return true;
  }
  // ---- 先生用：自分の文章で問題を作る ----
  // 文章はリンクの中（# の後ろ）に縮めて入れる。サーバーには送らない
  const MAKE_KEY = 'fuseji-bunko-make'; // 書きかけ（この端末だけ）
  const MAKE_MAX = 600;
  const QR_MAX = 2900; // QR に入る長さの目安（これより長いリンクは QR にしない）
  const b64url = bytes => { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64url = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pipeBytes(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }
  // 先頭の1文字：z は縮めたもの、p はそのまま
  async function encodeMade(d) {
    const bytes = new TextEncoder().encode(JSON.stringify(d));
    if (window.CompressionStream) {
      try { return 'z' + b64url(await pipeBytes(bytes, new CompressionStream('deflate-raw'))); } catch (e) { /* 縮められなければそのまま */ }
    }
    return 'p' + b64url(bytes);
  }
  async function decodeMade(code) {
    const bytes = unb64url(code.slice(1));
    const raw = code[0] === 'z' ? await pipeBytes(bytes, new DecompressionStream('deflate-raw')) : bytes;
    return JSON.parse(new TextDecoder().decode(raw));
  }
  function madeStory(d, code) {
    const title = d.t || tr('先生の問題', 'Teacher’s puzzle');
    const hash = '#make=' + code;
    return { id: 'made', made: true, title, hash, url: SITE_URL + hash, pages: [{ level: d.m === 'input' ? 3 : 2, title, text: d.x }] };
  }
  function openMadeFromHash(code) {
    decodeMade(code)
      .then(d => {
        if (!d || typeof d.x !== 'string') throw new Error('bad');
        openPage(-1, 0, { story: madeStory(d, code) });
      })
      .catch(() => {
        renderHome();
        openModal(`<h3>${tr('問題を開けませんでした', 'Could not open the puzzle')}</h3><p>${tr('リンクが途中で切れているかもしれません。最後までコピーしたリンクを、もう一度もらってください。', 'The link may be cut off. Ask for the full link again.')}</p><div class="row"><button data-act="modal-close">${tr('閉じる', 'Close')}</button></div>`);
      });
    return true;
  }
  function loadDraft() { try { return JSON.parse(storageGet(MAKE_KEY)) || {}; } catch (e) { return {}; } }
  function renderMake() {
    closeEditor(false);
    S = null;
    closeSheet();
    closeReader();
    setHash('#make');
    const d = loadDraft();
    app.innerHTML = `
      <nav class="bar"><button class="link" data-act="home">${tr('← 目次', '← Home')}</button><span class="bar-title">${tr('先生用：問題を作る', 'For teachers: make a puzzle')}</span><span class="bar-page"></span>${dirSwitch()}</nav>
      <section class="make">
        <p>${tr('自分の文章（学級通信、子どもの作文、教材の要約など）を貼ると、伏字の問題になります。作った問題は、リンクと QR で配れます。', 'Paste your own Japanese text to turn it into a puzzle with blanks. Share it with a link or a QR code.')}<br>
        <span class="muted small">${tr('文章はリンクの中に入るだけで、どこにも送られません。人の書いた文章を配るときは、使ってよい範囲か確かめてください。', 'The text is stored only inside the link and is not sent anywhere. If someone else wrote it, check that you may share it.')}</span></p>
        <label class="make-l">${tr('題名', 'Title')}<input id="make-title" value="${esc(d.t || '')}" maxlength="40" placeholder="${tr('例：秋の遠足', 'e.g. 秋の遠足')}"></label>
        <label class="make-l">${tr(`文章（${MAKE_MAX}字まで）。<b>[ ]</b> で囲んだところが伏字になります`, `Text (up to ${MAKE_MAX} characters). Words in <b>[ ]</b> become blanks`)}
          <textarea id="make-text" rows="9" placeholder="${tr('文章を貼ってから「自動で伏字を入れる」を押すか、伏字にしたい言葉を [ ] で囲んでください。', 'Paste your text, then press “Add blanks automatically” or put [ ] around the words to hide.')}">${esc(d.x || '')}</textarea></label>
        <p class="muted small" id="make-count"></p>
        <div class="row"><button data-act="make-auto">${tr('自動で伏字を入れる</button>', 'Add blanks automatically</button>')}<button data-act="make-clear">${tr('伏字をすべて外す', 'Remove all blanks')}</button></div>
        <fieldset>${tr('<legend>答え方</legend>', '<legend>How to answer</legend>')}
          <label class="opt-line"><input type="radio" name="make-mode" value="choice" ${d.m !== 'input' ? 'checked' : ''}>${tr(' 4つから選ぶ（低学年・はじめての人に）', ' Pick from 4 choices (for beginners)')}</label>
          <label class="opt-line"><input type="radio" name="make-mode" value="input" ${d.m === 'input' ? 'checked' : ''}>${tr(' 自分で書く（□で文字数がわかる。読みが同じなら○）', ' Type the word (□ shows the length; the same reading counts)')}</label>
        </fieldset>
        <div class="row"><button class="primary" data-act="make-try"${tr('>ためしに解く<', '>Try it<')}/button><button class="primary" data-act="make-link"${tr('>配るリンクと QR を作る<', '>Make a link and QR code<')}/button></div>
        <p class="modal-msg" id="make-msg"></p>
        <details class="make-help">${tr('<summary>うまく作るこつ</summary>', '<summary>Tips</summary>')}<ul>
          <li>${tr('伏字は3〜6か所くらい。前後を読めば決まる言葉を選ぶと、良い問題になります。', 'Use about 3 to 6 blanks, and choose words that the context makes clear.')}</li>
          <li>${tr('同じ言葉がほかのところにも出てくると、手がかりになります（自動のときは、2回目に出たほうを伏字にします）。', 'A word that also appears elsewhere gives readers a clue (automatic mode hides its second appearance).')}</li>
          <li>${tr('「書く」にするとき、別の書き方も正解にしたい言葉は <code>[引っ越し/ひっこし]</code> のように / で並べます。', 'For typed answers, list other accepted spellings with /, as in <code>[引っ越し/ひっこし]</code>.')}</li>
          <li>${tr('QR は、短い文章ほど読み取りやすくなります（300字くらいまでがおすすめ）。', 'Shorter texts make QR codes that are easier to scan (up to about 300 characters is best).')}</li>
        </ul></details>
      </section>`;
    applyDir();
    updateMakeCount();
    window.scrollTo(0, 0);
  }
  function makeDraft() {
    const val = id => (document.getElementById(id) || {}).value || '';
    const d = { t: val('make-title').trim(), x: val('make-text'), m: (document.querySelector('input[name="make-mode"]:checked') || {}).value || 'choice' };
    storageSet(MAKE_KEY, JSON.stringify(d));
    return d;
  }
  const plainOf = x => x.replace(/\[([^\[\]]*)\]/g, (_, w) => w.split(/[\/|^]/)[0]);
  function updateMakeCount() {
    const box = document.getElementById('make-text');
    const el = document.getElementById('make-count');
    if (!box || !el) return;
    const len = [...plainOf(box.value)].length;
    const n = (box.value.match(/\[[^\[\]]+\]/g) || []).length;
    el.textContent = tr(`${len} 字・伏字 ${n} か所`, `${len} characters, ${n} blanks`);
    el.classList.toggle('bad', len > MAKE_MAX);
  }
  function draftError(d) {
    if (!d.x.trim()) return tr('文章を入れてください。', 'Please enter some text.');
    if ([...plainOf(d.x)].length > MAKE_MAX) return tr(`文章が長すぎます（${MAKE_MAX}字まで）。`, `The text is too long (up to ${MAKE_MAX} characters).`);
    if (/\[\[|\]\]/.test(d.x)) return tr('[[ ]] は使えません。伏字は [ ] で囲んでください。', '[[ ]] cannot be used. Put single [ ] around each word.');
    if (/\[[^\[\]\n]*\n[^\[\]]*\]/.test(d.x)) return tr('[ ] が改行をまたいでいます。1つの行の中で囲んでください。', 'A [ ] runs over a line break. Keep each one on a single line.');
    if ((d.x.match(/\[[^\[\]]*\]/g) || []).some(w => !w.slice(1, -1).split(/[|^]/)[0].replace(/\//g, '').trim())) return tr('中身が空の [ ] があります。言葉を入れるか、消してください。', 'There is an empty [ ]. Put a word in it or remove it.');
    if (!/\[[^\[\]]+\]/.test(d.x)) return tr('伏字がありません。「自動で伏字を入れる」を押すか、言葉を [ ] で囲んでください。', 'There are no blanks. Press “Add blanks automatically” or put [ ] around a word.');
    return '';
  }
  async function makeAction(kind) {
    const d = makeDraft();
    const err = draftError(d);
    if (err) { setMsg('make-msg', err, true); return; }
    const code = await encodeMade(d);
    const story = madeStory(d, code);
    if (kind === 'try') { openPage(-1, 0, { story }); return; }
    openLinkModal(story.url, tr('配るリンクと QR', 'Link and QR code to share'));
    if (story.url.length > QR_MAX) setMsg('link-msg', tr('リンクが長すぎて QR にできません。文章を短くしてください（リンクはそのまま使えます）。', 'The link is too long for a QR code. Shorten the text (the link itself still works).'), true);
  }

  // 先生向け：このページのリンクと QR を出す
  function openLinkModal(url, title) {
    openModal(`
      <h3>${esc(title)}</h3>
      <p class="small">${tr('このリンクを開くと、このページから読めます。授業で配るときは QR を映すか印刷してください。', 'This link opens this page directly. In class, show or print the QR code.')}</p>
      <textarea class="code" id="link-text" readonly rows="2">${esc(url)}</textarea>
      <div class="qr">${window.QR ? window.QR.svg(url) : ''}</div>
      <div class="row"><button class="primary" data-act="link-copy">${tr('リンクをコピー', 'Copy link')}</button><button data-act="modal-close">${tr('閉じる', 'Close')}</button></div>
      <p class="modal-msg" id="link-msg"></p>`);
  }
  const copyFailed = () => tr('うまくコピーできませんでした。文字を選んだので、長押し（または Ctrl+C）でコピーしてください。', 'Could not copy. The text is selected, so long-press it (or press Ctrl+C) to copy.');
  // 文字をコピーする（新しいやり方 → 古いやり方 → 選んだ状態にして手でコピーしてもらう）
  async function copyFrom(boxId, msgId, okText) {
    const box = document.getElementById(boxId);
    if (!box) return false;
    try {
      await navigator.clipboard.writeText(box.value);
      setMsg(msgId, okText);
      return true;
    } catch (e) {
      box.focus();
      box.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      setMsg(msgId, ok ? okText : copyFailed(), !ok);
      return ok;
    }
  }

  // ---- 目次 ----
  function renderHome() {
    closeEditor(false);
    // 短編集の話から戻ったときは、その話が見える位置まで目次を送る
    const back = S && S.story.collection ? { si: S.si, pi: S.pi } : null;
    S = null;
    setHash('');
    closeSheet();
    closeReader();
    last = loadLast();
    app.innerHTML = `
      <header class="hero">
        <div class="hero-top"><h1><img class="logo" src="icon.svg" alt="">ふせじ文庫</h1>${dirSwitch()}</div>
        <p class="tagline">${tr('物語で当てる、言葉の推理パズル', 'A Japanese reading puzzle: guess the hidden words from the story')}</p>
        <p>${tr('小説の一部が伏字になっています。前後の流れを読んで、入る言葉を当ててください。<br>ページが進むほど伏字が増え、選ぶ → 書く → 文をまるごと書く、と難しくなっていきます。',
          'Some words in each short story are hidden. Read the context and fill in the blanks.<br>It gets harder step by step: pick a word → type a word → write a whole sentence. Stories are in Japanese.')}</p>
      </header>
      ${renderDaily()}
      ${renderEntry()}
      ${STORIES.map((st, si) => {
        if (st.collection) return renderCollection(st, si);
        const p = getProg(st.id);
        const cont = Math.min(p.reached, st.pages.length - 1);
        return `
        <section class="story">
          <h2>${esc(stTitle(st))}</h2>
          <p class="intro">${esc(stIntro(st))}</p>
          <div class="row">
            <button class="primary" data-act="open" data-s="${si}" data-p="0">${tr('はじめから', 'Start')}</button>
            ${p.reached > 0 ? `<button data-act="open" data-s="${si}" data-p="${cont}">${tr(`つづきから（${cont + 1}ページ目）`, `Continue (page ${cont + 1})`)}</button>` : ''}
          </div>
          <details class="lvgroup" ${isLast(st) ? 'open' : ''}>
          <summary><b>${tr('目次', 'Contents')}</b><span class="muted small">${Object.keys(p.best).length} / ${st.pages.length}${tr(' ページ', ' pages')}</span></summary>
          <ol class="toc">
            ${st.pages.map((pg, pi) => {
              const locked = pi > p.reached;
              const best = p.best[pi];
              return `<li><button class="toc-item" data-act="open" data-s="${si}" data-p="${pi}" ${locked ? 'disabled' : ''}>
                <span class="toc-no">${pi + 1}</span>
                <span class="toc-title">${locked ? '？？？' : esc(pg.title)}</span>
                <span class="lv-badge lv${pg.level}">Lv.${pg.level}</span>
                <span class="toc-star">${best === undefined ? '' : stars(best)}</span>
              </button></li>`;
            }).join('')}
          </ol>
          </details>
        </section>`;
      }).join('')}
      ${renderReadMap()}
      <details class="levels">
        <summary>${tr('難易度のしくみ', 'How the levels work')}</summary>
        <dl>${Object.entries(LEVELS).map(([k, l]) => `<dt><span class="lv-badge lv${k}">Lv.${k}</span> ${esc(lvName(l))}</dt><dd>${esc(lvDesc(l))}</dd>`).join('')}</dl>
        <p class="muted">${tr('Lv.3 からはヒント（最初の文字）を見られます。使った伏字は半分の点になります。<br>Lv.4 からは答え合わせが3回までできます。1・2回目は合っている伏字だけが開き、ちがうところは ×（おしいときは △）の印だけが付きます。3回目で答えがすべて出ます。2回目で合うと半分、3回目で合うと4分の1の点です。<br>書く問題には、ふつうの正解のほかに「良い表現」が用意されていることがあります。あまり出てこない味わいのある言葉で答えると、1点ではなく1.5点になります。<br>文を書く問題は、大事な言葉が入っているかで判定します。判定がきびしすぎると思ったら「この答えでも合っている」で○にできます。', 'From Lv.3 you can see a hint (the first character). A blank where you used it earns half the points.<br>From Lv.4 you can check your answers up to 3 times. The first two checks reveal only the correct blanks; the others are just marked × (or △ if close). The third check shows every answer. Correct on the 2nd try earns half, on the 3rd try a quarter.<br>Some blanks you write yourself also have “especially good” answers. If you use one of these less common, expressive words, you get 1.5 points instead of 1.<br>Whole sentences are judged by whether the key words are there. If you think the result is too strict, press “My answer is also right”.')}</p>
      </details>
      <p class="foot">
        <button class="link" data-act="make">${tr('先生用：自分の文章で問題を作る', 'For teachers: make a puzzle from your own text')}</button>
        <a class="link" href="teachers.html">${tr('親・先生の方へ', 'For parents and teachers (Japanese)')}</a>
        <a class="link" href="en.html">English</a>
      </p>
      <p class="foot">
        <button class="link" data-act="export">${tr('記録を書き出す', 'Export progress')}</button>
        <button class="link" data-act="import">${tr('記録を読み込む', 'Import progress')}</button>
        <button class="link" data-act="reset">${tr('記録を消す', 'Delete progress')}</button>
      </p>
      <p class="foot small muted">${lastExportNote()}</p>
      <p class="foot credit">${tr('漢字の読み：', 'Kanji readings: ')}<a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" target="_blank" rel="noopener">KANJIDIC2</a>（EDRDG, CC BY-SA 4.0）</p>
      <p class="foot credit">© 2026 tenfivetwo${tr('（プログラムと物語。全権利留保。漢字の読み・名作の本文・QR の部品は、それぞれの作者と条件に従います）', ' (code and stories, all rights reserved; the kanji data, the famous passages and the QR library follow their own authors’ terms)')}</p>`;
    applyDir();
    window.scrollTo(0, 0);
    const item = back && app.querySelector(`.toc-item[data-s="${back.si}"][data-p="${back.pi}"]`);
    if (item) item.scrollIntoView({ block: 'center' });
  }

  // 入口：最初に「どこから始めるか」を選んでもらう。選んだあとは小さな行にする
  function renderEntry() {
    if (prefs.entry && ENTRIES[prefs.entry]) {
      return `<p class="entry-now">${tr('入口：', 'Mode: ')}<b>${esc(tr(ENTRIES[prefs.entry].name, ENTRIES[prefs.entry].en))}</b>${prefs.unlockAll ? tr('（ロックなし）', ' (all levels open)') : ''}
        <button class="link" data-act="entry-change">${tr('入口を変える', 'Change')}</button>
        <button class="link" data-act="settings">${tr('設定', 'Settings')}</button></p>`;
    }
    return `<section class="entry">
      <h2>${tr('どこから始めますか？', 'Where would you like to start?')}</h2>
      <div class="entry-cards">${Object.entries(ENTRIES).map(([k, e]) => `<button class="entry-card" data-act="entry" data-v="${k}"><b>${esc(tr(e.name, e.en))}</b><span>${esc(tr(e.desc, e.enDesc))}</span></button>`).join('')}</div>
      <p class="muted small">${tr('あとから「入口を変える」で選び直せます。文字の大きさやふりがなは「設定」で変えられます。', 'You can change this later. Text size, furigana and language are in Settings.')}<button class="link" data-act="settings">${tr('設定', 'Settings')}</button></p>
    </section>`;
  }
  function chooseEntry(k) {
    const e = ENTRIES[k];
    if (!e) return;
    prefs.entry = k;
    prefs.unlockAll = e.unlock;
    savePrefs();
    storageSet(LASTLV_KEY, String(e.lv));
    saveLast('hyakuwa', e.lv);
    // その難易度の、まだ読んでいない最初の話を開く
    const si = STORIES.findIndex(st => st.id === 'hyakuwa');
    if (si < 0) { renderHome(); return; }
    const st = STORIES[si];
    const p = getProg(st.id);
    const atLv = st.order.filter(k2 => st.pages[k2].level >= e.lv);
    const k3 = atLv.find(k2 => p.best[k2] === undefined);
    openPage(si, k3 !== undefined ? k3 : atLv[0]);
  }

  function openSettings() {
    const radio = (name, v, label) => `<label class="opt-line"><input type="radio" name="${name}" value="${v}" ${String(prefs[name]) === String(v) ? 'checked' : ''} data-pref="${name}"> ${label}</label>`;
    const check = (name, label, note) => `<label class="opt-line"><input type="checkbox" ${prefs[name] ? 'checked' : ''} data-pref="${name}"> ${label}${note ? `<span class="muted small">　${note}</span>` : ''}</label>`;
    openModal(`
      <h3>${tr('設定', 'Settings')}</h3>
      <fieldset><legend>${tr('画面の言葉', 'Language')}</legend>${radio('lang', 'ja', '日本語')}${radio('lang', 'en', 'English')}</fieldset>
      <fieldset><legend>${tr('ふりがな', 'Furigana (readings over kanji)')}</legend>${Object.entries(FURI).map(([k, l]) => radio('furi', k, tr(l[0], l[1]))).join('')}
        <p class="muted small">${tr('ふりがなは自動で付けているので、まれにまちがいがあります。伏字の答えには付きません。', 'Furigana are added automatically and may sometimes be wrong. They are never shown on the blanks.')}</p></fieldset>
      <fieldset><legend>${tr('本文の文字の大きさ', 'Text size')}</legend>${Object.entries(FONTS).map(([k, l]) => radio('font', k, tr(l[0], l[1]))).join('')}</fieldset>
      <fieldset><legend>${tr('遊び方', 'Play')}</legend>
        ${check('unlockAll', tr('難易度のロックを外す', 'Open all levels'), tr('どの難易度もすぐに遊べます', 'Play any level right away'))}
        ${check('pick', tr('Lv.3〜4 は書かずに候補から選ぶ', 'Lv.3–4: pick from choices instead of typing'), tr('スマホで書くのが大変なときに', 'Handy on phones or without a Japanese keyboard'))}
      </fieldset>
      <div class="row"><button class="primary" data-act="modal-close">${tr('閉じる', 'Close')}</button></div>`);
  }

  // 書かずに選ぶとき（Lv.3〜4）の、まちがいの候補。ほかの話の答えから、文字数の近いものを選ぶ
  let dummyPool = null;
  function autoDummies(b, siblings = []) {
    if (!dummyPool) {
      dummyPool = [];
      STORIES.forEach(st => st.pages.forEach(pg => {
        if (pg.level < 3 || pg.level > 4) return;
        parsePage(pg.text).blanks.forEach(x => { if (x.kind === 'word') dummyPool.push(x.answers[0]); });
      }));
      dummyPool = [...new Set(dummyPool)];
    }
    const ans = b.answers.map(norm);
    const len = [...b.answers[0]].length;
    const kanji = /[㐀-鿿々]/.test(b.answers[0]);
    const fit = dummyPool.filter(w => !ans.includes(norm(w)) && Math.abs([...w].length - len) <= 1 && /[㐀-鿿々]/.test(w) === kanji);
    const fromPage = shuffle(siblings.filter(x => x !== b && x.kind === 'word').map(x => x.answers[0]).filter(w => !ans.includes(norm(w)))).slice(0, 2);
    const rest = shuffle(fit.length >= 3 ? fit : dummyPool.filter(w => !ans.includes(norm(w))));
    return [...new Set([...fromPage, ...rest])].slice(0, 3);
  }

  // 目次で開いておく物語か（最後に開いた物語。なければ、ひとページ文庫）
  let last = null;
  const isLast = st => last ? last.id === st.id : st.id === 'hyakuwa';

  // 短編集の目次：難易度ごとにまとめる
  function renderCollection(st, si) {
    const p = getProg(st.id);
    const unread = firstUnread(st, p);
    const anyPlayed = Object.keys(p.best).length > 0;
    const lvs = levelsOf(st);
    const openLvs = lvs.filter(lv => levelOpen(st, p, lv));
    // 今やっている物語の、最後に読んだ話の難易度だけを開く。
    // まだどれも読んでいなければ、ひとページ文庫の、開いている中でいちばん上の難易度を開く
    const showLv = !isLast(st) ? null
      : last && openLvs.includes(last.lv) ? last.lv : openLvs[openLvs.length - 1];
    return `
      <section class="story">
        <h2>${esc(stTitle(st))}</h2>
        <p class="intro">${esc(stIntro(st))}</p>
        <div class="row">
          ${!anyPlayed ? `<button class="primary" data-act="open" data-s="${si}" data-p="${st.order[0]}">${tr('第1話から', 'Start')}</button>`
            : unread >= 0 ? `<button class="primary" data-act="open" data-s="${si}" data-p="${unread}">${tr(`つづきから（第${storyNo(st, unread)}話）`, `Continue (#${storyNo(st, unread)})`)}</button>` : ''}
          <button data-act="random" data-s="${si}">${tr('おまかせで1話', 'Random story')}</button>
          <span class="muted small">${tr('読んだ話', 'Read')} ${Object.keys(p.best).length} / ${st.pages.length}</span>
        </div>
        ${lvs.map(lv => {
          const open = levelOpen(st, p, lv);
          const idx = st.pages.map((pg, pi) => pg.level === lv ? pi : -1).filter(pi => pi >= 0);
          const done = idx.filter(pi => p.best[pi] !== undefined).length;
          const prevLv = lvs[lvs.indexOf(lv) - 1];
          return `<details class="lvgroup" ${lv === showLv ? 'open' : ''}>
            <summary>
              <span class="lv-badge lv${lv}">Lv.${lv}</span> <b>${esc(lvName(LEVELS[lv] || LEVELS[6]))}</b>
              <span class="muted small">${open ? `${done} / ${idx.length}${tr(' 話', '')}${done === idx.length ? ` <span class="badge-done">${tr('全話読了', 'All read')}</span>` : ''}` : tr(`Lv.${prevLv} を${UNLOCK_COUNT}話こなすと開きます`, `Finish ${UNLOCK_COUNT} stories at Lv.${prevLv} to open`)}</span>
            </summary>
            <ol class="toc">
              ${idx.map(pi => {
                const best = p.best[pi];
                return `<li><button class="toc-item" data-act="open" data-s="${si}" data-p="${pi}" ${open ? '' : 'disabled'}>
                  <span class="toc-no">${storyNo(st, pi)}</span>
                  <span class="toc-title">${open ? esc(st.pages[pi].title) : '？？？'}</span>
                  <span class="lv-badge lv${lv}">Lv.${lv}</span>
                  <span class="toc-star">${best === undefined ? '' : stars(best)}</span>
                </button></li>`;
              }).join('')}
            </ol>
          </details>`;
        }).join('')}
      </section>`;
  }

  // ---- ページ ----
  // opt.daily: 今日の一話として開く（その日の番号）　opt.story: 目次にない話（先生が作った問題）
  function openPage(si, pi, opt = {}) {
    const story = opt.story || STORIES[si];
    const page = story.pages[pi];
    if (story.id === 'hyakuwa' && opt.daily === undefined) storageSet(LASTLV_KEY, String(page.level));
    if (!story.made && opt.daily === undefined) saveLast(story.id, page.level);
    const { blanks, paras } = parsePage(page.text);
    // 設定で「Lv.3〜4 は書かずに選ぶ」にしているときは、言葉の伏字を選ぶ問題にする
    const pick = prefs.pick && (page.level === 3 || page.level === 4);
    const baseLv = LEVELS[page.level] || LEVELS[6];
    closeReader();
    closeEditor(false);
    const paraOf = [];
    paras.forEach((p, k) => p.parts.forEach(part => { if (part.t === 'blank') paraOf[part.i] = k; }));
    S = {
      si, pi, story, page, blanks, paras, paraOf, dialog: touchUI(),
      daily: opt.daily === undefined ? null : opt.daily,
      lv: pick ? { ...baseLv, mode: 'choice', desc: '候補から選びます（設定で「書かずに選ぶ」にしています）', enDesc: 'Pick from choices (turned on in Settings)' } : baseLv,
      pick,
      values: blanks.map(() => ''),
      hinted: blanks.map(() => false),
      choices: blanks.map(b => b.kind === 'word' ? shuffle([b.answers[0], ...(b.dummies.length ? b.dummies : pick || (story.made && baseLv.mode === 'choice') ? autoDummies(b, blanks) : [])]) : null),
      checked: false, raw: blanks.map(() => 0), yomi: blanks.map(() => ''), self: [], warned: false,
      form: blanks.map(() => false), // 言い方のゆれをそろえて○にしたか
      neg: blanks.map(() => false), // 打ち消しで意味が反対になっていそうか
      // Lv.4 からは答え合わせを3回まで。1・2回目は合っている伏字だけを開き（locked）、ほかは ×／△ の印だけ（missed）
      attempt: 0, locked: blanks.map(() => false), missed: blanks.map(() => 0),
      gotAt: blanks.map(() => 1), // 何回目の答え合わせで決まったか（点の割合に使う）
      great: blanks.map(() => false), // 良い表現で答えたか
      notes: notesOf(story, pi), // 読み解き（長編だけ）
    };
    setHash(S.daily !== null ? '#today' : story.made ? story.hash : pageHash(si, pi));
    renderPage();
    window.scrollTo(0, 0);
  }

  // keep: 同じページを描き直すとき、画面と本文の枠のスクロール位置をそのまま保つ
  function renderPage(keep) {
    const old = app.querySelector('.paper');
    const pos = keep && old ? { y: window.scrollY, left: old.scrollLeft, top: old.scrollTop } : null;
    const { story, page, pi, lv } = S;
    // 短編集は目次の並び順で1つ前の話と比べる（しまってある番号の順とはちがう）。今日の一話は並び順で読まないので出さない
    const prev = S.daily !== null ? null : story.collection ? story.pages[story.order[story.order.indexOf(pi) - 1]] : story.pages[pi - 1];
    const levelUp = prev && page.level > prev.level && !S.checked;
    app.innerHTML = `
      <nav class="bar">
        <button class="link" data-act="home">${tr('← 目次', '← Home')}</button>
        <span class="bar-title">${esc(stTitle(story))}</span>
        <span class="bar-page">${S.daily !== null ? tr(`今日の一話 #${dailyNoOf(S.daily)}`, `Today #${dailyNoOf(S.daily)}`) : story.made ? tr('先生の問題', 'Teacher’s puzzle') : story.collection ? tr(`第${storyNo(story, pi)}話`, `Story ${storyNo(story, pi)}`) : `${pi + 1} / ${story.pages.length}`}</span>
        ${dirSwitch()}
      </nav>
      ${levelUp ? `<div class="levelup">${tr('難易度アップ！', 'Level up!')}　<b>Lv.${page.level} ${esc(lvName(lv))}</b><br>${esc(lvDesc(lv))}</div>` : ''}
      <div class="lv"><span class="lv-badge lv${page.level}">Lv.${page.level}</span> <b>${esc(lvName(lv))}</b><span class="muted">${esc(lvDesc(lv))}</span>
        ${pi > 0 && !story.collection && !story.made ? `<button class="reread" data-act="reader-open">${tr('前のページを読み返す', 'Reread earlier pages')}</button>` : ''}
        ${kanjiLevel(page) ? `<span class="kanji-lv">${esc(kanjiLevel(page))}</span>` : ''}
        <button class="link small linkbtn" data-act="page-link">${tr('リンク・QR', 'Link / QR')}</button></div>
      <article class="paper">
        <h2>${esc(page.title)}</h2>
        ${parasForView().map(p => `<p class="${p.letter ? 'letter' : ''}">${p.parts.map(renderPart).join('')}</p>`).join('')}
      </article>
      ${page.credit ? `<p class="credit-line">${tr('出典：', 'Source: ')}${esc(page.credit)}</p>` : ''}
      ${scrollHint()}
      ${renderNotes()}
      ${renderHints()}
      ${renderFooter()}`;
    applyDir();
    if (pos) {
      const paper = app.querySelector('.paper');
      paper.scrollLeft = pos.left;
      paper.scrollTop = pos.top;
      window.scrollTo(0, pos.y);
      updateScrollHint();
    }
  }

  // ふりがなを付けるときは、ふりがな入りの本文で段落を組み直す（伏字は同じ順に並ぶ）
  function parasForView() {
    if (S.story.made || !furiOn(S.page)) return S.paras;
    if (!window.FURIGANA) { ensureFurigana(); return S.paras; }
    S.furiShown = true;
    const t = window.FURIGANA[S.page.title];
    return t ? parsePage(t).paras : S.paras;
  }
  function renderPart(part) {
    if (part.t === 'text') return echoHtml(part.v);
    const i = part.i, b = S.blanks[i];
    if (S.checked || S.locked[i]) return renderResult(i);
    if (S.dialog && !(b.kind === 'word' && S.lv.mode === 'choice')) return renderEditButton(i);
    if (b.kind === 'sentence' && isPhrase(b)) {
      return `<span class="blank ${missCls(i)}">${lead(i)}<input data-i="${i}" value="${esc(S.values[i])}" style="inline-size:8em" autocomplete="off" enterkeyhint="next"></span>`;
    }
    if (b.kind === 'sentence') {
      return `<span class="sent ${missCls(i)}">${lead(i)}<textarea data-i="${i}" rows="2" placeholder="${tr('ここに入る言葉や文を書く', 'Write what fits here')}">${esc(S.values[i])}</textarea></span>`;
    }
    if (S.lv.mode === 'choice') {
      const v = S.values[i];
      const len = Math.max(...S.choices[i].map(o => [...o].length));
      return `<button class="blank choice ${v ? 'filled' : ''} ${missCls(i)}" data-act="choose" data-i="${i}" style="inline-size:${len + (missed(i) ? 3.6 : 2.2)}em">${lead(i)}<span class="val">${v ? esc(v) : '？'}</span></button>`;
    }
    return `<span class="blank ${missCls(i)}">${lead(i)}<input data-i="${i}" value="${esc(S.values[i])}" placeholder="${placeholderOf(i)}" style="inline-size:${fieldWidth(i)}em" autocomplete="off" enterkeyhint="next"></span>`;
  }

  // 書く伏字の頭（番号と、前の答え合わせで外れていたときの ×／△）
  const missed = i => S.attempt > 0 && !S.locked[i];
  const missCls = i => missed(i) ? 'missed' : '';
  function lead(i) {
    const mark = !missed(i) ? '' : S.missed[i] > 0
      ? `<span class="miss part" title="${tr('おしい', 'Close')}">△</span>`
      : `<span class="miss" title="${tr('ちがう', 'Not right')}">×</span>`;
    return `<span class="num">${num(i)}</span>${mark}`;
  }
  const maxTries = () => (S.page.level >= 4 ? 3 : 1);

  // 書く伏字の幅（em）と、空のときに見せる字（Lv.3 は文字数の □）
  function fieldWidth(i) {
    const b = S.blanks[i];
    if (b.kind === 'sentence') return 8;
    return S.lv.lengthHint ? [...b.answers[0]].length + 1.4 : 5.5;
  }
  function placeholderOf(i) {
    const b = S.blanks[i];
    return b.kind === 'word' && S.lv.lengthHint ? '□'.repeat([...b.answers[0]].length) : '';
  }

  // スマホ用：書く伏字は押すと入力窓が開くボタンにする（本文の中では文字を打たない）
  function editButtonInner(i) {
    const v = S.values[i];
    if (v) return esc(v);
    const b = S.blanks[i];
    if (b.kind === 'sentence' && !isPhrase(b)) return `<span class="ph">${tr('押して書く', 'Tap to write')}</span>`;
    return `<span class="ph">${placeholderOf(i) || '　'}</span>`;
  }
  function renderEditButton(i) {
    const b = S.blanks[i];
    if (b.kind === 'sentence' && !isPhrase(b)) {
      return `<span class="sent ${missCls(i)}">${lead(i)}<button class="sentbtn" data-act="edit" data-i="${i}">${editButtonInner(i)}</button></span>`;
    }
    return `<span class="blank ${missCls(i)}">${lead(i)}<button class="editbtn" data-act="edit" data-i="${i}" style="inline-size:${fieldWidth(i)}em">${editButtonInner(i)}</button></span>`;
  }

  // 短い句は文中に入れ、長い文は段落として書かせる
  const isPhrase = b => [...b.model].length <= 12;

  function hintText(b) {
    return b.kind === 'word' ? [...b.answers[0]][0] : [...b.model].slice(0, 3).join('');
  }

  function renderHints() {
    if (S.checked || S.lv.mode === 'choice') return '';
    return `<div class="hints">
      <span class="muted">${tr('ヒント（最初の文字。使った伏字は半分の点）', 'Hint (first character, halves the points)')}</span>
      <div class="row">${S.blanks.map((b, i) => S.locked[i] ? '' : S.hinted[i]
        ? `<span class="hint-open">${num(i)} ${esc(hintText(b))}…</span>`
        : `<button class="chip" data-act="hint" data-i="${i}">${num(i)}</button>`).join('')}</div>
    </div>`;
  }

  // 良い表現なら1.5点。2回目で合えば半分、3回目は4分の1。ヒントを使えばさらに半分
  const GREAT_POINT = 1.5;
  const GREAT_WORDS = ['素晴らしい！', '見事な表現！', '味わい深い！', 'うまい！', 'きらりと光る！'];
  const GREAT_WORDS_EN = ['Brilliant!', 'Beautifully put!', 'Expressive!', 'Nice word!', 'Sparkling!'];
  const greatBadge = i => S.great[i] ? `<span class="great">${tr(GREAT_WORDS, GREAT_WORDS_EN)[i % GREAT_WORDS.length]}</span>` : '';
  const TRY_RATE = [1, 0.5, 0.25];
  const tryRate = i => TRY_RATE[Math.min(S.gotAt[i], TRY_RATE.length) - 1];
  function scoreOf(i) {
    const s = (S.self[i] ? 1 : S.great[i] ? GREAT_POINT : S.raw[i]) * tryRate(i);
    return S.hinted[i] ? s * 0.5 : s;
  }
  function pageRatio() {
    if (!S.blanks.length) return 1;
    return S.blanks.reduce((a, _, i) => a + scoreOf(i), 0) / S.blanks.length;
  }

  function renderFooter() {
    if (!S.checked) {
      const warn = S.warned ? `<p class="warn">${tr('まだ空いている伏字があります。もう一度押すと、このまま答え合わせします。', 'Some blanks are still empty. Press again to check anyway.')}</p>` : '';
      const tries = maxTries();
      if (S.attempt === 0) {
        return `<div class="actions">
          ${warn}
          <button class="primary big" data-act="check">${tr('答え合わせ', 'Check answers')}</button>
          ${tries > 1 ? `<p class="muted small tries-note">${tr(`答え合わせは${tries}回まで。${tries - 1}回目までは、合っている伏字だけが開きます。<br>2回目で合うと半分、3回目で合うと4分の1の点です。`, `Up to ${tries} tries. Until the last one, only correct blanks are revealed.<br>Correct on the 2nd try: half points; 3rd try: a quarter.`)}</p>` : ''}
        </div>`;
      }
      const okN = S.locked.filter(Boolean).length;
      const left = tries - S.attempt;
      return `<div class="actions retry">
        <p class="retry-msg">${tr(`合っている伏字だけを開きました（${okN} / ${S.blanks.length}）。<br>× と △ のところを直して、もう一度答え合わせできます。`, `Correct blanks are revealed (${okN} / ${S.blanks.length}).<br>Fix the × and △ ones and check again.`)}</p>
        ${warn}
        <button class="primary big" data-act="check">${tr(`答え合わせ（${S.attempt + 1}回目）`, `Check (try ${S.attempt + 1})`)}</button>
        <p class="muted small tries-note">${left === 1 ? tr('次がさいごです。答えがすべて出ます。', 'Last try. All answers will be shown.') : tr(`あと${left}回`, `${left} tries left`)}</p>
        <button class="link" data-act="reveal">${tr('答えを見る', 'Show answers')}</button>
      </div>`;
    }
    const got = S.blanks.reduce((a, _, i) => a + scoreOf(i), 0);
    const last = S.pi === S.story.pages.length - 1;
    const r = pageRatio();
    const greatN = S.great.filter(Boolean).length;
    const msg = greatN ? tr(`素晴らしい！ 良い表現が${greatN}つありました。`, `Brilliant! ${greatN} especially good expression(s).`)
      : r >= 0.9 ? tr('おみごと！ よく読めています。', 'Excellent reading!') : r >= 0.6 ? tr('いい調子です。', 'Nice work.') : tr('前後の文をもう一度読んでみましょう。', 'Try reading the sentences around each blank again.');
    return `<div class="score">
      <div class="score-star">${stars(r)}</div>
      <div class="score-num">${fmt(got)} / ${S.blanks.length}${tr(' 点', ' points')}</div>
      <p class="${greatN ? 'great-msg' : ''}">${msg}</p>
      ${renderMoreGoods()}
      ${S.daily !== null ? renderShare(S.daily) : ''}
      <div class="row center">
        <button data-act="retry">${tr('もう一度', 'Try again')}</button>
        <button class="primary" data-act="next">${nextLabel(last)}</button>
      </div>
    </div>`;
  }
  // まだ使っていない良い表現を、答え合わせのあとで見せる
  function goodsToShow(b) {
    const kanji = b.goods.filter(g => !isKana(norm(g)));
    const kana = b.goods.filter(g => isKana(norm(g)) && !(Yomi && kanji.some(k => Yomi.canRead(norm(k), norm(g)))));
    return [...kanji, ...kana].map(g => b.kind === 'word' ? g : g + '…');
  }
  function renderMoreGoods() {
    const rows = S.blanks.map((b, i) => S.great[i] || !b.goods.length ? '' : `<li><span class="num">${num(i)}</span>${esc(goodsToShow(b).join('、'))}</li>`).join('');
    return rows ? `<details class="more-goods"><summary>${tr('こんな表現だと点が上がります', 'Expressions that earn bonus points')}</summary><ul>${rows}</ul></details>` : '';
  }
  function nextLabel(last) {
    if (S.daily !== null || S.story.made) return tr('目次へ', 'Home');
    if (S.story.collection) {
      if (nextOpen(S.story, S.pi) < 0) return tr('目次へ', 'Home');
      return dir === 'v' ? tr('← 次の話へ', '← Next story') : tr('次の話へ →', 'Next story →');
    }
    if (last) return tr('おわりへ', 'Finish');
    return dir === 'v' ? tr('← 次のページへ', '← Next page') : tr('次のページへ →', 'Next page →');
  }
  const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

  function renderResult(i) {
    const b = S.blanks[i];
    const v = S.values[i].trim();
    const ok = S.raw[i] === 1 || S.self[i];
    const hintNote = (S.hinted[i] ? `<span class="muted small">${tr('（ヒント）', ' (hint)')}</span>` : '')
      + (S.gotAt[i] > 1 && (ok || S.raw[i] > 0) ? `<span class="muted small">${tr(`（${S.gotAt[i]}回目）`, ` (try ${S.gotAt[i]})`)}</span>` : '');
    if (b.kind === 'word') {
      const yomiNote = (S.yomi[i] && !S.self[i] ? `<span class="muted small">${tr('（読みが同じ：', ' (same reading: ')}${esc(S.yomi[i])}${tr('）', ')')}</span>` : '')
        + (S.form[i] && !S.self[i] ? `<span class="muted small">${tr('（言い方のちがいも○：', ' (form accepted: ')}${esc(b.answers[0])}${tr('）', ')')}</span>` : '');
      if (ok) return `<mark class="ok ${S.great[i] ? 'is-great' : ''}"><span class="num">${num(i)}</span>${esc(v)}${greatBadge(i)}${hintNote}${yomiNote}</mark>`;
      return `<span class="ng"><span class="num">${num(i)}</span><s>${v ? esc(v) : tr('空欄', 'blank')}</s><b>${esc(b.answers[0])}</b></span>`;
    }
    const mark = ok ? '○' : S.raw[i] > 0 ? '△' : '×';
    const cls = ok ? 'ok' : S.raw[i] > 0 ? 'part' : 'bad';
    const selfBtn = !ok && v ? `<button class="chip" data-act="self" data-i="${i}">${tr('この答えでも合っている', 'My answer is also right')}</button>` : '';
    const same = norm(v) === norm(b.model);
    const negNote = S.neg[i] && !ok ? `<span class="muted small neg-note">${tr('（打ち消しになっていて、意味が反対かもしれません）', ' (negated: the meaning may be the opposite)')}</span>` : '';
    if (isPhrase(b)) {
      return `<span class="phr-res ${cls}"><span class="num">${num(i)}</span><span class="mark">${mark}</span>${v ? esc(v) : tr('（空欄）', '(blank)')}${greatBadge(i)}${hintNote}${negNote}${S.self[i] ? `<span class="muted small">${tr('（自分で○）', '(marked right by you)')}</span>` : ''}${same ? '' : `<span class="model">${tr('見本：', 'Model: ')}${esc(b.model)}</span>`}</span>${selfBtn}`;
    }
    return `<span class="sent-res ${cls}">
      <span class="sent-head"><span class="num">${num(i)}</span><span class="mark">${mark}</span>${greatBadge(i)}${hintNote}${negNote}${S.self[i] ? `<span class="muted small">${tr('（自分で○にした）', '(marked right by you)')}</span>` : ''}</span>
      <span class="yours">${v ? esc(v) : tr('（空欄）', '(blank)')}</span>
      ${same ? '' : `<span class="model">${tr('見本：', 'Model: ')}${esc(b.model)}</span>`}
      ${selfBtn}
    </span>`;
  }

  // reveal: 「答えを見る」。回数が残っていても、ここで答えをすべて出す
  function check(reveal) {
    closeEditor();
    const open = S.blanks.map((_, i) => i).filter(i => !S.locked[i]);
    const empty = open.some(i => !S.values[i].trim());
    if (!reveal && empty && !S.warned) { S.warned = true; renderPage(true); focusFirstEmpty(); return; }
    for (const i of open) {
      const b = S.blanks[i];
      const r = b.kind === 'word' ? judgeWord(b, S.values[i]) : judgeSentence(b, S.values[i]);
      S.raw[i] = r.score;
      S.yomi[i] = r.yomi || '';
      S.great[i] = !!r.great;
      S.form[i] = !!r.form;
      S.neg[i] = !!r.neg && r.score < 1;
      S.gotAt[i] = Math.min(S.attempt + 1, maxTries());
      if (r.score === 1) S.locked[i] = true; else S.missed[i] = r.score;
    }
    if (!reveal) S.attempt++;
    S.warned = false;
    const remaining = S.locked.some(x => !x);
    if (!reveal && remaining && S.attempt < maxTries()) {
      renderPage(true);
      return;
    }
    S.self = S.blanks.map(() => false);
    S.checked = true;
    record();
    if (S.daily !== null) saveDaily();
    renderPage();
    document.querySelector('.paper').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function record() {
    if (S.story.made) return; // 先生が作った問題は記録しない
    const p = getProg(S.story.id);
    const r = pageRatio();
    p.best[S.pi] = Math.max(p.best[S.pi] || 0, r);
    p.reached = Math.max(p.reached, Math.min(S.pi + 1, S.story.pages.length - 1));
    if (S.pi === S.story.pages.length - 1) p.done = true;
    setProg(S.story.id, p);
    saveKinds();
    if (!persisted) askPersist();
  }

  function focusFirstEmpty() {
    const i = S.values.findIndex(v => !v.trim());
    const el = app.querySelector(`[data-i="${i}"]`);
    if (el) el.focus();
  }

  // ---- 選択肢のシート ----
  let sheetReturnY = null; // 伏字が枠に隠れないように画面をずらしたとき、閉じたら戻る位置
  function openSheet(i) {
    sheet.innerHTML = `<div class="sheet-inner">
      <div class="sheet-head"><span>${tr(`${num(i)} に入る言葉は？`, `Which word fits ${num(i)}?`)}</span><button class="link" data-act="close">${tr('閉じる', 'Close')}</button></div>
      <div class="opts">${S.choices[i].map(o => `<button class="opt ${S.values[i] === o ? 'sel' : ''}" data-act="pick" data-i="${i}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    </div>`;
    sheet.hidden = false;
    app.querySelectorAll('.choice').forEach(el => el.classList.toggle('active', el.dataset.i === String(i)));
    const target = app.querySelector(`.choice[data-i="${i}"]`);
    if (target) {
      const r = target.getBoundingClientRect();
      const limit = window.innerHeight - sheet.offsetHeight - 16;
      if (r.bottom > limit) {
        if (sheetReturnY === null) sheetReturnY = window.scrollY;
        window.scrollBy(0, r.bottom - limit);
      }
    }
  }
  function closeSheet(restore) {
    const wasOpen = !sheet.hidden;
    sheet.hidden = true;
    sheet.innerHTML = '';
    app.querySelectorAll('.choice.active').forEach(el => el.classList.remove('active'));
    if (restore && wasOpen && sheetReturnY !== null) window.scrollTo(0, sheetReturnY);
    sheetReturnY = null;
  }

  // ---- 入力窓（スマホ用） ----
  // キーボードは下から出るので、窓は画面の上に出す。本文は描き直さず、ページの位置も動かさない
  let edAt = -1;
  let edReturnY = null;
  const writable = () => S.blanks.map((_, k) => k).filter(k => !S.locked[k] && !(S.blanks[k].kind === 'word' && S.lv.mode === 'choice'));

  function renderContext(i) {
    const p = S.paras[S.paraOf[i]];
    return p.parts.map(part => {
      if (part.t === 'text') return esc(part.v);
      if (part.i === i) return `<mark class="ctx-target">${esc(S.values[i]) || num(i)}</mark>`;
      return `<span class="ctx-other">${esc(S.values[part.i]) || num(part.i)}</span>`;
    }).join('');
  }

  function openEditor(i) {
    if (!S || S.checked || S.locked[i]) return;
    closeSheet();
    if (edReturnY === null) edReturnY = window.scrollY;
    edAt = i;
    const b = S.blanks[i];
    const multi = b.kind === 'sentence' && !isPhrase(b);
    const list = writable();
    const k = list.indexOf(i);
    const prev = list[k - 1], next = list[k + 1];
    const prevBtn = `<button data-act="ed-go" data-i="${prev}" ${prev === undefined ? 'disabled' : ''}>${dir === 'v' ? tr('前の伏字 →', 'Previous →') : tr('← 前の伏字', '← Previous')}</button>`;
    const nextBtn = next === undefined
      ? `<button class="primary" data-act="ed-close">${tr('決定', 'Done')}</button>`
      : `<button class="primary" data-act="ed-go" data-i="${next}">${dir === 'v' ? tr('← 次の伏字', '← Next') : tr('次の伏字 →', 'Next →')}</button>`;
    const what = b.kind === 'word' ? tr('言葉', 'word') : multi ? tr('文', 'sentence') : tr('言葉のかたまり', 'phrase');
    const label = tr(`${num(i)} に入る${what}`, `${num(i)} Write the ${what}`);
    editor.innerHTML = `<div class="ed-panel" role="dialog" aria-label="${label}">
      <div class="ed-head"><span>${label}</span><button class="link" data-act="ed-close">${tr('閉じる', 'Close')}</button></div>
      <div class="ed-ctx">${renderContext(i)}</div>
      ${S.hinted[i] ? `<div class="ed-hint">${tr('ヒント：最初は', 'Hint: starts with ')}「${esc(hintText(b))}」</div>` : ''}
      ${multi
        ? `<textarea id="ed-input" rows="3" placeholder="${tr('ここに入る文を書く', 'Write the sentence that fits here')}">${esc(S.values[i])}</textarea>`
        : `<input id="ed-input" value="${esc(S.values[i])}" placeholder="${placeholderOf(i)}" autocomplete="off" enterkeyhint="${next === undefined ? 'done' : 'next'}">`}
      <div class="row center ed-nav">${dir === 'v' ? nextBtn + prevBtn : prevBtn + nextBtn}</div>
    </div>`;
    editor.hidden = false;
    document.body.classList.add('editing');
    app.querySelectorAll('[data-act="edit"]').forEach(el => el.classList.toggle('active', el.dataset.i === String(i)));
    placeEditor();
    // 前後の文の枠は、伏字のところが見えるまでスクロールしておく
    const ctx = editor.querySelector('.ed-ctx');
    const mark = ctx.querySelector('.ctx-target');
    ctx.scrollTop = Math.max(0, mark.offsetTop - ctx.offsetTop - ctx.clientHeight / 3);
    const inp = editor.querySelector('#ed-input');
    inp.focus({ preventScroll: true });
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }

  function closeEditor(restore = true) {
    if (!editor || editor.hidden) return;
    editor.hidden = true;
    editor.innerHTML = '';
    document.body.classList.remove('editing');
    app.querySelectorAll('[data-act="edit"].active').forEach(el => el.classList.remove('active'));
    if (restore && edReturnY !== null) window.scrollTo(0, edReturnY);
    edReturnY = null;
    edAt = -1;
  }

  // キーボードが出て見えている範囲が動いても、窓をその上端に合わせる
  function placeEditor() {
    if (!editor || editor.hidden) return;
    const vv = window.visualViewport;
    editor.style.top = vv ? `${vv.offsetTop}px` : '0px';
    editor.style.height = vv ? `${vv.height}px` : '100%';
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', placeEditor);
    window.visualViewport.addEventListener('scroll', placeEditor);
  }

  function editorInput(v) {
    if (edAt < 0) return;
    S.values[edAt] = v;
    const btn = app.querySelector(`[data-act="edit"][data-i="${edAt}"]`);
    if (btn) btn.innerHTML = editButtonInner(edAt);
    const mark = editor.querySelector('.ctx-target');
    if (mark) mark.textContent = v || num(edAt);
  }

  // ---- 読み返し ----
  // 解いているページの答えはそのまま残し、それより前のページだけを重ねて見せる
  function openReader(at) {
    if (!S || at < 0 || at >= S.pi) return;
    closeSheet();
    const pg = S.story.pages[at];
    // 縦書きは右から左へ読み進むので、「次」を左・「前」を右に置く
    const prevBtn = `<button data-act="reader-go" data-p="${at - 1}" ${at === 0 ? 'disabled' : ''}>${dir === 'v' ? tr('前のページ →', 'Previous →') : tr('← 前のページ', '← Previous')}</button>`;
    const nextBtn = `<button data-act="reader-go" data-p="${at + 1}" ${at + 1 >= S.pi ? 'disabled' : ''}>${dir === 'v' ? tr('← 次のページ', '← Next') : tr('次のページ →', 'Next →')}</button>`;
    reader.innerHTML = `<div class="reader-inner">
      <div class="reader-bar">
        <span class="reader-title">${tr('読み返し', 'Reread')}　<span class="muted">${tr(`${at + 1}ページ目`, `page ${at + 1}`)}</span></span>
        <button class="primary" data-act="reader-close">${tr(`${S.pi + 1}ページ目に戻る`, `Back to page ${S.pi + 1}`)}</button>
      </div>
      <p class="muted small reader-note">${tr('伏字には正解を入れてあります（色のついた部分）。', 'The blanks are filled in with the answers (the colored parts).')}</p>
      <article class="paper">${filledPage(pg)}</article>
      ${scrollHint()}
      <div class="row center reader-nav">${dir === 'v' ? nextBtn + prevBtn : prevBtn + nextBtn}</div>
    </div>`;
    reader.hidden = false;
    reader.scrollTop = 0;
    document.body.classList.add('reading');
    updateScrollHint();
  }
  function closeReader() {
    if (!reader || reader.hidden) return;
    reader.hidden = true;
    reader.innerHTML = '';
    document.body.classList.remove('reading');
  }

  // ---- おわり ----
  function renderEnd(si) {
    S = null;
    const st = STORIES[si];
    const p = getProg(st.id);
    const ratios = st.pages.map((_, pi) => p.best[pi] || 0);
    const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    app.innerHTML = `
      <nav class="bar"><button class="link" data-act="home">${tr('← 目次', '← Home')}</button><span class="bar-title">${esc(st.title)}</span><span class="bar-page">${tr('おわり', 'The end')}</span>${dirSwitch()}</nav>
      <div class="end">
        <h2>${tr('読了', 'Finished')}</h2>
        <div class="score-star">${stars(avg)}</div>
        <p>${tr('全ページの最高記録の平均：', 'Average of your best scores: ')}<b>${Math.round(avg * 100)}${tr('点', ' / 100')}</b></p>
        <div class="row center">
          <button class="primary" data-act="fulltext" data-s="${si}">${tr('伏字なしで通して読む', 'Read the whole story without blanks')}</button>
          <button data-act="home">${tr('目次へ', 'Home')}</button>
        </div>
      </div>`;
    applyDir();
    window.scrollTo(0, 0);
  }

  function filledPage(pg) {
    const { blanks, paras } = parsePage(pg.text);
    const fill = part => part.t === 'text' ? esc(part.v)
      : `<span class="filled-in">${esc(blanks[part.i].kind === 'word' ? blanks[part.i].answers[0] : blanks[part.i].model)}</span>`;
    return `<h2>${esc(pg.title)}</h2>${paras.map(p => `<p class="${p.letter ? 'letter' : ''}">${p.parts.map(fill).join('')}</p>`).join('')}`;
  }

  function renderFull(si) {
    S = null;
    const st = STORIES[si];
    const body = st.pages.map(filledPage).join('<hr>');
    app.innerHTML = `
      <nav class="bar"><button class="link" data-act="home">${tr('← 目次', '← Home')}</button><span class="bar-title">${esc(st.title)}</span><span class="bar-page">${tr('全文', 'Full text')}</span>${dirSwitch()}</nav>
      <article class="paper">${body}</article>
      ${scrollHint()}
      <div class="actions"><button data-act="home">${tr('目次へ', 'Home')}</button></div>`;
    applyDir();
    window.scrollTo(0, 0);
  }

  // ---- 操作 ----
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (!sheet.hidden && !e.target.closest('.sheet')) closeSheet(true);
      if (e.target === editor) closeEditor(); // 窓の外（うす暗いところ）を押したら閉じる
      if (e.target === modal) closeModal();
      return;
    }
    const act = el.dataset.act;
    const i = Number(el.dataset.i);
    switch (act) {
      case 'home': renderHome(); break;
      case 'dir':
        dir = el.dataset.v;
        try { localStorage.setItem(DIR_KEY, dir); } catch (err) { /* 保存できなくても切り替えはできる */ }
        if (S) renderPage(); else applyDir(); // ページはボタンの矢印も向きに合わせて描き直す
        break;
      case 'open': openPage(Number(el.dataset.s), Number(el.dataset.p)); break;
      case 'choose': openSheet(i); break;
      case 'pick': {
        S.values[i] = el.dataset.v;
        const btn = app.querySelector(`.choice[data-i="${i}"]`);
        if (btn) {
          btn.classList.add('filled');
          btn.querySelector('.val').textContent = el.dataset.v;
        }
        closeSheet(true);
        break;
      }
      case 'close': closeSheet(true); break;
      case 'edit': openEditor(i); break;
      case 'ed-go': openEditor(i); break;
      case 'ed-close': closeEditor(); break;
      case 'reader-open': openReader(S.pi - 1); break;
      case 'reader-go': openReader(Number(el.dataset.p)); break;
      case 'reader-close': closeReader(); break;
      case 'hint': S.hinted[i] = true; renderPage(true); break;
      case 'check': check(); break;
      case 'reveal': check(true); break;
      case 'self': S.self[i] = true; record(); renderPage(true); break;
      case 'echo': lightEcho(i); break;
      case 'retry': openPage(S.si, S.pi, { daily: S.daily === null ? undefined : S.daily, story: S.story.made ? S.story : undefined }); break;
      case 'next':
        if (S.daily !== null || S.story.made) renderHome();
        else if (S.story.collection) {
          const k = nextOpen(S.story, S.pi);
          if (k >= 0) openPage(S.si, k); else renderHome();
        } else if (S.pi < S.story.pages.length - 1) openPage(S.si, S.pi + 1);
        else renderEnd(S.si);
        break;
      case 'random': {
        const si = Number(el.dataset.s);
        const st = STORIES[si];
        const p = getProg(st.id);
        const open = st.pages.map((_, k) => k).filter(k => isOpen(st, p, k));
        const fresh = open.filter(k => p.best[k] === undefined);
        const pool = fresh.length ? fresh : open;
        openPage(si, pool[Math.floor(Math.random() * pool.length)]);
        break;
      }
      case 'fulltext': renderFull(Number(el.dataset.s)); break;
      case 'reset':
        if (confirm(tr('すべての記録を消しますか？\n（読んだ話と点数・読みの地図・今日の一話の結果と連続日数。設定は残ります。元には戻せません）',
          'Delete all your progress?\n(Stories read, scores, reading map, daily results and streak. Settings are kept. This cannot be undone.)'))) {
          saveAll({});
          [KINDS_KEY, DAILY_KEY, LAST_KEY, LASTLV_KEY].forEach(storageRemove);
          renderHome();
        }
        break;
      case 'export': openExport(); break;
      case 'import': openImport(); break;
      case 'copy-code': copyCode(); break;
      case 'save-code': saveCodeFile(); break;
      case 'do-import': doImport(); break;
      case 'modal-close': closeModal(); break;
      case 'entry': chooseEntry(el.dataset.v); break;
      case 'entry-change': prefs.entry = ''; savePrefs(); renderHome(); break;
      case 'settings': openSettings(); break;
      case 'daily': openDaily(); break;
      case 'daily-share': openModal(`<h3>${tr('今日の一話の結果', 'Today’s result')}</h3>${renderShare(today())}<div class="row"><button data-act="modal-close">${tr('閉じる', 'Close')}</button></div>`); break;
      case 'share-copy': copyFrom('share-text', 'share-msg', tr('コピーしました。SNS などに貼って共有してください。', 'Copied. Paste it anywhere to share.')); break;
      case 'share': {
        const box = document.getElementById('share-text');
        if (box && navigator.share) navigator.share({ text: box.value }).catch(() => { /* 取りやめたときは何もしない */ });
        break;
      }
      case 'page-link':
        openLinkModal(S.story.made ? S.story.url : pageUrl(S.daily !== null ? pageHash(S.si, S.pi) : pageHash(S.si, S.pi)), tr(`「${S.page.title}」のリンク`, `Link to “${S.page.title}”`));
        break;
      case 'link-copy': copyFrom('link-text', 'link-msg', tr('コピーしました。', 'Copied.')); break;
      case 'make': renderMake(); break;
      case 'make-auto': {
        const box = document.getElementById('make-text');
        if (!box) break;
        box.value = window.AutoBlank.apply(plainOf(box.value));
        makeDraft();
        updateMakeCount();
        setMsg('make-msg', tr('伏字を入れました。[ ] を足したり外したりして直せます。', 'Blanks added. Add or remove [ ] to adjust them.'));
        break;
      }
      case 'make-clear': {
        const box = document.getElementById('make-text');
        if (!box) break;
        box.value = plainOf(box.value);
        makeDraft();
        updateMakeCount();
        break;
      }
      case 'make-try': makeAction('try'); break;
      case 'make-link': makeAction('link'); break;
    }
  });

  // 設定の窓：変えたらすぐ保存して反映する
  document.addEventListener('change', e => {
    if (e.target.name === 'make-mode') { makeDraft(); return; }
    const k = e.target.dataset && e.target.dataset.pref;
    if (!k) return;
    prefs[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    savePrefs();
    applyDir();
    if (k === 'lang') document.documentElement.lang = prefs.lang;
    if (S) renderPage(true); else renderHome();
    if (k === 'lang' || k === 'furi') openSettings(); // 窓の言葉も描き直す
  });

  // ---- 書き出し・読み込みの窓 ----
  const modal = document.getElementById('modal');
  function lastExportNote() {
    const at = storageGet(EXPORTED_KEY);
    if (!at) return tr('まだ記録を書き出していません。ホーム画面のアイコンを入れ替える前や、端末を替える前に書き出しておくと安心です。', 'You have not exported your progress yet. Export it before you replace the home screen icon or change devices.');
    const d = new Date(at);
    return tr(`最後に記録を書き出した日：${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, `Last export: ${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
  }
  function openModal(html) {
    closeSheet();
    modal.innerHTML = `<div class="modal-panel" role="dialog">${html}</div>`;
    modal.hidden = false;
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.innerHTML = '';
  }
  function setMsg(id, text, bad) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('bad', !!bad);
  }
  function markExported() {
    storageSet(EXPORTED_KEY, new Date().toISOString());
    if (!S) renderHome();
  }

  function openExport() {
    const code = exportCode();
    const n = countPlayed(loadAll());
    openModal(`
      <h3>${tr('記録を書き出す', 'Export progress')}</h3>
      <p>${tr(`下の文字列が、いまの記録（${n}ページ・話ぶん）です。メモなどに貼るか、ファイルに保存して取っておいてください。<br>
      新しいアイコンや別の端末で「記録を読み込む」に入れると、元に戻せます。`, `The text below is your progress (${n} pages/stories). Paste it into a note or save it as a file.<br>
      To restore it, use “Import progress” on the new icon or device.`)}</p>
      <textarea class="code" id="export-code" readonly rows="4">${esc(code)}</textarea>
      <div class="row">
        <button class="primary" data-act="copy-code">${tr('コピー', 'Copy')}</button>
        <button data-act="save-code">${tr('ファイルに保存', 'Save as a file')}</button>
        <button data-act="modal-close">${tr('閉じる', 'Close')}</button>
      </div>
      <p class="modal-msg" id="export-msg"></p>
      <p class="muted small">${persisted ? tr('このブラウザには「記録を消さないで」とお願いしてあります。', 'This browser has been asked not to delete your progress.') : tr('ブラウザによっては、空き容量が少ないときなどに記録が消えることがあります。ときどき書き出しておくと安心です。', 'Some browsers may delete saved data, for example when storage runs low. Export from time to time to be safe.')}</p>`);
  }
  async function copyCode() {
    if (await copyFrom('export-code', 'export-msg', tr('コピーしました。メモなどに貼って取っておいてください。', 'Copied. Paste it into a note and keep it safe.'))) markExported();
  }
  function saveCodeFile() {
    const box = document.getElementById('export-code');
    if (!box) return;
    const d = new Date();
    const name = `fuseji-kiroku-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`;
    const url = URL.createObjectURL(new Blob([box.value], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('export-msg', tr(`「${name}」として保存しました。`, `Saved as “${name}”.`));
    markExported();
  }

  function openImport() {
    openModal(`
      <h3>${tr('記録を読み込む', 'Import progress')}</h3>
      <p>${tr(`書き出した記録の文字列を貼るか、保存したファイルを選んでください。<br>
      いまの記録と合わせて、どこまで進んだかと点数は<b>高いほう</b>を残します（いまの記録は消えません）。`, `Paste the exported text, or choose the saved file.<br>
      It is merged with your current progress, and the <b>higher</b> scores are kept (nothing is lost).`)}</p>
      <textarea class="code" id="import-code" rows="4" placeholder="FUSEJI1:……"></textarea>
      <div class="row">
        <label class="filebtn">${tr('ファイルを選ぶ', 'Choose a file')}<input type="file" id="import-file" accept=".txt,text/plain" hidden></label>
        <button class="primary" data-act="do-import">${tr('読み込む', 'Import')}</button>
        <button data-act="modal-close">${tr('閉じる', 'Close')}</button>
      </div>
      <p class="modal-msg" id="import-msg"></p>`);
    document.getElementById('import-file').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      document.getElementById('import-code').value = await f.text();
      setMsg('import-msg', tr(`「${f.name}」を開きました。「読み込む」を押してください。`, `Opened “${f.name}”. Now press “Import”.`));
    });
  }
  function doImport() {
    const box = document.getElementById('import-code');
    const d = parseCode(box && box.value);
    if (!d) {
      setMsg('import-msg', tr('記録として読めませんでした。「FUSEJI1:」から始まる文字列を、最後までそのまま貼ってください。', 'This could not be read. Paste the whole text, starting with “FUSEJI1:”.'), true);
      return;
    }
    const before = countPlayed(loadAll());
    const merged = mergeProgress(loadAll(), d.progress);
    saveAll(merged);
    storageSet(KINDS_KEY, JSON.stringify(mergeKinds(loadKinds(), d.kinds)));
    storageSet(DAILY_KEY, JSON.stringify(mergeDaily(loadDaily(), d.daily)));
    if (d.dir === 'v' || d.dir === 'h') {
      dir = d.dir;
      storageSet(DIR_KEY, dir);
    }
    askPersist();
    renderHome();
    const after = countPlayed(merged);
    setMsg('import-msg', tr(`読み込みました。記録のあるページ・話：${before} → ${after}`, `Imported. Pages/stories with a record: ${before} → ${after}`));
  }

  document.addEventListener('input', e => {
    if (e.target.id === 'make-text' || e.target.id === 'make-title') { makeDraft(); updateMakeCount(); return; }
    if (!S || S.checked) return;
    if (e.target.id === 'ed-input') { editorInput(e.target.value); return; }
    const i = e.target.dataset && e.target.dataset.i;
    if (i !== undefined && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) S.values[Number(i)] = e.target.value;
  });

  // 漢字の変換を決める Enter か。Safari は isComposing を立てずに、キーの番号 229 だけで知らせることがある
  const composing = e => e.isComposing || e.keyCode === 229;
  // Enter で次の伏字へ（文の欄は Ctrl+Enter）
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeModal(); closeSheet(true); closeEditor(); closeReader(); return; }
    // 入力窓：Enter で次の伏字へ（最後なら閉じる）。文の欄は改行のまま
    if (e.key === 'Enter' && !composing(e) && e.target.id === 'ed-input' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      const list = writable();
      const next = list[list.indexOf(edAt) + 1];
      if (next === undefined) closeEditor(); else openEditor(next);
      return;
    }
    if (e.key !== 'Enter' || composing(e) || !S || S.checked) return;
    const t = e.target;
    if (t.tagName === 'TEXTAREA' && !(e.ctrlKey || e.metaKey)) return;
    if (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA') return;
    e.preventDefault();
    const fields = [...app.querySelectorAll('input[data-i], textarea[data-i]')];
    const next = fields[fields.indexOf(t) + 1];
    if (next) next.focus(); else app.querySelector('[data-act="check"]').focus();
  });

  document.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('paper')) updateScrollHint(); }, true);
  window.addEventListener('resize', updateScrollHint);

  window.addEventListener('hashchange', () => { if (!route()) renderHome(); });
  if (en()) document.documentElement.lang = 'en';
  if (!route()) renderHome();
})();
