// QR コードを SVG で描く（vendor/qrcode.js を使う。MIT、Kazuhiko Arase）
// 「QR コード」は株式会社デンソーウェーブの登録商標です
window.QR = {
  // 入りきらないほど長いときは空の文字列を返す
  svg(text) {
    try {
      const q = window.qrcode(0, 'L');
      q.addData(text);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true, title: 'QR コード' });
    } catch (e) {
      return '';
    }
  },
};
