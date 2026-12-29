window.IK = window.IK || {};

const CANVAS_BGS = {
  cream: { label: 'Krem', color: '#FFFBF4' },
  blush: { label: 'Şeftali', color: '#FDE9E0' },
  grid: { label: 'Kareli', color: '#FFFDF8' },
  mint: { label: 'Nane', color: '#E5F4EE' },
  night: { label: 'Gece', color: '#2B2340' },
};
const CANVAS_COLORS = ['#2E2235', '#6E4A8E', '#F2895F', '#E8566C', '#F5C04A', '#5AA6A0', '#4C7BD9', '#FFFFFF'];
const CANVAS_STAMPS = ['💗', '⭐', '🌸', '😘', '✨', '🐾', '☕', '🌙'];
const CANVAS_TOOLS = [
  { key: 'pen', label: 'Kalem', emoji: '✏️' },
  { key: 'glow', label: 'Neon', emoji: '🌟' },
  { key: 'eraser', label: 'Silgi', emoji: '🧽' },
  { key: 'stamp', label: 'Damga', emoji: '💮' },
];

IK.SharedCanvas = class {
  constructor(App) {
    this.App = App;
    this.mounted = false;
    this.strokes = [];
    this.live = new Map();
    this.bg = 'cream';
    this.tool = 'pen';
    this.color = '#6E4A8E';
    this.size = 6;
    this.stamp = '💗';
    this.current = null;
    this.lastSend = 0;
    this.lastCursor = 0;
    this.rafPending = false;
    this.w = 300;
    this.h = 400;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <div class="canvas-head">
        <div>
          <h2 class="view-title">Ortak Tuval</h2>
          <p class="view-sub">Birlikte çizin, çizgiler anında karşıya düşer.</p>
        </div>
        <div class="canvas-live" id="cvLive"><span class="dot"></span><span id="cvLiveText">Partnerin çevrimdışı</span></div>
      </div>
      <div class="canvas-wrap" id="cvWrap">
        <canvas id="cvMain"></canvas>
        <div class="partner-cursor" id="cvCursor"><span class="pc-dot"></span><span class="pc-name"></span></div>
      </div>
      <div class="canvas-toolbar card">
        <div class="tool-row" id="cvTools">
          ${CANVAS_TOOLS.map((t) => `<button class="tool-btn ${t.key === this.tool ? 'active' : ''}" data-tool="${t.key}" title="${t.label}"><span>${t.emoji}</span><small>${t.label}</small></button>`).join('')}
          <span class="tool-sep"></span>
          <button class="icon-btn" id="cvUndo" title="Geri al">${IK.icon('undo', 20)}</button>
          <button class="icon-btn" id="cvClear" title="Temizle">${IK.icon('trash', 20)}</button>
          <button class="icon-btn primary" id="cvSave" title="Galeriye kaydet">${IK.icon('save', 20)}</button>
        </div>
        <div class="color-row" id="cvColors">
          ${CANVAS_COLORS.map((c) => `<button class="swatch ${c === this.color ? 'active' : ''}" data-color="${c}" style="--sw:${c}" aria-label="Renk ${c}"></button>`).join('')}
        </div>
        <div class="stamp-row hidden" id="cvStamps">
          ${CANVAS_STAMPS.map((s) => `<button class="stamp-btn ${s === this.stamp ? 'active' : ''}" data-stamp="${s}">${s}</button>`).join('')}
        </div>
        <div class="size-row">
          <label>Kalınlık</label>
          <input type="range" min="2" max="28" value="${this.size}" id="cvSize">
          <span class="size-preview" id="cvSizePrev"></span>
        </div>
        <div class="bg-row" id="cvBgs">
          ${Object.entries(CANVAS_BGS).map(([k, v]) => `<button class="bg-btn" data-bg="${k}" style="--bgc:${v.color}">${v.label}</button>`).join('')}
        </div>
      </div>
      <div class="section-title">${IK.icon('image', 18)} Galerimiz</div>
      <div class="gallery" id="cvGallery"></div>
    `;

    this.cv = root.querySelector('#cvMain');
    this.ctx = this.cv.getContext('2d');
    this.wrap = root.querySelector('#cvWrap');
    this.cursorEl = root.querySelector('#cvCursor');

    this.bindTools();
    this.bindPointer();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.wrap);
    this.mounted = true;
    this.resize();
    if (this.App.state) this.load(this.App.state.canvas);
    this.updatePresence();
  }

  bindTools() {
    const r = this.root;
    r.querySelector('#cvTools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tool]');
      if (!b) return;
      this.tool = b.dataset.tool;
      r.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('active', x === b));
      r.querySelector('#cvStamps').classList.toggle('hidden', this.tool !== 'stamp');
      r.querySelector('#cvColors').classList.toggle('hidden', this.tool === 'stamp' || this.tool === 'eraser');
      IK.sound.play('tap');
    });
    r.querySelector('#cvColors').addEventListener('click', (e) => {
      const b = e.target.closest('[data-color]');
      if (!b) return;
      this.color = b.dataset.color;
      r.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('active', x === b));
      if (this.tool === 'eraser' || this.tool === 'stamp') {
        this.tool = 'pen';
        r.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('active', x.dataset.tool === 'pen'));
      }
      this.updateSizePreview();
    });
    r.querySelector('#cvStamps').addEventListener('click', (e) => {
      const b = e.target.closest('[data-stamp]');
      if (!b) return;
      this.stamp = b.dataset.stamp;
      r.querySelectorAll('[data-stamp]').forEach((x) => x.classList.toggle('active', x === b));
    });
    const sizeInput = r.querySelector('#cvSize');
    sizeInput.addEventListener('input', () => {
      this.size = Number(sizeInput.value);
      this.updateSizePreview();
    });
    this.updateSizePreview();

    r.querySelector('#cvBgs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bg]');
      if (!b) return;
      this.App.send({ type: 'canvas_bg', bg: b.dataset.bg });
    });
    r.querySelector('#cvUndo').addEventListener('click', () => this.App.send({ type: 'canvas_undo' }));
    r.querySelector('#cvClear').addEventListener('click', async () => {
      if (await this.App.confirm('Tuval ikiniz için de temizlenecek. Emin misin?', 'Temizle')) {
        this.App.send({ type: 'canvas_clear' });
      }
    });
    r.querySelector('#cvSave').addEventListener('click', () => this.saveToGallery());
  }

  updateSizePreview() {
    const el = this.root.querySelector('#cvSizePrev');
    const d = Math.max(4, this.size);
    el.style.width = el.style.height = `${d}px`;
    el.style.background = this.tool === 'eraser' ? '#ccc' : this.color;
  }

  bindPointer() {
    const cv = this.cv;
    const norm = (e) => {
      const r = cv.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
        Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      ];
    };

    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      const p = norm(e);
      const stroke = {
        id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        by: this.App.role,
        tool: this.tool,
        color: this.color,
        size: this.size,
        stamp: this.tool === 'stamp' ? this.stamp : '',
        points: [p],
      };
      if (this.tool === 'stamp') {
        this.strokes.push(stroke);
        this.App.send({ type: 'canvas_stroke', stroke, final: true });
        this.scheduleRedraw();
        IK.sound.play('pop');
        return;
      }
      this.current = stroke;
      this.scheduleRedraw();
    });

    cv.addEventListener('pointermove', (e) => {
      const p = norm(e);
      const now = performance.now();
      if (now - this.lastCursor > 70) {
        this.lastCursor = now;
        this.App.send({ type: 'canvas_cursor', x: p[0], y: p[1], active: Boolean(this.current) }, true);
      }
      if (!this.current) return;
      e.preventDefault();
      const pts = this.current.points;
      const last = pts[pts.length - 1];
      const dx = (p[0] - last[0]) * this.w;
      const dy = (p[1] - last[1]) * this.h;
      if (dx * dx + dy * dy < 4) return;
      if (pts.length >= 1000) { this.finishStroke(); return; }
      pts.push(p);
      this.scheduleRedraw();
      if (now - this.lastSend > 55) {
        this.lastSend = now;
        this.App.send({ type: 'canvas_stroke', stroke: this.current, final: false }, true);
      }
    });

    const end = () => this.finishStroke();
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => {
      this.App.send({ type: 'canvas_cursor', x: 0, y: 0, active: false, hide: true }, true);
    });
  }

  finishStroke() {
    if (!this.current) return;
    const s = this.current;
    this.current = null;
    this.strokes.push(s);
    this.App.send({ type: 'canvas_stroke', stroke: s, final: true });
    this.scheduleRedraw();
  }

  resize() {
    if (!this.wrap) return;
    const r = this.wrap.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = r.width;
    this.h = r.height;
    this.cv.width = Math.round(r.width * dpr);
    this.cv.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  scheduleRedraw() {
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.redraw();
    });
  }

  drawStroke(ctx, s, w, h) {
    const scale = w / 360;
    const pts = s.points;
    if (!pts || !pts.length) return;
    ctx.save();
    if (s.tool === 'stamp') {
      const fs = Math.max(18, s.size * 3.2) * scale;
      ctx.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of pts) ctx.fillText(s.stamp || '💗', p[0] * w, p[1] * h);
      ctx.restore();
      return;
    }
    ctx.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = s.tool === 'eraser' ? '#000' : s.color;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = s.size * scale * (s.tool === 'eraser' ? 2.2 : 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'glow') {
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 14 * scale;
    }
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0] * w, pts[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
        const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
        ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
      }
      const lp = pts[pts.length - 1];
      ctx.lineTo(lp[0] * w, lp[1] * h);
      ctx.stroke();
      if (s.tool === 'glow') {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  redraw() {
    if (!this.ctx) return;
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);
    for (const s of this.strokes) this.drawStroke(ctx, s, w, h);
    for (const s of this.live.values()) this.drawStroke(ctx, s, w, h);
    if (this.current) this.drawStroke(ctx, this.current, w, h);
  }

  applyBg() {
    if (!this.wrap) return;
    this.wrap.dataset.bg = this.bg;
    this.root.querySelectorAll('[data-bg]').forEach((b) => b.classList.toggle('active', b.dataset.bg === this.bg));
  }

  load(canvasState) {
    if (!canvasState) return;
    this.strokes = Array.isArray(canvasState.strokes) ? [...canvasState.strokes] : [];
    this.bg = canvasState.bg || 'cream';
    if (!this.mounted) return;
    this.applyBg();
    this.redraw();
    this.renderGallery(canvasState.gallery || []);
  }

  renderGallery(gallery) {
    const el = this.root && this.root.querySelector('#cvGallery');
    if (!el) return;
    if (!gallery.length) {
      el.innerHTML = `<div class="empty-mini">Henüz kaydedilmiş çizim yok. Beğendiğiniz bir çizimi ${IK.icon('save', 14)} ile galeriye ekleyin.</div>`;
      return;
    }
    el.innerHTML = gallery.map((g) => `
      <a class="gallery-item" href="${g.url}" target="_blank" rel="noopener">
        <img src="${g.url}" alt="Çizim" loading="lazy">
        <span class="gi-meta" style="--c:${g.by === 'a' ? 'var(--pa)' : 'var(--pb)'}">${this.App.esc(this.App.nameOf(g.by))} · ${this.App.timeAgo(g.at)}</span>
      </a>`).join('');
  }

  saveToGallery() {
    if (!this.strokes.length) {
      this.App.toast('Önce bir şeyler çizin 🎨');
      return;
    }
    const out = document.createElement('canvas');
    const W = 900;
    const H = Math.round(W * (this.h / this.w));
    out.width = W;
    out.height = H;
    const c = out.getContext('2d');
    // Çizim katmanı ayrı (silgi arka planı silmesin)
    const layer = document.createElement('canvas');
    layer.width = W;
    layer.height = H;
    const lc = layer.getContext('2d');
    for (const s of this.strokes) this.drawStroke(lc, s, W, H);

    c.fillStyle = (CANVAS_BGS[this.bg] || CANVAS_BGS.cream).color;
    c.fillRect(0, 0, W, H);
    if (this.bg === 'grid') {
      c.strokeStyle = 'rgba(110,74,142,0.12)';
      c.lineWidth = 1.5;
      const step = W / 18;
      for (let x = step; x < W; x += step) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      for (let y = step; y < H; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    }
    c.drawImage(layer, 0, 0);
    const dataUrl = out.toDataURL('image/jpeg', 0.88);
    this.App.send({ type: 'canvas_save', dataUrl });
    this.App.toast('Çizim galeriye kaydediliyor…');
  }

  updatePresence() {
    if (!this.root) return;
    const live = this.root.querySelector('#cvLive');
    const txt = this.root.querySelector('#cvLiveText');
    if (!live || !this.App.state) return;
    const online = this.App.isPartnerOnline();
    live.classList.toggle('on', online);
    txt.textContent = online ? `${this.App.nameOf(this.App.other)} çevrimiçi` : `${this.App.nameOf(this.App.other)} çevrimdışı`;
  }

  onMessage(msg) {
    switch (msg.type) {
      case 'canvas_stroke': {
        const s = msg.stroke;
        if (msg.final) {
          this.live.delete(s.id);
          if (!this.strokes.some((x) => x.id === s.id)) this.strokes.push(s);
          if (this.App.state) this.App.state.canvas.strokes = this.strokes;
        } else {
          this.live.set(s.id, s);
        }
        this.scheduleRedraw();
        break;
      }
      case 'canvas_cursor': {
        if (!this.cursorEl) break;
        if (msg.hide) { this.cursorEl.classList.remove('show'); break; }
        this.cursorEl.classList.add('show');
        this.cursorEl.classList.toggle('drawing', msg.active);
        this.cursorEl.style.left = `${msg.x * 100}%`;
        this.cursorEl.style.top = `${msg.y * 100}%`;
        this.cursorEl.style.setProperty('--c', msg.role === 'a' ? 'var(--pa)' : 'var(--pb)');
        this.cursorEl.querySelector('.pc-name').textContent = this.App.nameOf(msg.role);
        clearTimeout(this.cursorTimer);
        this.cursorTimer = setTimeout(() => this.cursorEl.classList.remove('show'), 2500);
        break;
      }
      case 'canvas_sync':
        if (this.App.state) this.App.state.canvas = msg.canvas;
        this.live.clear();
        this.load(msg.canvas);
        break;
      case 'canvas_clear':
        this.strokes = [];
        this.live.clear();
        if (this.App.state) this.App.state.canvas.strokes = [];
        this.redraw();
        if (msg.by !== this.App.role) this.App.toast(`${this.App.nameOf(msg.by)} tuvali temizledi 🧽`);
        break;
      case 'canvas_bg':
        this.bg = msg.bg;
        if (this.App.state) this.App.state.canvas.bg = msg.bg;
        this.applyBg();
        break;
      case 'canvas_saved':
        if (this.App.state) {
          Object.assign(this.App.state.canvas, {
            snapshot: msg.snapshot, snapshotBy: msg.snapshotBy, snapshotAt: msg.snapshotAt, gallery: msg.gallery,
          });
        }
        this.renderGallery(msg.gallery || []);
        break;
    }
  }
};
