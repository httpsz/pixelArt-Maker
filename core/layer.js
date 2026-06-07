/**
 * core/layer.js
 * レイヤー管理
 */

let _layerId = 1;

class Layer {
  constructor(width, height, name) {
    this.id      = _layerId++;
    this.name    = name || 'レイヤー ' + this.id;
    this.visible = true;
    this.opacity = 1;
    this.canvas  = document.createElement('canvas');
    this.canvas.width  = width;
    this.canvas.height = height;
    this.ctx     = this.canvas.getContext('2d');
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  resize(w, h) {
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    tmp.getContext('2d').drawImage(this.canvas, 0, 0);
    this.canvas.width  = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.drawImage(tmp, 0, 0);
  }

  getImageData() {
    return this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
  }

  putImageData(data) {
    this.ctx.putImageData(data, 0, 0);
  }

  // シリアライズ（Undo用）
  serialize() {
    return {
      id:      this.id,
      name:    this.name,
      visible: this.visible,
      opacity: this.opacity,
      data:    this.canvas.toDataURL(),
    };
  }

  static deserialize(data) {
    const layer = new Layer(1, 1, data.name);
    layer.id      = data.id;
    layer.visible = data.visible;
    layer.opacity = data.opacity;
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        layer.canvas.width  = img.width;
        layer.canvas.height = img.height;
        layer.ctx = layer.canvas.getContext('2d');
        layer.ctx.drawImage(img, 0, 0);
        resolve(layer);
      };
      img.src = data.data;
    });
  }
}

window.Layer = Layer;
