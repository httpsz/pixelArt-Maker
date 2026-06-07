/**
 * core/canvas.js
 * キャンバス管理・合成描画・ピクセル操作ユーティリティ
 */

class PixelCanvas {
  constructor(displayCanvas) {
    this.display = displayCanvas;
    this.dctx    = displayCanvas.getContext('2d');
    this.width   = 32;
    this.height  = 32;
    this.zoom    = 16;       // 1ピクセル = Npx
    this.layers  = [];
    this.activeLayerIndex = 0;

    // 選択範囲
    this.selection = null;   // { x, y, w, h } | null
    this.clipboard = null;   // ImageData

    // オーバーレイ（プレビュー描画用）
    this.overlay = document.createElement('canvas');
    this.octx    = this.overlay.getContext('2d');

    // グリッド表示
    this.showGrid = true;

    // イベント
    this.onColorPick  = null;   // スポイト時
    this.onLayerChange = null;

    this._setupEvents();
  }

  // ── セットアップ ──────────────────────────────────
  init(w, h) {
    this.width  = w;
    this.height = h;
    this.layers = [new Layer(w, h, 'レイヤー 1')];
    this.activeLayerIndex = 0;
    this._resize();
    this.render();
  }

  _resize() {
    const W = this.width  * this.zoom;
    const H = this.height * this.zoom;
    this.display.width  = W;
    this.display.height = H;
    this.overlay.width  = W;
    this.overlay.height = H;
  }

  setZoom(z) {
    this.zoom = Math.max(1, Math.min(64, z));
    this._resize();
    this.render();
  }

  // ── レイヤー ──────────────────────────────────────
  get activeLayer() { return this.layers[this.activeLayerIndex]; }

  addLayer() {
    const layer = new Layer(this.width, this.height);
    this.layers.splice(this.activeLayerIndex + 1, 0, layer);
    this.activeLayerIndex++;
    this.render();
    if (this.onLayerChange) this.onLayerChange();
    return layer;
  }

  removeLayer(index) {
    if (this.layers.length <= 1) return;
    this.layers.splice(index, 1);
    this.activeLayerIndex = Math.min(this.activeLayerIndex, this.layers.length - 1);
    this.render();
    if (this.onLayerChange) this.onLayerChange();
  }

  moveLayer(from, to) {
    const [layer] = this.layers.splice(from, 1);
    this.layers.splice(to, 0, layer);
    if (this.activeLayerIndex === from) this.activeLayerIndex = to;
    this.render();
    if (this.onLayerChange) this.onLayerChange();
  }

  selectLayer(index) {
    this.activeLayerIndex = index;
    if (this.onLayerChange) this.onLayerChange();
  }

  // ── 描画 ──────────────────────────────────────────
  render() {
    const ctx = this.dctx;
    const W = this.display.width;
    const H = this.display.height;
    const z = this.zoom;

    ctx.clearRect(0, 0, W, H);

    // 透過チェッカー
    this._drawChecker(ctx, W, H);

    // レイヤーを下から合成
    for (const layer of this.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(layer.canvas, 0, 0, this.width, this.height, 0, 0, W, H);
    }
    ctx.globalAlpha = 1;

    // オーバーレイ（ツールプレビュー）
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.overlay, 0, 0);

    // 選択範囲
    if (this.selection) this._drawSelection(ctx);

