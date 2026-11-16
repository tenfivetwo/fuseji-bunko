# kanji.js・kanji-level.js（漢字の読みと目安）のライセンス

`kanji.js` は、KANJIDIC2 から漢字ごとの読み（音読み・訓読み）だけを取り出して作ったものです。
`kanji-level.js` は、同じく KANJIDIC2 から漢字ごとの「習う学年」と「旧 JLPT の級」だけを取り出したものです（`tools/build-kanji-level.js`）。

- 元データ：KANJIDIC2
- 作成者：Electronic Dictionary Research and Development Group（EDRDG）
- 元データの場所：https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
- EDRDG のライセンスの説明：https://www.edrdg.org/edrdg/license.html
- ライセンス：Creative Commons Attribution-ShareAlike 4.0 International（CC BY-SA 4.0）
  - 全文：同じフォルダの `CC-BY-SA-4.0.txt`（https://creativecommons.org/licenses/by-sa/4.0/legalcode）

## 変えたところ
- JIS 第1・第2水準の漢字と常用漢字・人名用漢字だけを残した
- 読みのほかの情報（意味・画数など）を取り除いた
- `tools/build-kanji.js` で JavaScript の形にした

`kanji.js` と `kanji-level.js` は、元データと同じ CC BY-SA 4.0 で配っています。写したり変えたりして配るときも、CC BY-SA 4.0 に従ってください。
画面の目次のいちばん下にも出典を出しています。
