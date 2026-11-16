# アプリのストアに出すときの文言（案）

Google Play・App Store にアプリとして出すときに使う、名前・説明・検索語の案。
ストアに出すこと自体（アカウントの登録、テスターの募集、審査）は作者が行う。

## 名前

- 日本語：ふせじ文庫 — 物語で当てる言葉パズル
- 英語：Fuseji Bunko: Japanese Reading Puzzle

## 短い説明（80字まで）

- 日本語：物語の伏字を前後の流れから当てる読解パズル。毎日の「今日の一話」と結果の共有。
- 英語：Guess the hidden words in short Japanese stories. A daily cloze reading puzzle.

## 説明

### 日本語
短い物語の一部が伏字になっています。前後の文、場面、人物の気持ちを読んで、入る言葉を当ててください。

- 毎日1話、みんなが同じ話を読む「今日の一話」。結果は ◎○△× の並びで、話の中身を出さずに共有できます
- 6段階の難しさ：選ぶ → 言葉を書く → 句を書く → 文をまるごと書く
- 読みが同じなら○（引っ越し・引越し・ひっこし はどれも正解）
- 良い表現で答えると点が上がる（雨 → 長雨・五月雨）
- 1ページで終わる話200本と、青空文庫の名作の一節66節
- 子ども向け・大人の腕だめし・書く練習、の3つの入口
- 先生向け：自分の文章を貼ると伏字の問題になり、リンクと QR で配れます
- ふりがな、横書き／縦書き、文字の大きさ
- 無料・登録なし・広告なし。記録は端末の中だけに残り、外へは送りません。インターネットにつながっていなくても遊べます

### 英語
Short Japanese stories with some words hidden. Read the context and guess the missing words.

- Today’s story: the same story for everyone each day; share your result as ◎○△× without spoilers
- 6 levels: pick a word → type a word → write a phrase → write a whole sentence
- Any spelling with the same reading is correct
- Furigana, horizontal or vertical text, multiple choice instead of typing
- 200 original short stories and 66 passages from Japanese classics (public domain, Aozora Bunko)
- Free, no account, no ads, works offline. Your data stays on your device

## 検索語

- 日本語：読解、国語、言葉パズル、穴埋め、語彙力、文章題、推理、読書、小説、物語、漢字、ことば、脳トレ、毎日、文庫
- 英語：Japanese reading, cloze, graded reader, JLPT, Japanese practice, kanji, furigana, Japanese stories, word puzzle

## 分類

- 主：教育（Education）　副：パズル（Word / Puzzle）
- 年齢：全年齢

## プライバシーの表示

- データを集めない（外への通信、解析、広告、アカウントがない）。記録は端末の中だけ
- 通知や課金を足したら書き直す

## ストアに出す前に作者がすること（このリポジトリの外）

1. Android：Google Play の個人アカウントは、出す前に12人が14日間テストする条件がある。テスターは先生・家族・日本語学習者のコミュニティで集める
2. iPhone：Mac が要る（クラウドで組み立てる方法もある）。Apple の審査 4.2（Web を包んだだけでは通りにくい）には、毎朝の「今日の一話」通知・ウィジェットなど、アプリならではの機能を足して審査メモで示す
3. iPhone の表示部品（WebKit）に、縦書きの中のスクロール欄で操作が抜ける不具合の報告がある（https://bugs.webkit.org/show_bug.cgi?id=298992 ）。実機で確かめ、だめなら iPhone では横書きを既定にする
4. はじめは無料・課金なしで出す（課金を付けると住所の表示などが要ることがある）

## 遊ばれているかを数える（作者が決めること）

目安：毎日遊ぶ人 1,000人、結果を共有する人 1割。
いまの作りは「データを集めない」方針なので、遊んだ人の数も共有の数も、ふせじ文庫の中では数えていない。外部のアクセス解析の部品も入れていない。入れるかどうかは作者が決める（入れたらプライバシーの表示を書き直す）。

データを集めないまま数える方法の案：
1. **ストアの管理画面の数字**：Google Play Console・App Store Connect の、インストール数・毎日使う人の数・何日後も使っているか。アプリの中に解析を入れなくても見られる
2. **12人テストの聞き取り**：14日間のテストの参加者に、毎日遊んだか、結果を共有したか、どこでやめたかを聞く
3. **「遊んでいます」の窓口**：遊んだ人が任意で送れる窓口（GitHub の Issue やフォーム）。送るかどうかは遊ぶ人が決める
4. **共有の数**：SNS で、共有文の決まった文字（「ふせじ文庫 今日の一話 #」）を検索して数える
