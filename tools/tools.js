/**
 * tools/tools.js
 * 全ツールの実装
 */

// ── カラーユーティリティ ──────────────────────────
function hexToRgba(hex, a = 255) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return [r, g, b, a];
}

function rgbaToHex(r,g,b) {
  return '#' + [r,g,b].map(v => v.toString(16).padStart(2,'0')).join('');
}

// ── ToolManager ───────────────────────────────────
class ToolManager {
  constructor(pc) {
    this.pc         = pc;
    this.currentTool = 'pencil';
    this.colorA     = '#ffffff';
    this.colorB     = '#000000';
    this.colorHistory = [];   // 最近使った色
    this.MAX_HISTORY  = 30;

    this._drawing   = false;
    this._lastX     = -1;
    this._lastY     = -1;
    this._startX    = -1;
    this._startY    = -1;
    this._selStart  = null;
    this._previewData = null; // 図形プレビュー用のバックアップ

    this._setupEvents();
    this._setupShortcuts();
  }

  get activeColor() { return this.colorA; }

  setTool(name) {
    this.currentTool = name;
    // 選択ツール以外に切り替えたら選択解除
    if (name !== 'select') { /* keep selection */ }
    document.querySelectorAll('.tool-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tool === name);
    });
  }

  swapColors() {
    [this.colorA, this.colorB] = [this.colorB, this.colorA];
    if (window.uiPalette) uiPalette.renderColors();
  }

  addColorHistory(hex) {
    this.colorHistory = this.colorHistory.filter(c => c !== hex);
    this.colorHistory.unshift(hex);
    if (this.colorHistory.length > this.MAX_HISTORY) this.colorHistory.pop();
    if (window.uiPalette) uiPalette.renderHistory();
  }

  // ── イベント ──────────────────────────────────────
  _setupEvents() {
    const el = this.pc.display;
    el.addEventListener('mousedown', e => this._down(e));
    el.addEventListener('mousemove', e => this._move(e));
    el.addEventListener('mouseup',   e => this._up(e));
    el.addEventListener('mouseleave',e => this._up(e));
  }

  _setupShortcuts() {
    const map = {
      'q': 'pencil', 'w': 'bucket', 'e': 'eraser',
      'r': 'eyedropper', 'a': 'select', 's': 'line',
      'd': 'rect', 'f': 'ellipse', 'g': 'dither',
    };
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey) return;

      const tool = map[e.key.toLowerCase()];
      if (tool) { this.setTool(tool); return; }

      if (e.key === 'x' || e.key === 'X') this.swapColors();

      // コピペ
      if ((e.ctrlKey||e.metaKey) && e.key === 'c') this.pc.copySelection();
      if ((e.ctrlKey||e.metaKey) && e.key === 'v') { this.pc.pasteSelection(); if(window.hist) hist.push(); }
      if ((e.ctrlKey||e.metaKey) && e.key === 'x') { this.pc.cutSelection();   if(window.hist) hist.push(); }

      // Delete → 選択範囲クリア
      if (e.key === 'Delete' && this.pc.selection) {
        const {x,y,w,h} = this.pc.selection;
        this.pc.activeLayer.ctx.clearRect(x,y,w,h);
        this.pc.render();
        if(window.hist) hist.push();
      }
    });
  }

  _down(e) {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    this._drawing = true;
    const p = this.pc.clientToPixel(e);
    this._startX = p.x; this._startY = p.y;
    this._lastX  = p.x; this._lastY  = p.y;

    const color = e.button === 2 ? this.colorB : this.colorA;
    const rgba  = hexToRgba(color);

    switch (this.currentTool) {
      case 'pencil':
        this._drawPixel(p.x, p.y, rgba); break;
      case 'eraser':
        this.pc.clearPixel(this.pc.activeLayer, p.x, p.y); break;
      case 'eyedropper':
        this._pick(p.x, p.y, e.button); return;
      case 'bucket':
        this.pc.fill(this.pc.activeLayer, p.x, p.y, rgba);
        this.addColorHistory(color);
        this.pc.render();
        if(window.hist) hist.push(); return;
      case 'select':
        this._selStart = p; this.pc.selection = null; break;
      case 'line': case 'rect': case 'ellipse':
        this._previewData = this.pc.activeLayer.getImageData(); break;
      case 'dither':
        this._dither(p.x, p.y, rgba, hexToRgba(color === this.colorA ? this.colorB : this.colorA)); break;
    }
    this.pc.render();
  }

  _move(e) {
    if (!this._drawing) return;
    const p = this.pc.clientToPixel(e);
    if (p.x === this._lastX && p.y === this._lastY && !['line','rect','ellipse','select'].includes(this.currentTool)) return;

    const color = e.buttons === 2 ? this.colorB : this.colorA;
    const rgba  = hexToRgba(color);

    switch (this.currentTool) {
      case 'pencil':
        this._drawLine(this._lastX, this._lastY, p.x, p.y, rgba); break;
      case 'eraser':
        this._eraseLine(this._lastX, this._lastY, p.x, p.y); break;
      case 'dither':
        this._dither(p.x, p.y, rgba, hexToRgba(color === this.colorA ? this.colorB : this.colorA)); break;
      case 'line':
        this._previewLine(p, e.shiftKey, rgba); break;
      case 'rect':
        this._previewRect(p, e.shiftKey, rgba); break;
      case 'ellipse':
        this._previewEllipse(p, e.shiftKey, rgba); break;
      case 'select':
        if (this._selStart) {
          const x = Math.min(this._selStart.x, p.x);
          const y = Math.min(this._selStart.y, p.y);
          const w = Math.abs(p.x - this._selStart.x) + 1;
          const h = Math.abs(p.y - this._selStart.y) + 1;
          this.pc.selection = { x, y, w, h };
        } break;
    }
    this._lastX = p.x; this._lastY = p.y;
    this.pc.render();
  }

  _up(e) {
    if (!this._drawing) return;
    this._drawing = false;

    const color = this.colorA;
    if (['pencil','eraser','bucket','dither'].includes(this.currentTool)) {
      if (this.currentTool !== 'eraser') this.addColorHistory(color);
      if(window.hist) hist.push();
    }
    if (['line','rect','ellipse'].includes(this.currentTool)) {
      this._previewData = null;
      this.addColorHistory(color);
      if(window.hist) hist.push();
    }
    if (this.currentTool === 'select') {
      this._selStart = null;
    }
    this.pc.octx.clearRect(0, 0, this.pc.overlay.width, this.pc.overlay.height);
    this.pc.render();
  }

  // ── ピクセル描画 ──────────────────────────────────
  _drawPixel(x, y, rgba) {
    this.pc.setPixel(this.pc.activeLayer, x, y, rgba);
  }

  _drawLine(x0, y0, x1, y1, rgba) {
    // Bresenham
    let dx = Math.abs(x1-x0), dy = Math.abs(y1-y0);
    let sx = x0<x1?1:-1, sy = y0<y1?1:-1;
    let err = dx - dy;
    while (true) {
      this._drawPixel(x0, y0, rgba);
      if (x0===x1 && y0===y1) break;
      const e2 = 2*err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 <  dx) { err += dx; y0 += sy; }
    }
  }

  _eraseLine(x0, y0, x1, y1) {
    let dx = Math.abs(x1-x0), dy = Math.abs(y1-y0);
    let sx = x0<x1?1:-1, sy = y0<y1?1:-1;
    let err = dx - dy;
    while (true) {
      this.pc.clearPixel(this.pc.activeLayer, x0, y0);
      if (x0===x1 && y0===y1) break;
      const e2 = 2*err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 <  dx) { err += dx; y0 += sy; }
    }
  }

  // ── プレビュー描画（直線・四角・円）──────────────
  _previewLine(p, shift, rgba) {
    this.pc.activeLayer.putImageData(this._previewData);
    let x1 = p.x, y1 = p.y;
    if (shift) {
      const dx = x1 - this._startX, dy = y1 - this._startY;
      const angle = Math.atan2(dy, dx);
      const snap  = Math.round(angle / (Math.PI/4)) * (Math.PI/4);
      const dist  = Math.hypot(dx, dy);
      x1 = this._startX + Math.round(Math.cos(snap) * dist);
      y1 = this._startY + Math.round(Math.sin(snap) * dist);
    }
    this._drawLine(this._startX, this._startY, x1, y1, rgba);
  }

  _previewRect(p, shift, rgba) {
    this.pc.activeLayer.putImageData(this._previewData);
    let w = p.x - this._startX, h = p.y - this._startY;
    if (shift) { const s = Math.sign(w)*Math.sign(h)*Math.min(Math.abs(w),Math.abs(h)); w = s; h = Math.sign(h)*Math.abs(s); }
    const x0 = this._startX, y0 = this._startY;
    const x1 = x0+w, y1 = y0+h;
    this._drawLine(x0,y0,x1,y0,rgba);
    this._drawLine(x1,y0,x1,y1,rgba);
    this._drawLine(x1,y1,x0,y1,rgba);
    this._drawLine(x0,y1,x0,y0,rgba);
  }

  _previewEllipse(p, shift, rgba) {
    this.pc.activeLayer.putImageData(this._previewData);
    let rx = Math.abs(p.x - this._startX), ry = Math.abs(p.y - this._startY);
    if (shift) rx = ry = Math.min(rx, ry);
    const cx = this._startX, cy = this._startY;
    // Bresenham楕円
    let x = 0, y = ry;
    let rx2 = rx*rx, ry2 = ry*ry;
    let d1 = ry2 - rx2*ry + 0.25*rx2;
    let dx = 2*ry2*x, dy = 2*rx2*y;
    while (dx < dy) {
      [cx+x,cx-x].forEach(px => [cy+y,cy-y].forEach(py => this._drawPixel(px,py,rgba)));
      if (d1 < 0) { x++; dx+=2*ry2; d1+=dx+ry2; }
      else { x++; y--; dx+=2*ry2; dy-=2*rx2; d1+=dx-dy+ry2; }
    }
    let d2 = ry2*(x+0.5)*(x+0.5)+rx2*(y-1)*(y-1)-rx2*ry2;
    while (y >= 0) {
      [cx+x,cx-x].forEach(px => [cy+y,cy-y].forEach(py => this._drawPixel(px,py,rgba)));
      if (d2 > 0) { y--; dy-=2*rx2; d2+=rx2-dy; }
      else { x++; y--; dx+=2*ry2; dy-=2*rx2; d2+=dx-dy+rx2; }
    }
  }

  // ── 点々グラデーション（ディザリング）────────────
  _dither(x, y, rgba1, rgba2) {
    // 市松模様で2色を交互に配置
    const color = ((x + y) % 2 === 0) ? rgba1 : rgba2;
    this.pc.setPixel(this.pc.activeLayer, x, y, color);
  }

  // ── スポイト ──────────────────────────────────────
  _pick(x, y, button) {
    const [r,g,b,a] = this.pc.getPixel(this.pc.activeLayer, x, y);
    if (a === 0) return;
    const hex = rgbaToHex(r,g,b);
    if (button === 0) this.colorA = hex;
    else              this.colorB = hex;
    this.addColorHistory(hex);
    if (window.uiPalette) uiPalette.renderColors();
    this._drawing = false;
  }
}

window.ToolManager  = ToolManager;
window.hexToRgba    = hexToRgba;
window.rgbaToHex    = rgbaToHex;
