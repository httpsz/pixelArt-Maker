/**
 * core/history.js
 * Undo/Redo  Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y
 */

class History {
  constructor(getState, setState) {
    this.getState = getState;
    this.setState = setState;
    this.stack    = [];
    this.index    = -1;
    this.MAX      = 50;

    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else            this.undo();
      }
      if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        this.redo();
      }
    });
  }

  push() {
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(this.getState());
    if (this.stack.length > this.MAX) this.stack.shift();
    this.index = this.stack.length - 1;
    this._updateUI();
  }

  undo() {
    if (this.index <= 0) return;
    this.index--;
    this.setState(this.stack[this.index]);
    this._updateUI();
  }

  redo() {
    if (this.index >= this.stack.length - 1) return;
    this.index++;
    this.setState(this.stack[this.index]);
    this._updateUI();
  }

  _updateUI() {
    const u = document.getElementById('btnUndo');
    const r = document.getElementById('btnRedo');
    if (u) u.disabled = this.index <= 0;
    if (r) r.disabled = this.index >= this.stack.length - 1;
  }
}

window.History = History;
