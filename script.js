(() => {
  'use strict';

  // ---------- DOM ----------
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const dropzone = document.getElementById('dropzone');
  const emptyState = document.getElementById('emptyState');
  const fileInput = document.getElementById('fileInput');
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');
  const deleteBtn = document.getElementById('deleteBtn');
  const clearBtn = document.getElementById('clearBtn');
  const copyBtn = document.getElementById('copyBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const strokeWidthInput = document.getElementById('strokeWidth');
  const customColorInput = document.getElementById('customColor');
  const toast = document.getElementById('toast');

  // ---------- State ----------
  let image = null;
  let shapes = [];
  let selectedId = null;
  let editingId = null;
  let tool = 'select';
  let currentColor = '#ff3b30';
  let currentStrokeWidth = 4;
  let idCounter = 1;

  let isDrawing = false;
  let drawingId = null;

  let dragMode = null; // 'move' | 'resize'
  let dragShapeId = null;
  let dragHandleIndex = null;
  let dragStartPos = null;
  let dragOrig = null;

  let history = [];
  let historyIndex = -1;

  // ---------- Utility ----------
  const nextId = () => idCounter++;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function canvasScale() {
    const rect = canvas.getBoundingClientRect();
    return canvas.width / rect.width;
  }

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function distToSegment(p, a, b) {
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (l2 === 0) return dist(p, a);
    let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
  }

  let toastTimer = null;
  function showToast(msg, ms = 2500) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
  }

  // ---------- History ----------
  function pushHistory() {
    history = history.slice(0, historyIndex + 1);
    history.push(JSON.stringify(shapes));
    historyIndex++;
    updateHistoryButtons();
  }

  function undo() {
    if (historyIndex <= 0) return;
    historyIndex--;
    shapes = JSON.parse(history[historyIndex]);
    selectedId = null;
    render();
    updateHistoryButtons();
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex++;
    shapes = JSON.parse(history[historyIndex]);
    selectedId = null;
    render();
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    undoBtn.disabled = historyIndex <= 0;
    redoBtn.disabled = historyIndex >= history.length - 1;
  }

  // ---------- Image loading ----------
  function setImage(img) {
    image = img;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.classList.add('has-image');
    emptyState.style.display = 'none';
    shapes = [];
    selectedId = null;
    history = [JSON.stringify(shapes)];
    historyIndex = 0;
    updateHistoryButtons();
    render();
    showToast('Screenshot loaded');
  }

  function loadImageFromBlob(blob) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function loadImageFromFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    loadImageFromBlob(file);
  }

  // ---------- Drawing shapes ----------
  function drawShape(c, s) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    switch (s.type) {
      case 'rect':
        c.strokeStyle = s.color;
        c.lineWidth = s.lineWidth;
        c.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
        break;
      case 'ellipse': {
        const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2;
        const rx = Math.abs(s.x2 - s.x1) / 2, ry = Math.abs(s.y2 - s.y1) / 2;
        c.strokeStyle = s.color;
        c.lineWidth = s.lineWidth;
        c.beginPath();
        c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        c.stroke();
        break;
      }
      case 'line':
        c.strokeStyle = s.color;
        c.lineWidth = s.lineWidth;
        c.beginPath();
        c.moveTo(s.x1, s.y1);
        c.lineTo(s.x2, s.y2);
        c.stroke();
        break;
      case 'arrow': {
        c.strokeStyle = s.color;
        c.fillStyle = s.color;
        c.lineWidth = s.lineWidth;
        c.beginPath();
        c.moveTo(s.x1, s.y1);
        c.lineTo(s.x2, s.y2);
        c.stroke();
        const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
        const headLen = 8 + s.lineWidth * 2.2;
        c.beginPath();
        c.moveTo(s.x2, s.y2);
        c.lineTo(s.x2 - headLen * Math.cos(angle - Math.PI / 6), s.y2 - headLen * Math.sin(angle - Math.PI / 6));
        c.lineTo(s.x2 - headLen * Math.cos(angle + Math.PI / 6), s.y2 - headLen * Math.sin(angle + Math.PI / 6));
        c.closePath();
        c.fill();
        break;
      }
      case 'pen':
        if (s.points.length < 2) return;
        c.strokeStyle = s.color;
        c.lineWidth = s.lineWidth;
        c.beginPath();
        s.points.forEach((p, i) => (i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
        c.stroke();
        break;
      case 'text':
        if (!s.text || s.id === editingId) return;
        c.font = `700 ${s.fontSize}px -apple-system, Segoe UI, Roboto, sans-serif`;
        c.textBaseline = 'top';
        c.fillStyle = s.color;
        s._w = c.measureText(s.text).width;
        s._h = s.fontSize * 1.25;
        c.fillText(s.text, s.x, s.y);
        break;
    }
  }

  function getHandlePositions(s) {
    switch (s.type) {
      case 'rect':
      case 'ellipse':
        return [
          { x: s.x1, y: s.y1 },
          { x: s.x2, y: s.y1 },
          { x: s.x1, y: s.y2 },
          { x: s.x2, y: s.y2 }
        ];
      case 'line':
      case 'arrow':
        return [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }];
      default:
        return [];
    }
  }

  function getBoundingBox(s) {
    switch (s.type) {
      case 'rect':
      case 'ellipse':
      case 'line':
      case 'arrow':
        return {
          minX: Math.min(s.x1, s.x2), maxX: Math.max(s.x1, s.x2),
          minY: Math.min(s.y1, s.y2), maxY: Math.max(s.y1, s.y2)
        };
      case 'pen': {
        const xs = s.points.map(p => p.x), ys = s.points.map(p => p.y);
        return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
      }
      case 'text':
        return { minX: s.x, maxX: s.x + (s._w || 100), minY: s.y, maxY: s.y + (s._h || s.fontSize * 1.25) };
    }
  }

  function drawSelection(c, s, scale) {
    const handles = getHandlePositions(s);
    const box = getBoundingBox(s);
    c.save();
    c.strokeStyle = '#0a84ff';
    c.lineWidth = 1.5 * scale;
    c.setLineDash([5 * scale, 4 * scale]);
    c.strokeRect(box.minX - 4 * scale, box.minY - 4 * scale, (box.maxX - box.minX) + 8 * scale, (box.maxY - box.minY) + 8 * scale);
    c.setLineDash([]);
    const r = 6 * scale;
    handles.forEach(p => {
      c.beginPath();
      c.fillStyle = '#0a84ff';
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5 * scale;
      c.stroke();
    });
    c.restore();
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    shapes.forEach(s => drawShape(ctx, s));
    if (selectedId != null) {
      const s = shapes.find(x => x.id === selectedId);
      if (s) drawSelection(ctx, s, canvasScale());
    }
  }

  // ---------- Hit testing ----------
  function hitTestShape(s, pos, scale) {
    const tol = 8 * scale + (s.lineWidth || 0) / 2;
    switch (s.type) {
      case 'rect':
      case 'ellipse': {
        const b = getBoundingBox(s);
        return pos.x >= b.minX - tol && pos.x <= b.maxX + tol && pos.y >= b.minY - tol && pos.y <= b.maxY + tol;
      }
      case 'line':
      case 'arrow':
        return distToSegment(pos, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }) <= tol;
      case 'pen':
        if (s.points.length === 1) return dist(pos, s.points[0]) <= tol;
        for (let i = 0; i < s.points.length - 1; i++) {
          if (distToSegment(pos, s.points[i], s.points[i + 1]) <= tol) return true;
        }
        return false;
      case 'text': {
        const b = getBoundingBox(s);
        return pos.x >= b.minX - tol && pos.x <= b.maxX + tol && pos.y >= b.minY - tol && pos.y <= b.maxY + tol;
      }
    }
    return false;
  }

  // ---------- Move / resize ----------
  function applyMoveFromOrig(s, orig, dx, dy) {
    switch (s.type) {
      case 'rect':
      case 'ellipse':
      case 'line':
      case 'arrow':
        s.x1 = orig.x1 + dx; s.y1 = orig.y1 + dy;
        s.x2 = orig.x2 + dx; s.y2 = orig.y2 + dy;
        break;
      case 'pen':
        s.points = orig.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        break;
      case 'text':
        s.x = orig.x + dx; s.y = orig.y + dy;
        break;
    }
  }

  function applyResize(s, handleIndex, pos) {
    if (s.type === 'rect' || s.type === 'ellipse') {
      if (handleIndex === 0) { s.x1 = pos.x; s.y1 = pos.y; }
      else if (handleIndex === 1) { s.x2 = pos.x; s.y1 = pos.y; }
      else if (handleIndex === 2) { s.x1 = pos.x; s.y2 = pos.y; }
      else if (handleIndex === 3) { s.x2 = pos.x; s.y2 = pos.y; }
    } else if (s.type === 'line' || s.type === 'arrow') {
      if (handleIndex === 0) { s.x1 = pos.x; s.y1 = pos.y; }
      else { s.x2 = pos.x; s.y2 = pos.y; }
    }
  }

  // ---------- Text editing overlay ----------
  function startTextEdit(shape) {
    editingId = shape.id;
    render();
    const scale = canvas.getBoundingClientRect().width / canvas.width;
    const input = document.createElement('textarea');
    input.value = shape.text || '';
    input.rows = 1;
    Object.assign(input.style, {
      position: 'absolute',
      left: (shape.x * scale) + 'px',
      top: (shape.y * scale) + 'px',
      font: `700 ${shape.fontSize * scale}px -apple-system, Segoe UI, Roboto, sans-serif`,
      color: shape.color,
      background: 'rgba(255,255,255,0.9)',
      border: '1px dashed #0a84ff',
      outline: 'none',
      padding: '2px 4px',
      minWidth: '60px',
      resize: 'none',
      overflow: 'hidden',
      zIndex: 10,
      lineHeight: 1.25
    });
    dropzone.appendChild(input);
    input.focus();
    if (shape.text) input.select();

    let committed = false;
    function commit() {
      if (committed) return;
      committed = true;
      shape.text = input.value.trim();
      input.remove();
      editingId = null;
      if (!shape.text) {
        shapes = shapes.filter(x => x.id !== shape.id);
        selectedId = null;
      } else {
        selectedId = shape.id;
      }
      pushHistory();
      render();
    }

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); input.blur(); }
      if (e.key === 'Escape') { input.value = ''; input.blur(); }
    });
  }

  // ---------- Mouse handlers ----------
  function onMouseDown(e) {
    if (!image) return;
    if (e.preventDefault) e.preventDefault();
    const pos = getPos(e);
    const scale = canvasScale();

    if (tool === 'select') {
      if (selectedId != null) {
        const sel = shapes.find(s => s.id === selectedId);
        if (sel) {
          const handles = getHandlePositions(sel);
          for (let i = 0; i < handles.length; i++) {
            if (dist(pos, handles[i]) <= 10 * scale) {
              dragMode = 'resize';
              dragHandleIndex = i;
              dragShapeId = sel.id;
              dragOrig = JSON.parse(JSON.stringify(sel));
              return;
            }
          }
        }
      }
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (hitTestShape(shapes[i], pos, scale)) {
          selectedId = shapes[i].id;
          dragMode = 'move';
          dragShapeId = shapes[i].id;
          dragStartPos = pos;
          dragOrig = JSON.parse(JSON.stringify(shapes[i]));
          syncControlsToSelected();
          render();
          return;
        }
      }
      selectedId = null;
      render();
      return;
    }

    if (tool === 'text') {
      const shape = { id: nextId(), type: 'text', x: pos.x, y: pos.y, text: '', color: currentColor, fontSize: 16 + currentStrokeWidth * 5 };
      shapes.push(shape);
      startTextEdit(shape);
      return;
    }

    // drawing tools
    isDrawing = true;
    const shape = { id: nextId(), type: tool, color: currentColor, lineWidth: currentStrokeWidth };
    if (tool === 'pen') shape.points = [pos];
    else { shape.x1 = pos.x; shape.y1 = pos.y; shape.x2 = pos.x; shape.y2 = pos.y; }
    shapes.push(shape);
    drawingId = shape.id;
    render();
  }

  function onMouseMove(e) {
    if (!image) return;
    const pos = getPos(e);

    if (tool === 'select' && dragShapeId != null) {
      const s = shapes.find(x => x.id === dragShapeId);
      if (!s) return;
      if (dragMode === 'move') {
        applyMoveFromOrig(s, dragOrig, pos.x - dragStartPos.x, pos.y - dragStartPos.y);
      } else if (dragMode === 'resize') {
        applyResize(s, dragHandleIndex, pos);
      }
      render();
      return;
    }

    if (isDrawing && drawingId != null) {
      const s = shapes.find(x => x.id === drawingId);
      if (!s) return;
      if (s.type === 'pen') s.points.push(pos);
      else { s.x2 = pos.x; s.y2 = pos.y; }
      render();
    }
  }

  function onMouseUp() {
    if (tool === 'select' && dragShapeId != null) {
      dragMode = null;
      dragShapeId = null;
      dragOrig = null;
      pushHistory();
      return;
    }
    if (isDrawing && drawingId != null) {
      const s = shapes.find(x => x.id === drawingId);
      isDrawing = false;
      if (s) {
        const tooSmall = ['rect', 'ellipse', 'line', 'arrow'].includes(s.type) &&
          Math.abs(s.x2 - s.x1) < 3 && Math.abs(s.y2 - s.y1) < 3;
        const tooShort = s.type === 'pen' && s.points.length < 2;
        if (tooSmall || tooShort) {
          shapes = shapes.filter(x => x.id !== s.id);
        } else {
          pushHistory();
        }
      }
      drawingId = null;
      render();
    }
  }

  function onDblClick(e) {
    if (!image || tool !== 'select') return;
    const pos = getPos(e);
    const scale = canvasScale();
    for (let i = shapes.length - 1; i >= 0; i--) {
      if (shapes[i].type === 'text' && hitTestShape(shapes[i], pos, scale)) {
        startTextEdit(shapes[i]);
        return;
      }
    }
  }

  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('dblclick', onDblClick);

  // Touch support (basic, single-touch)
  canvas.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    onMouseDown(touchToMouse(e.touches[0]));
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    onMouseMove(touchToMouse(e.touches[0]));
  }, { passive: false });
  canvas.addEventListener('touchend', () => onMouseUp());
  function touchToMouse(t) { return { clientX: t.clientX, clientY: t.clientY }; }

  // ---------- Toolbar wiring ----------
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });

  function setTool(name) {
    tool = name;
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === name));
    canvas.classList.toggle('tool-select', name === 'select');
    if (name !== 'select') {
      selectedId = null;
      render();
    }
  }
  setTool('select');

  function highlightSwatch(color) {
    document.querySelectorAll('.swatch').forEach(sw => sw.classList.toggle('active', sw.dataset.color.toLowerCase() === color.toLowerCase()));
  }

  document.querySelectorAll('.swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      currentColor = sw.dataset.color;
      customColorInput.value = currentColor;
      highlightSwatch(currentColor);
      applyColorToSelected();
    });
  });

  customColorInput.addEventListener('input', () => {
    currentColor = customColorInput.value;
    highlightSwatch(currentColor);
    applyColorToSelected();
  });

  function applyColorToSelected() {
    if (selectedId == null) return;
    const s = shapes.find(x => x.id === selectedId);
    if (!s) return;
    s.color = currentColor;
    render();
    pushHistory();
  }

  strokeWidthInput.addEventListener('input', () => {
    currentStrokeWidth = Number(strokeWidthInput.value);
    if (selectedId != null) {
      const s = shapes.find(x => x.id === selectedId);
      if (s) {
        if (s.type === 'text') s.fontSize = 16 + currentStrokeWidth * 5;
        else s.lineWidth = currentStrokeWidth;
        render();
      }
    }
  });
  strokeWidthInput.addEventListener('change', () => {
    if (selectedId != null) pushHistory();
  });

  function syncControlsToSelected() {
    const s = shapes.find(x => x.id === selectedId);
    if (!s) return;
    if (s.color) {
      customColorInput.value = s.color;
      highlightSwatch(s.color);
    }
    if (s.type === 'text') strokeWidthInput.value = Math.round((s.fontSize - 16) / 5);
    else if (s.lineWidth) strokeWidthInput.value = s.lineWidth;
  }

  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);
  deleteBtn.addEventListener('click', deleteSelected);
  clearBtn.addEventListener('click', clearAll);

  function deleteSelected() {
    if (selectedId == null) return;
    shapes = shapes.filter(s => s.id !== selectedId);
    selectedId = null;
    pushHistory();
    render();
  }

  function clearAll() {
    if (!image || shapes.length === 0) return;
    shapes = [];
    selectedId = null;
    pushHistory();
    render();
  }

  // ---------- Copy / Download ----------
  function downloadBlob(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `screenshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCanvas(cb) {
    if (!image) { showToast('Load a screenshot first'); return; }
    const hadSelection = selectedId != null;
    selectedId = null;
    render();
    canvas.toBlob(blob => {
      cb(blob);
      if (hadSelection) render();
    }, 'image/png');
  }

  copyBtn.addEventListener('click', () => {
    exportCanvas(blob => {
      if (navigator.clipboard && window.ClipboardItem) {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          .then(() => showToast('Copied! Paste it into your chat.'))
          .catch(() => {
            showToast('Clipboard blocked here — downloading instead');
            downloadBlob(blob);
          });
      } else {
        showToast('Clipboard not supported — downloading instead');
        downloadBlob(blob);
      }
    });
  });

  downloadBtn.addEventListener('click', () => {
    exportCanvas(blob => {
      downloadBlob(blob);
      showToast('Downloaded');
    });
  });

  // ---------- Paste / Drag&Drop / File input ----------
  window.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        e.preventDefault();
        loadImageFromBlob(item.getAsFile());
        return;
      }
    }
  });

  ['dragover', 'dragenter'].forEach(evt =>
    dropzone.addEventListener(evt, e => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    })
  );
  ['dragleave', 'dragend'].forEach(evt =>
    dropzone.addEventListener(evt, () => dropzone.classList.remove('dragover'))
  );
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) loadImageFromFile(file);
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) loadImageFromFile(fileInput.files[0]);
    fileInput.value = '';
  });

  // ---------- Keyboard shortcuts ----------
  window.addEventListener('keydown', e => {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
    if (document.body.dataset.mode === 'record') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.shiftKey) {
      e.preventDefault(); redo(); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault(); undo(); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault(); redo(); return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedId != null) { e.preventDefault(); deleteSelected(); }
      return;
    }
    if (e.key === 'Escape') {
      selectedId = null; render(); return;
    }
    const shortcuts = { v: 'select', a: 'arrow', r: 'rect', o: 'ellipse', l: 'line', p: 'pen', t: 'text' };
    if (shortcuts[e.key.toLowerCase()]) setTool(shortcuts[e.key.toLowerCase()]);
  });

  updateHistoryButtons();

  // ---------- Mode switch ----------
  const modeButtons = document.querySelectorAll('.mode-btn');
  const screenshotControls = document.getElementById('screenshotControls');
  const recordWorkspace = document.getElementById('recordWorkspace');

  document.body.dataset.mode = 'screenshot';

  modeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (document.body.dataset.mode === mode) return;
      modeButtons.forEach(b => b.classList.toggle('active', b === btn));
      const isScreenshot = mode === 'screenshot';
      screenshotControls.style.display = isScreenshot ? 'contents' : 'none';
      dropzone.style.display = isScreenshot ? 'flex' : 'none';
      recordWorkspace.style.display = isScreenshot ? 'none' : 'block';
      document.body.dataset.mode = mode;
      document.dispatchEvent(new CustomEvent('modechange', { detail: { mode } }));
    });
  });
})();