    // グリッド
    if (this.showGrid && z >= 4) this._drawGrid(ctx, W, H, z);
  }

  _drawChecker(ctx, W, H) {
    const s = 8;
    for (let y = 0; y < H; y += s) {
      for (let x = 0; x < W; x += s) {
        ctx.fillStyle = ((x / s + y / s) % 2 === 0) ? '#333' : '#444';
        ctx.fillRect(x, y, s, s);
      }
    }
  }

  _drawGrid(ctx, W, H, z) {
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth   = 0.5;
    for (let x = 0; x <= W; x += z) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += z) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  _drawSelection(ctx) {
    const { x, y, w, h } = this.selection;
    const z = this.zoom;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth   = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = (Date.now() / 50) % 8;
    ctx.strokeRect(x * z, y * z, w * z, h * z);
    ctx.setLineDash([]);
  }

  // ── ピクセル操作 ──────────────────────────────────
  getPixel(layer, x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0,0,0,0];
    const d = layer.ctx.getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  }

  setPixel(layer, x, y, color) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const [r, g, b, a] = color;
    layer.ctx.fillStyle = `rgba(${r},${g},${b},${a/255})`;
    layer.ctx.fillRect(x, y, 1, 1);
  }

  clearPixel(layer, x, y) {
    layer.ctx.clearRect(x, y, 1, 1);
  }

  // バケツ塗りつぶし（flood fill）
  fill(layer, sx, sy, fillColor) {
    const imgData = layer.getImageData();
    const data    = imgData.data;
    const W = this.width, H = this.height;
    const idx = (x, y) => (y * W + x) * 4;

    const target = [...data.slice(idx(sx, sy), idx(sx, sy) + 4)];
    const [fr, fg, fb, fa] = fillColor;

    // 同色なら何もしない
    if (target[0]===fr && target[1]===fg && target[2]===fb && target[3]===fa) return;

    const same = i =>
      data[i]===target[0] && data[i+1]===target[1] &&
      data[i+2]===target[2] && data[i+3]===target[3];

    const stack = [[sx, sy]];
    const visited = new Uint8Array(W * H);

    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (visited[y * W + x] || !same(i)) continue;
      visited[y * W + x] = 1;
      data[i]   = fr; data[i+1] = fg; data[i+2] = fb; data[i+3] = fa;
      stack.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);
    }
    layer.putImageData(imgData);
  }

  // ── マウス座標変換 ────────────────────────────────
  clientToPixel(e) {
    const r  = this.display.getBoundingClientRect();
    const sx = this.display.width  / r.width;
    const sy = this.display.height / r.height;
    const cx = (e.clientX - r.left) * sx;
    const cy = (e.clientY - r.top)  * sy;
    return {
      x: Math.floor(cx / this.zoom),
      y: Math.floor(cy / this.zoom),
    };
  }

  // ── 選択範囲操作 ──────────────────────────────────
  copySelection() {
    if (!this.selection) return;
    const { x, y, w, h } = this.selection;
    this.clipboard = this.activeLayer.ctx.getImageData(x, y, w, h);
  }

  cutSelection() {
    if (!this.selection) return;
    this.copySelection();
    const { x, y, w, h } = this.selection;
    this.activeLayer.ctx.clearRect(x, y, w, h);
    this.render();
  }

  pasteSelection() {
    if (!this.clipboard) return;
    const x = this.selection ? this.selection.x : 0;
    const y = this.selection ? this.selection.y : 0;
    this.activeLayer.ctx.putImageData(this.clipboard, x, y);
    this.selection = { x, y, w: this.clipboard.width, h: this.clipboard.height };
    this.render();
  }

  moveSelection(dx, dy) {
    if (!this.selection) return;
    const { x, y, w, h } = this.selection;
    const data = this.activeLayer.ctx.getImageData(x, y, w, h);
    this.activeLayer.ctx.clearRect(x, y, w, h);
    this.activeLayer.ctx.putImageData(data, x + dx, y + dy);
    this.selection = { x: x + dx, y: y + dy, w, h };
    this.render();
  }

  // ── 画像読み込み ──────────────────────────────────
  loadImage(img, isBlank) {
    if (isBlank) {
      this.width  = img.naturalWidth;
      this.height = img.naturalHeight;
      this.layers = [new Layer(this.width, this.height, 'レイヤー 1')];
      this.activeLayerIndex = 0;
      this._resize();
    }
    this.activeLayer.ctx.drawImage(img, 0, 0, this.width, this.height);
    this.render();
    if (this.onLayerChange) this.onLayerChange();
  }

  // ── シリアライズ ──────────────────────────────────
  serialize() {
    return {
      width:  this.width,
      height: this.height,
      zoom:   this.zoom,
      activeLayerIndex: this.activeLayerIndex,
      layers: this.layers.map(l => l.serialize()),
    };
  }

  async deserialize(state) {
    this.width  = state.width;
    this.height = state.height;
    this.zoom   = state.zoom;
    this.activeLayerIndex = state.activeLayerIndex;
    this.layers = await Promise.all(state.layers.map(l => Layer.deserialize(l)));
    this._resize();
    this.render();
    if (this.onLayerChange) this.onLayerChange();
  }

  // ── PNG書き出し ───────────────────────────────────
  exportPNG() {
    const tmp = document.createElement('canvas');
    tmp.width  = this.width;
    tmp.height = this.height;
    const ctx  = tmp.getContext('2d');
    for (const layer of this.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(layer.canvas, 0, 0);
    }
    ctx.globalAlpha = 1;
    return tmp.toDataURL('image/png');
  }

  // ── イベント ──────────────────────────────────────
  _setupEvents() {
    // ドロップ
    this.display.addEventListener('dragover', e => e.preventDefault());
    this.display.addEventListener('drop', e => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const isBlank = this.layers.every(l => {
            const d = l.ctx.getImageData(0, 0, l.canvas.width, l.canvas.height).data;
            return d.every(v => v === 0);
          });
          this.loadImage(img, isBlank);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    // 選択範囲アニメーション
    setInterval(() => { if (this.selection) this.render(); }, 100);
  }
}

window.PixelCanvas = PixelCanvas;
