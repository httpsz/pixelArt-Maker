/**
 * ui/palette.js
 * カラーパレット・カラーピッカー・使用色履歴
 */

// デフォルト32色パレット
const DEFAULT_PALETTE = [
  '#000000','#ffffff','#ff0000','#00ff00','#0000ff','#ffff00','#ff00ff','#00ffff',
  '#ff8800','#88ff00','#00ff88','#0088ff','#8800ff','#ff0088','#884400','#448800',
  '#004488','#440088','#880044','#888888','#444444','#cccccc','#ffcccc','#ccffcc',
  '#ccccff','#ffcc88','#88ffcc','#cc88ff','#ff88cc','#88ccff','#ffff88','#88ffff',
];

class UIPalette {
  constructor(tm) {
    this.tm = tm;
    this.palette = [...DEFAULT_PALETTE];
  }

  init() {
    this.renderColors();
    this.renderPalette();
    this.renderHistory();

    // カラーピッカーA
    document.getElementById('pickerA').addEventListener('input', e => {
      this.tm.colorA = e.target.value;
      this.renderColors();
    });
    // カラーピッカーB
    document.getElementById('pickerB').addEventListener('input', e => {
      this.tm.colorB = e.target.value;
      this.renderColors();
    });
    // 透明度A
    document.getElementById('alphaA').addEventListener('input', e => {
      document.getElementById('alphaAVal').textContent = e.target.value;
    });
  }

  renderColors() {
    document.getElementById('swatchA').style.background = this.tm.colorA;
    document.getElementById('swatchB').style.background = this.tm.colorB;
    document.getElementById('pickerA').value = this.tm.colorA;
    document.getElementById('pickerB').value = this.tm.colorB;
  }

  renderPalette() {
    const el = document.getElementById('paletteGrid');
    el.innerHTML = '';
    this.palette.forEach(color => {
      const cell = document.createElement('div');
      cell.className = 'palette-cell';
      cell.style.background = color;
      cell.title = color;
      cell.addEventListener('click',       () => { this.tm.colorA = color; this.renderColors(); });
      cell.addEventListener('contextmenu', e => { e.preventDefault(); this.tm.colorB = color; this.renderColors(); });
      el.appendChild(cell);
    });
  }

  renderHistory() {
    const el = document.getElementById('colorHistory');
    el.innerHTML = '';
    this.tm.colorHistory.forEach(color => {
      const cell = document.createElement('div');
      cell.className = 'palette-cell';
      cell.style.background = color;
      cell.title = color;
      cell.addEventListener('click',       () => { this.tm.colorA = color; this.renderColors(); });
      cell.addEventListener('contextmenu', e => { e.preventDefault(); this.tm.colorB = color; this.renderColors(); });
      el.appendChild(cell);
    });
  }
}

window.UIPalette = UIPalette;
