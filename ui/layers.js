/**
 * ui/layers.js
 * レイヤーパネル
 */

class UILayers {
  constructor(pc) {
    this.pc = pc;
  }

  render() {
    const el = document.getElementById('layerList');
    el.innerHTML = '';
    const layers = [...this.pc.layers].reverse();
    layers.forEach((layer, ri) => {
      const i = this.pc.layers.length - 1 - ri;
      const row = document.createElement('div');
      row.className = 'layer-row' + (i === this.pc.activeLayerIndex ? ' active' : '');

      // 表示/非表示
      const vis = document.createElement('button');
      vis.className   = 'layer-vis';
      vis.textContent = layer.visible ? '👁' : '🚫';
      vis.onclick = e => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        this.pc.render();
        this.render();
      };

      // サムネ
      const thumb = document.createElement('canvas');
      thumb.width  = 24; thumb.height = 24;
      thumb.className = 'layer-thumb';
      thumb.getContext('2d').drawImage(layer.canvas, 0, 0, 24, 24);

      // 名前
      const name = document.createElement('span');
      name.className   = 'layer-name';
      name.textContent = layer.name;
      name.ondblclick  = () => {
        const val = prompt('レイヤー名', layer.name);
        if (val !== null) { layer.name = val; this.render(); }
      };

      // 上下ボタン
      const up = document.createElement('button');
      up.className   = 'layer-move';
      up.textContent = '↑';
      up.disabled    = i >= this.pc.layers.length - 1;
      up.onclick = e => { e.stopPropagation(); this.pc.moveLayer(i, i+1); this.render(); };

      const dn = document.createElement('button');
      dn.className   = 'layer-move';
      dn.textContent = '↓';
      dn.disabled    = i <= 0;
      dn.onclick = e => { e.stopPropagation(); this.pc.moveLayer(i, i-1); this.render(); };

      // 削除
      const del = document.createElement('button');
      del.className   = 'layer-del';
      del.textContent = '✕';
      del.onclick = e => { e.stopPropagation(); this.pc.removeLayer(i); this.render(); };

      row.appendChild(vis);
      row.appendChild(thumb);
      row.appendChild(name);
      row.appendChild(up);
      row.appendChild(dn);
      row.appendChild(del);
      row.addEventListener('click', () => { this.pc.selectLayer(i); this.render(); });
      el.appendChild(row);
    });
  }
}

window.UILayers = UILayers;
