(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SESSION_KEY = 'ikimiz_session';
  const POKES = {
    kiss: { emoji: '💋', label: 'Öpücük', text: 'sana bir öpücük gönderdi' },
    hug: { emoji: '🤗', label: 'Sarıl', text: 'sana sarıldı' },
    miss: { emoji: '🥺', label: 'Özledim', text: 'seni çok özledi' },
    heart: { emoji: '💜', label: 'Kalp', text: 'sana kalp gönderdi' },
    remind: { emoji: '⏰', label: 'Hatırlat', text: 'günün sorusunu cevaplamanı bekliyor' },
  };
  const EVENT_ICONS = { ring: '💍', plane: '✈️', cake: '🎂', heart: '💜', gift: '🎁' };
  const MILESTONES = [7, 30, 50, 100, 150, 200, 250, 300, 365, 400, 500, 600, 700, 730, 800, 900, 1000, 1095, 1200, 1461, 1500, 1826, 2000, 2500, 3000, 3650, 5000];

  // ─── Helpers ────────────────────────────────────────────────────────────────
  function todayKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function daysBetween(a, b) {
    const da = new Date(`${a}T00:00:00`);
    const db = new Date(`${b}T00:00:00`);
    return Math.round((db - da) / 86400000);
  }
  function formatDate(key, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
    if (!key) return '';
    const d = new Date(key.length <= 10 ? `${key}T00:00:00` : key);
    return d.toLocaleDateString('tr-TR', opts);
  }
  function timeAgo(iso) {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 45) return 'az önce';
    if (s < 3600) return `${Math.round(s / 60)} dk önce`;
    if (s < 86400) return `${Math.round(s / 3600)} sa önce`;
    if (s < 86400 * 30) return `${Math.round(s / 86400)} gün önce`;
    return formatDate(iso);
  }
  function haversine(a, b) {
    const R = 6371;
    const toR = (x) => (x * Math.PI) / 180;
    const dLat = toR(b.lat - a.lat);
    const dLng = toR(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function fileToDataUrl(file, maxSide = 1280, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }
  function cityOptions(selected = 'İstanbul') {
    return IK.CITIES.map((c) => `<option value="${esc(c[0])}" ${c[0] === selected ? 'selected' : ''}>${esc(c[0])}</option>`).join('');
  }

  // ─── Session ────────────────────────────────────────────────────────────────
  function loadSession() {
    const p = new URLSearchParams(location.search);
    if (p.get('code') && p.get('token')) {
      const s = { code: p.get('code').toUpperCase(), token: p.get('token') };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); // sadece bu sekme (demo partner)
      history.replaceState(null, '', '/');
      return s;
    }
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }
  function saveSession(s) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  // ─── App core ───────────────────────────────────────────────────────────────
  const App = {
    state: null,
    role: null,
    session: null,
    ws: null,
    currentView: 'home',
    esc,
    formatDate,
    timeAgo,
    get other() { return this.role === 'a' ? 'b' : 'a'; },
    me() { return this.state && this.state.partners[this.role]; },
    partner() { return this.state && this.state.partners[this.other]; },
    nameOf(r) {
      const p = this.state && this.state.partners[r];
      if (p && p.name) return p.name;
      return r === this.role ? 'Sen' : 'Partnerin';
    },
    isPartnerOnline() { return Boolean(this.state && this.state.presence && this.state.presence[this.other]); },
    send(obj, silent = false) {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify(obj));
        return true;
      }
      if (!silent) this.toast('Bağlantı bekleniyor… ⏳');
      return false;
    },
    toast(msg, ms = 2600) {
      const el = document.createElement('div');
      el.className = 'toast';
      el.innerHTML = esc(msg);
      $('#toasts').appendChild(el);
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
    },
    confirm(message, okLabel = 'Tamam') {
      return new Promise((resolve) => {
        openSheet(`
          <h3>Emin misin?</h3>
          <p class="sheet-sub" style="margin-top:0">${esc(message)}</p>
          <div class="sheet-actions">
            <button class="btn btn-ghost" data-act="no">Vazgeç</button>
            <button class="btn btn-danger" data-act="yes">${esc(okLabel)}</button>
          </div>`, (body) => {
          body.querySelector('[data-act=no]').onclick = () => { closeSheet(); resolve(false); };
          body.querySelector('[data-act=yes]').onclick = () => { closeSheet(); resolve(true); };
        }, () => resolve(false));
      });
    },
    markBadge(view) {
      if (this.currentView === view) return;
      const b = $(`#tabbar [data-view=${view}]`);
      if (b) b.classList.add('has-badge');
    },
    confetti() {
      const colors = ['#F2895F', '#5AA6A0', '#6E4A8E', '#F5C04A', '#E8566C', '#B98AE0'];
      for (let i = 0; i < 70; i++) {
        const c = document.createElement('i');
        c.className = 'confetti';
        c.style.left = `${Math.random() * 100}vw`;
        c.style.background = colors[i % colors.length];
        c.style.animationDuration = `${1.6 + Math.random() * 1.6}s`;
        c.style.animationDelay = `${Math.random() * 0.4}s`;
        document.body.appendChild(c);
        setTimeout(() => c.remove(), 3800);
      }
    },
    openMemoryForm: (prefill) => openMemoryForm(prefill),
  };
  window.App = App;

  const canvasMod = new IK.SharedCanvas(App);
  const mapMod = new IK.MemoryMap(App);
  const gamesMod = new IK.Games(App);
  let memView = 'map';

  // ─── Sheet ──────────────────────────────────────────────────────────────────
  let sheetOnClose = null;
  function openSheet(html, bind, onClose) {
    $('#sheetBody').innerHTML = html;
    $('#sheetBackdrop').classList.remove('hidden');
    sheetOnClose = onClose || null;
    if (bind) bind($('#sheetBody'));
  }
  function closeSheet(triggerCb = false) {
    $('#sheetBackdrop').classList.add('hidden');
    $('#sheetBody').innerHTML = '';
    const cb = sheetOnClose;
    sheetOnClose = null;
    if (triggerCb && cb) cb();
  }
  $('#sheetBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'sheetBackdrop') closeSheet(true);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#sheetBackdrop').classList.contains('hidden')) closeSheet(true);
  });

  // ─── Onboarding ─────────────────────────────────────────────────────────────
  function showOnboarding(prefillCode) {
    $('#app').classList.add('hidden');
    $('#onboarding').classList.remove('hidden');
    $('#obHero').innerHTML = IK.moodSVG('loved', 110) + IK.moodSVG('happy', 100);
    $$('.city-select').forEach((s) => { s.innerHTML = cityOptions(); });
    const sd = $('#obCreate [name=startDate]');
    sd.max = todayKey();
    if (!sd.value) {
      const d = new Date(); d.setMonth(d.getMonth() - 6);
      sd.value = todayKey(d);
    }
    if (prefillCode) {
      showObStep('join');
      $('#obJoin [name=code]').value = prefillCode;
      $('#obJoin [name=name]').focus();
    } else {
      showObStep('choose');
    }
  }
  function showObStep(step) {
    $('#obChoose').classList.toggle('hidden', step !== 'choose');
    $('#obCreate').classList.toggle('hidden', step !== 'create');
    $('#obJoin').classList.toggle('hidden', step !== 'join');
    $('#obError').classList.add('hidden');
  }
  function obError(msg) {
    const e = $('#obError');
    e.textContent = msg;
    e.classList.remove('hidden');
  }

  async function api(path, body) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Bir şeyler ters gitti');
    return data;
  }

  $('#onboarding').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ob]');
    if (!b) return;
    const act = b.dataset.ob;
    if (act === 'back') return showObStep('choose');
    if (act === 'create' || act === 'join') return showObStep(act);
    if (act === 'demo') {
      b.disabled = true;
      try {
        const data = await api('/api/rooms', { demo: true, name: 'Ece' });
        startSession({ code: data.code, token: data.token, partnerToken: data.partnerToken, demo: true });
        setTimeout(() => App.toast('Demo hazır! Partner görünümü için Ayarlar → “Partner olarak aç” 💡', 4500), 800);
      } catch (err) {
        obError(err.message);
      } finally {
        b.disabled = false;
      }
    }
  });

  $('#obCreate').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const city = IK.findCity(f.get('city'));
    try {
      const data = await api('/api/rooms', {
        name: f.get('name'), startDate: f.get('startDate'),
        city: city ? city[0] : f.get('city'), lat: city ? city[1] : undefined, lng: city ? city[2] : undefined,
      });
      startSession({ code: data.code, token: data.token });
    } catch (err) {
      obError(err.message);
    }
  });

  $('#obJoin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const city = IK.findCity(f.get('city'));
    try {
      const data = await api('/api/rooms/join', {
        code: String(f.get('code')).toUpperCase().trim(), name: f.get('name'),
        city: city ? city[0] : f.get('city'), lat: city ? city[1] : undefined, lng: city ? city[2] : undefined,
      });
      startSession({ code: data.code, token: data.token });
      setTimeout(() => { App.confetti(); IK.sound.play('unlock'); App.toast('Eşleştiniz! 💜'); }, 600);
    } catch (err) {
      obError(err.message);
    }
  });

  function startSession(s) {
    App.session = s;
    saveSession(s);
    $('#onboarding').classList.add('hidden');
    $('#app').classList.remove('hidden');
    connect();
  }

  function logout() {
    clearSession();
    if (App.ws) { App.ws.onclose = null; App.ws.close(); }
    App.ws = null;
    App.state = null;
    App.session = null;
    closeSheet();
    showOnboarding();
  }

  // ─── WebSocket ──────────────────────────────────────────────────────────────
  let retry = 0;
  let reconnectTimer = null;
  function connect() {
    clearTimeout(reconnectTimer);
    if (App.ws) { App.ws.onclose = null; try { App.ws.close(); } catch (_) {} }
    setConn('wait');
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    App.ws = ws;
    ws.onopen = () => {
      retry = 0;
      ws.send(JSON.stringify({ type: 'auth', code: App.session.code, token: App.session.token }));
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch (_) { return; }
      handleMessage(msg);
    };
    ws.onclose = () => {
      setConn('off');
      if (!App.session) return;
      reconnectTimer = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
    };
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && App.session && (!App.ws || App.ws.readyState > 1)) connect();
  });

  function setConn(st) {
    const el = $('#conn');
    el.classList.toggle('on', st === 'on');
    el.classList.toggle('off', st === 'off');
    el.querySelector('.conn-text').textContent = st === 'on' ? 'Canlı' : st === 'off' ? 'Çevrimdışı' : 'Bağlanıyor';
  }

  function notify(title, body) {
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body, icon: '/icon.svg' }); } catch (_) {}
    }
  }

  function handleMessage(msg) {
    switch (msg.type) {
      case 'auth_error':
        App.toast(msg.message || 'Oturum geçersiz');
        logout();
        break;

      case 'room_state': {
        const first = !App.state;
        const hadPartner = App.state && App.state.partners.b;
        App.state = msg.state;
        App.role = msg.state.myRole;
        setConn('on');
        if (first) {
          renderAllStatic();
        }
        if (!hadPartner && App.state.partners.b && !first && App.role === 'a') {
          App.confetti();
          IK.sound.play('unlock');
          App.toast(`${App.state.partners.b.name} katıldı! Artık eşleştiniz 💜`, 4000);
        }
        renderAll();
        break;
      }

      case 'presence':
        if (!App.state) break;
        {
          const wasOnline = App.isPartnerOnline();
          App.state.presence = msg.presence;
          if (!wasOnline && App.isPartnerOnline() && App.partner()) {
            App.toast(`${App.partner().name} şimdi çevrimiçi 🟢`);
          }
        }
        renderHome();
        canvasMod.updatePresence();
        break;

      case 'mood_updated': {
        const p = App.state.partners[msg.role];
        if (!p) break;
        p.mood = msg.mood;
        p.moodNote = msg.note;
        p.moodUpdatedAt = msg.updatedAt;
        if (msg.role !== App.role) {
          const m = IK.moodInfo(msg.mood);
          App.toast(`${p.name} şu an: ${m.label}${msg.note ? ` — “${msg.note}”` : ''}`);
          IK.sound.play('chime');
          notify('İkimiz', `${p.name} ruh halini güncelledi: ${m.label}`);
        }
        renderHome();
        break;
      }

      case 'love_note_updated':
        App.state.loveNote = msg.loveNote;
        if (msg.loveNote.by !== App.role) {
          App.toast(`${App.nameOf(msg.loveNote.by)} yeni bir not bıraktı 📝`);
          IK.sound.play('chime');
          notify('İkimiz', `Yeni not: ${msg.loveNote.text}`);
        }
        renderHome();
        break;

      case 'poke_received':
        if (msg.poke.by !== App.role) {
          showPoke(msg.poke);
          const pk = POKES[msg.poke.kind] || POKES.heart;
          notify('İkimiz', `${App.nameOf(msg.poke.by)} ${pk.text} ${pk.emoji}`);
        }
        break;

      case 'canvas_stroke':
      case 'canvas_cursor':
      case 'canvas_sync':
      case 'canvas_clear':
      case 'canvas_bg':
      case 'canvas_saved':
        if (!canvasMod.mounted) {
          // Tuval açılmamışsa yalnızca durumu güncelle
          if (msg.type === 'canvas_stroke' && msg.final) App.state.canvas.strokes.push(msg.stroke);
          if (msg.type === 'canvas_sync') App.state.canvas = msg.canvas;
          if (msg.type === 'canvas_clear') App.state.canvas.strokes = [];
          if (msg.type === 'canvas_bg') App.state.canvas.bg = msg.bg;
          if (msg.type === 'canvas_saved') Object.assign(App.state.canvas, { snapshot: msg.snapshot, snapshotBy: msg.snapshotBy, snapshotAt: msg.snapshotAt, gallery: msg.gallery });
        } else {
          canvasMod.onMessage(msg);
        }
        if (msg.type === 'canvas_stroke' && msg.final) App.markBadge('canvas');
        if (msg.type === 'canvas_saved') {
          if (msg.snapshotBy === App.role) App.toast('Çizim galeriye kaydedildi 🖼️');
          else { App.toast(`${App.nameOf(msg.snapshotBy)} yeni bir çizim kaydetti 🎨`); App.markBadge('canvas'); }
          renderHome();
        }
        break;

      case 'question_event':
        if (msg.by !== App.role) {
          if (msg.unlocked) {
            App.toast('İkiniz de cevapladınız — cevaplar açıldı! 🔓');
            IK.sound.play('unlock');
          } else {
            App.toast(`${App.nameOf(msg.by)} günün sorusunu cevapladı. Sıra sende! 💬`);
            IK.sound.play('chime');
          }
          App.markBadge('question');
          notify('İkimiz', `${App.nameOf(msg.by)} günün sorusunu cevapladı`);
        } else if (msg.unlocked) {
          IK.sound.play('unlock');
          App.confetti();
        }
        break;

      case 'question_changed':
        App.state.customQuestion = msg.customQuestion;
        renderQuestion();
        break;

      case 'game_updated':
        gamesMod.onUpdate(msg);
        break;

      case 'game_react':
        gamesMod.showReaction(msg);
        if (msg.by !== App.role) IK.sound.play('tap');
        break;

      case 'memories_updated':
        App.state.memories = msg.memories;
        if (msg.added && msg.added.by !== App.role) {
          App.toast(`${App.nameOf(msg.added.by)} yeni bir anı ekledi: ${msg.added.title} 📍`);
          App.markBadge('memories');
          IK.sound.play('chime');
        }
        renderMemories();
        renderHome();
        break;

      case 'events_updated':
        App.state.events = msg.events;
        renderHome();
        break;
    }
  }

  // ─── Navigation ─────────────────────────────────────────────────────────────
  function go(view) {
    App.currentView = view;
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
    $$('#tabbar button').forEach((b) => {
      const on = b.dataset.view === view;
      b.classList.toggle('active', on);
      if (on) b.classList.remove('has-badge');
    });
    $('.views').scrollTop = 0;
    window.scrollTo(0, 0);
    if (view === 'canvas' && !canvasMod.mounted) canvasMod.mount($('#view-canvas'));
    if (view === 'canvas') setTimeout(() => canvasMod.resize(), 30);
    if (view === 'memories') { renderMemories(); mapMod.invalidate(); }
    if (view === 'games' && !gamesMod.root) gamesMod.mount($('#view-games'));
    if (view === 'games') gamesMod.render();
  }
  $('#tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (b) { go(b.dataset.view); IK.sound.play('tap'); }
  });

  function renderAllStatic() {
    $$('#tabbar [data-icon]').forEach((s) => { s.innerHTML = IK.icon(s.dataset.icon, 22); });
    $('#btnSettings').innerHTML = IK.icon('settings', 20);
  }
  $('#btnSettings').addEventListener('click', openSettings);

  function renderAll() {
    renderHome();
    renderQuestion();
    renderMemories();
    if (canvasMod.mounted) { canvasMod.load(App.state.canvas); canvasMod.updatePresence(); }
    if (gamesMod.root) gamesMod.render();
  }

  // ─── Avatar ─────────────────────────────────────────────────────────────────
  function avatar(role, { mood = false, online = false } = {}) {
    const p = App.state.partners[role];
    const color = role === 'a' ? 'var(--pa)' : 'var(--pb)';
    if (!p) {
      return `<div class="avatar" style="--c:#CFC6D4">?</div>`;
    }
    const inner = p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc((p.name || '?').charAt(0).toUpperCase());
    const onl = online ? `<span class="av-online ${App.state.presence && App.state.presence[role] ? 'on' : ''}"></span>` : '';
    const md = mood ? `<span class="av-mood">${IK.moodSVG(p.mood, 26)}</span>` : '';
    return `<div class="avatar" style="--c:${color}">${inner}${onl}${md}</div>`;
  }

  // ─── HOME ───────────────────────────────────────────────────────────────────
  function renderHome() {
    const s = App.state;
    if (!s) return;
    const me = App.me();
    const pt = App.partner();
    const today = todayKey();
    const days = Math.max(0, daysBetween(s.startDate, today));
    const next = MILESTONES.find((m) => m > days) || days + 100;
    const prev = [...MILESTONES].reverse().find((m) => m <= days) || 0;
    const pct = Math.min(100, Math.round(((days - prev) / Math.max(1, next - prev)) * 100));

    let html = `
      <div class="card hero">
        <div class="couple">
          ${avatar(App.role, { mood: true, online: false })}
          <div class="couple-link"><span class="beat">💜</span></div>
          ${avatar(App.other, { mood: Boolean(pt), online: Boolean(pt) })}
        </div>
        <div class="couple-names">${esc(me.name)} & ${esc(pt ? pt.name : 'Partnerin')}</div>
        <div class="days">
          <div class="days-num">${days}</div>
          <div class="days-label">gündür birlikte · ${formatDate(s.startDate)}</div>
        </div>
        <div class="milestone">
          <div class="milestone-top"><span>Sonraki dönüm noktası: ${next}. gün</span><span>${next - days} gün kaldı</span></div>
          <div class="progress"><i style="width:${pct}%"></i></div>
        </div>
      </div>`;

    if (!pt) {
      const urls = (s.serverUrls || []).map((u) => `${u}/?join=${s.code}`);
      html += `
        <div class="card invite-card">
          <b>Partnerini davet et 💌</b>
          <p class="hint">Partnerin aynı Wi‑Fi ağındayken aşağıdaki adresi açıp bu kodla katılabilir.</p>
          <div class="invite-code">${esc(s.code)}</div>
          ${urls.length ? `<div class="invite-urls">${urls.map((u) => esc(u)).join('<br>')}</div>` : ''}
          <button class="btn btn-primary btn-sm" id="btnCopyInvite">${IK.icon('copy', 16)} Davet bağlantısını kopyala</button>
        </div>`;
    }

    // Widgets
    const myMood = IK.moodInfo(me.mood);
    html += '<div class="widgets">';
    if (pt) {
      const pm = IK.moodInfo(pt.mood);
      html += `
        <div class="card widget">
          <span class="w-label">${esc(pt.name)} ${App.isPartnerOnline() ? '🟢' : ''}</span>
          <div class="w-mood">
            ${IK.moodSVG(pt.mood, 70)}
            <span class="w-mood-name">${pm.label}</span>
            ${pt.moodNote ? `<span class="w-mood-note">“${esc(pt.moodNote)}”</span>` : ''}
            <span class="w-time">${timeAgo(pt.moodUpdatedAt)}</span>
          </div>
        </div>`;
    }
    html += `
      <div class="card widget clickable" id="wMyMood">
        <span class="w-label">Sen ${IK.icon('edit', 12)}</span>
        <div class="w-mood">
          ${IK.moodSVG(me.mood, 70)}
          <span class="w-mood-name">${myMood.label}</span>
          ${me.moodNote ? `<span class="w-mood-note">“${esc(me.moodNote)}”</span>` : '<span class="w-mood-note">Nasıl hissediyorsun?</span>'}
        </div>
      </div>`;

    if (pt) {
      const km = haversine(me, pt);
      const same = km < 15;
      html += `
        <div class="card widget distance">
          <span class="w-label">${IK.icon('route', 14)} Aramızdaki mesafe</span>
          ${same ? `<div class="w-big">💞</div><div class="w-sub">Aynı şehirdesiniz!</div>` : `<div class="w-big">${Math.round(km).toLocaleString('tr-TR')} <small>km</small></div>`}
          <div class="w-sub">${esc(me.city)} ↔ ${esc(pt.city)}</div>
        </div>`;
    }
    const answeredToday = s.answers[today] && s.answers[today][App.role];
    html += `
      <div class="card widget streak clickable" id="wStreak">
        <span class="w-label">${IK.icon('flame', 14)} Soru serisi</span>
        <div class="w-big"><span class="streak-flame">🔥</span> ${s.streak || 0} <small>gün</small></div>
        <div class="w-sub">${answeredToday ? 'Bugünkü soruyu cevapladın ✓' : 'Bugünün sorusu seni bekliyor'}</div>
        <div class="w-dots">${Array.from({ length: 7 }, (_, i) => `<i class="${i < Math.min(7, s.streak || 0) ? 'on' : ''}"></i>`).join('')}</div>
      </div>`;
    html += '</div>';

    // Love note
    const ln = s.loveNote;
    html += `
      <div class="card note-card">
        <span class="w-label">📝 Buzdolabı notu</span>
        <p class="note-text">${ln ? esc(ln.text) : 'Henüz not yok.'}</p>
        <div class="note-foot">
          <span>${ln ? `${esc(App.nameOf(ln.by))} · ${timeAgo(ln.updatedAt)}` : ''}</span>
          <button class="btn btn-sm btn-soft" id="btnNote">${IK.icon('edit', 14)} Yeni not</button>
        </div>
      </div>`;

    // Pokes
    if (pt) {
      html += `<div class="section-title">${IK.icon('heart', 18)} ${esc(pt.name)}'e küçük bir dokunuş</div>
        <div class="poke-row">
          ${['kiss', 'hug', 'miss', 'heart'].map((k) => `<button class="poke-btn" data-poke="${k}"><span>${POKES[k].emoji}</span>${POKES[k].label}</button>`).join('')}
        </div>`;
    }

    // Canvas snapshot + random memory
    const mems = s.memories || [];
    const randMem = mems.length ? mems[(new Date().getDate() + mems.length) % mems.length] : null;
    html += `<div class="mini-widgets">
      <div class="card snap-widget" id="wSnap">
        ${s.canvas && s.canvas.snapshot
          ? `<img src="${esc(s.canvas.snapshot)}" alt="Son çizim"><span class="w-label">🎨 Son çizim</span>`
          : `<div class="snap-empty"><span style="font-size:30px">🎨</span>Birlikte ilk çiziminizi yapın</div>`}
      </div>
      <div class="card widget mem-widget" id="wMem">
        <span class="w-label">📍 Bir anı</span>
        ${randMem
          ? `<div class="mw-ago">${timeAgo(randMem.date + 'T12:00:00')}</div>
             <div class="mw-title">${esc(randMem.title)}</div>
             <div class="w-sub">${esc(randMem.location)}</div>`
          : `<div class="w-sub">Henüz anı eklenmedi. İlk anınızı haritaya iğneleyin!</div>`}
      </div>
    </div>`;

    // Events
    const upcoming = (s.events || [])
      .map((e) => ({ ...e, left: daysBetween(today, e.date) }))
      .filter((e) => e.left >= 0)
      .sort((a, b) => a.left - b.left);
    html += `<div class="section-title">${IK.icon('calendar', 18)} Geri sayım <span class="spacer"></span>
      <button class="btn btn-sm btn-soft" id="btnAddEvent">${IK.icon('plus', 14)} Ekle</button></div>
      <div class="event-list">
        ${upcoming.length ? upcoming.map((e) => `
          <div class="event">
            <div class="event-ic">${EVENT_ICONS[e.icon] || '💜'}</div>
            <div class="event-info"><div class="event-title">${esc(e.title)}</div><div class="event-date">${formatDate(e.date)}</div></div>
            <div class="event-count">${e.left === 0 ? '<b>🎉</b><small>Bugün!</small>' : `<b>${e.left}</b><small>gün</small>`}</div>
            <button class="del" data-del-event="${esc(e.id)}" aria-label="Sil">${IK.icon('x', 16)}</button>
          </div>`).join('') : '<div class="empty-mini">Yaklaşan bir gününüz yok. Yıl dönümü, tatil ya da buluşma ekleyin.</div>'}
      </div>`;

    const root = $('#view-home');
    root.innerHTML = html;

    // Bind
    const mm = $('#wMyMood', root); if (mm) mm.onclick = openMoodPicker;
    const ws = $('#wStreak', root); if (ws) ws.onclick = () => go('question');
    const wsn = $('#wSnap', root); if (wsn) wsn.onclick = () => go('canvas');
    const wm = $('#wMem', root); if (wm) wm.onclick = () => go('memories');
    $('#btnNote', root).onclick = openNoteEditor;
    $('#btnAddEvent', root).onclick = openEventForm;
    const ci = $('#btnCopyInvite', root);
    if (ci) ci.onclick = () => copyText(((s.serverUrls || [])[0] || location.origin) + `/?join=${s.code}`);
    $$('[data-poke]', root).forEach((b) => {
      b.onclick = () => {
        if (App.send({ type: 'poke', kind: b.dataset.poke })) {
          IK.sound.play('pop');
          IK.sound.vibrate(30);
          burstFrom(b, POKES[b.dataset.poke].emoji);
          App.toast(`${POKES[b.dataset.poke].emoji} gönderildi!`, 1500);
        }
      };
    });
    $$('[data-del-event]', root).forEach((b) => {
      b.onclick = async () => {
        if (await App.confirm('Bu geri sayım silinsin mi?', 'Sil')) App.send({ type: 'event_delete', id: b.dataset.delEvent });
      };
    });
  }

  function copyText(text) {
    const done = () => App.toast('Kopyalandı 📋');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (_) { App.toast(text, 5000); }
    ta.remove();
  }

  function burstFrom(el, emoji, count = 9) {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'burst';
      s.textContent = emoji;
      s.style.left = `${r.left + r.width / 2 - 14}px`;
      s.style.top = `${r.top + r.height / 2 - 14}px`;
      const ang = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 90;
      s.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      s.style.setProperty('--dy', `${Math.sin(ang) * dist - 60}px`);
      s.style.setProperty('--rot', `${Math.random() * 60 - 30}deg`);
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1700);
    }
  }

  function showPoke(poke) {
    const pk = POKES[poke.kind] || POKES.heart;
    const ov = $('#pokeOverlay');
    ov.innerHTML = `<div class="poke-center"><div class="pe">${pk.emoji}</div><div class="pt">${esc(App.nameOf(poke.by))} ${pk.text}</div></div>`;
    ov.classList.remove('hidden');
    IK.sound.play('poke');
    IK.sound.vibrate([60, 40, 60]);
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('span');
      s.className = 'burst';
      s.textContent = pk.emoji;
      s.style.left = `${window.innerWidth / 2 - 14}px`;
      s.style.top = `${window.innerHeight / 2 - 14}px`;
      const ang = (i / 18) * Math.PI * 2;
      const dist = 140 + Math.random() * 120;
      s.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      s.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
      s.style.setProperty('--rot', `${Math.random() * 90 - 45}deg`);
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1700);
    }
    clearTimeout(showPoke.t);
    showPoke.t = setTimeout(() => ov.classList.add('hidden'), 2200);
  }

  // ─── Mood picker ────────────────────────────────────────────────────────────
  function openMoodPicker() {
    const me = App.me();
    let sel = me.mood;
    openSheet(`
      <h3>Şu an nasıl hissediyorsun?</h3>
      <p class="sheet-sub">${esc(App.nameOf(App.other))} anında görecek.</p>
      <div class="mood-grid">
        ${IK.MOODS.map((m) => `<button class="mood-opt ${m.key === sel ? 'active' : ''}" data-mood="${m.key}">${IK.moodSVG(m.key, 56)}${m.label}</button>`).join('')}
      </div>
      <label>Kısa bir not (isteğe bağlı)<input id="moodNote" maxlength="80" placeholder="Örn. Kahve molası ☕" value="${esc(me.moodNote || '')}"></label>
      <button class="btn btn-primary btn-lg" id="moodSave">Paylaş</button>
    `, (body) => {
      body.querySelector('.mood-grid').onclick = (e) => {
        const b = e.target.closest('[data-mood]');
        if (!b) return;
        sel = b.dataset.mood;
        $$('.mood-opt', body).forEach((x) => x.classList.toggle('active', x === b));
        IK.sound.play('tap');
      };
      body.querySelector('#moodSave').onclick = () => {
        if (App.send({ type: 'mood_update', mood: sel, note: body.querySelector('#moodNote').value })) {
          closeSheet();
          IK.sound.play('pop');
        }
      };
    });
  }

  function openNoteEditor() {
    openSheet(`
      <h3>Buzdolabına not bırak 📝</h3>
      <p class="sheet-sub">Ana ekranda ikinizin de göreceği küçük bir not.</p>
      <textarea id="noteText" maxlength="160" placeholder="Bugün seni düşündüm…"></textarea>
      <button class="btn btn-primary btn-lg" id="noteSave">Notu as</button>
    `, (body) => {
      const ta = body.querySelector('#noteText');
      setTimeout(() => ta.focus(), 100);
      body.querySelector('#noteSave').onclick = () => {
        const t = ta.value.trim();
        if (!t) return;
        if (App.send({ type: 'love_note', text: t })) closeSheet();
      };
    });
  }

  function openEventForm() {
    let icon = 'heart';
    openSheet(`
      <h3>Geri sayım ekle</h3>
      <label>Başlık<input id="evTitle" maxlength="60" placeholder="Örn. Konser gecesi"></label>
      <label>Tarih<input id="evDate" type="date" min="${todayKey()}" value="${todayKey()}"></label>
      <div class="icon-grid" id="evIcons">
        ${Object.entries(EVENT_ICONS).map(([k, v]) => `<button data-icon="${k}" class="${k === icon ? 'active' : ''}">${v}</button>`).join('')}
      </div>
      <button class="btn btn-primary btn-lg" id="evSave">Ekle</button>
    `, (body) => {
      body.querySelector('#evIcons').onclick = (e) => {
        const b = e.target.closest('[data-icon]');
        if (!b) return;
        icon = b.dataset.icon;
        $$('#evIcons button', body).forEach((x) => x.classList.toggle('active', x === b));
      };
      body.querySelector('#evSave').onclick = () => {
        const title = body.querySelector('#evTitle').value.trim();
        const date = body.querySelector('#evDate').value;
        if (!title || !date) return App.toast('Başlık ve tarih gerekli');
        if (App.send({ type: 'event_add', title, date, icon })) closeSheet();
      };
    });
  }

  // ─── QUESTION ───────────────────────────────────────────────────────────────
  let composerMode = 'text';
  let pendingPhoto = null;
  let recorder = null;
  let recChunks = [];
  let recStart = 0;
  let recTimer = null;
  let pendingVoice = null;

  function questionIdxFor(dateKey) {
    const s = App.state;
    const entry = s.answers[dateKey];
    if (entry && entry.questionId !== null && entry.questionId !== undefined) return entry.questionId;
    if (dateKey === todayKey() && s.customQuestion && s.customQuestion.date === dateKey) return s.customQuestion.idx;
    return IK.dailyQuestionIndex(dateKey, s.code);
  }

  function renderAnswer(ans, role, extraClass = '') {
    const color = role === 'a' ? 'var(--pa)' : 'var(--pb)';
    const who = role === App.role ? 'Senin cevabın' : `${esc(App.nameOf(role))}'in cevabı`;
    if (ans.locked) {
      return `<div class="answer locked" style="--c:${color}">
        <div class="blur-lines"><i style="width:90%"></i><i style="width:75%"></i><i style="width:60%"></i></div>
        <div class="lock-msg">${IK.icon('lock', 22)}<span>${esc(App.nameOf(role))} cevapladı!</span><small>Görmek için önce sen cevapla</small></div>
      </div>`;
    }
    let body = '';
    if (ans.type === 'text') body = `<p>${esc(ans.text)}</p>`;
    else if (ans.type === 'photo') body = `<img src="${esc(ans.url)}" alt="Fotoğraf cevap">${ans.text ? `<p>${esc(ans.text)}</p>` : ''}`;
    else if (ans.type === 'voice') body = `<audio controls preload="metadata" src="${esc(ans.url)}"></audio>`;
    return `<div class="answer ${extraClass}" style="--c:${color}">
      <div class="answer-head"><span>${who}</span><span>${timeAgo(ans.at)}</span></div>${body}</div>`;
  }

  function renderQuestion() {
    const s = App.state;
    if (!s) return;
    const root = $('#view-question');
    const today = todayKey();
    const qIdx = questionIdxFor(today);
    const q = IK.QUESTIONS[qIdx % IK.QUESTIONS.length];
    const cat = IK.QUESTION_CATEGORIES[q.c];
    const entry = s.answers[today] || {};
    const mine = entry[App.role];
    const theirs = entry[App.other];
    const pt = App.partner();
    const canChange = !mine && !theirs;
    const bothUnlocked = mine && theirs && !theirs.locked;

    let html = `
      <div>
        <h2 class="view-title">Günün Sorusu</h2>
        <p class="view-sub">Gizli cevap: partnerinin cevabını görmek için önce sen cevapla.</p>
      </div>
      <div class="card q-card">
        <div class="q-top">
          <span class="chip">${cat.emoji} ${cat.label}</span>
          <span class="q-date">${formatDate(today, { day: 'numeric', month: 'long', weekday: 'long' })}</span>
        </div>
        <p class="q-text">${esc(q.q)}</p>
        ${canChange ? `<div class="q-actions"><button class="btn btn-sm btn-ghost" id="qShuffle">${IK.icon('shuffle', 14)} Başka soru</button></div>` : ''}
      </div>
      <div class="q-status">
        <div class="q-person">${avatar(App.role)}<div><b>Sen</b><small class="${mine ? 'ok' : ''}">${mine ? '✓ Cevapladın' : 'Bekleniyor'}</small></div></div>
        <div class="q-person">${avatar(App.other)}<div><b>${esc(pt ? pt.name : 'Partnerin')}</b><small class="${theirs ? 'ok' : ''}">${theirs ? '✓ Cevapladı' : 'Bekleniyor'}</small></div></div>
      </div>`;

    if (!mine) {
      if (theirs) html += renderAnswer(theirs, App.other);
      html += `
        <div class="card composer">
          <div class="comp-tabs" id="compTabs">
            <button data-mode="text" class="${composerMode === 'text' ? 'active' : ''}">${IK.icon('text', 16)} Yazı</button>
            <button data-mode="photo" class="${composerMode === 'photo' ? 'active' : ''}">${IK.icon('camera', 16)} Fotoğraf</button>
            <button data-mode="voice" class="${composerMode === 'voice' ? 'active' : ''}">${IK.icon('mic', 16)} Ses</button>
          </div>
          <div id="compBody"></div>
          <button class="btn btn-primary btn-lg" id="qSend">${IK.icon('send', 18)} Cevabı gönder</button>
        </div>`;
    } else {
      html += renderAnswer(mine, App.role);
      if (theirs) {
        html += renderAnswer(theirs, App.other, bothUnlocked ? 'unlock-anim' : '');
      } else {
        html += `<div class="waiting">
          <span style="font-size:34px">⏳</span>
          ${pt ? `${esc(pt.name)} henüz cevaplamadı. Cevapladığında burada açılacak.` : 'Partnerin katıldığında cevabını burada göreceksin.'}
          ${pt ? `<button class="btn btn-sm btn-soft" id="qRemind">⏰ Nazikçe hatırlat</button>` : ''}
        </div>`;
      }
    }

    // History
    const past = Object.entries(s.answers)
      .filter(([k, v]) => k !== today && (v.a || v.b))
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 30);
    html += `<div class="section-title">${IK.icon('list', 18)} Geçmiş sorular</div>`;
    if (!past.length) {
      html += '<div class="empty-mini">Cevapladığınız sorular burada birikecek.</div>';
    } else {
      html += past.map(([k, v]) => {
        const pq = IK.QUESTIONS[questionIdxFor(k) % IK.QUESTIONS.length];
        const parts = ['a', 'b'].filter((r) => v[r]).map((r) => renderAnswer(v[r], r)).join('');
        return `<details class="history-item"><summary><span class="h-date">${formatDate(k, { day: 'numeric', month: 'short' })}</span><span class="h-q">${esc(pq.q)}</span></summary><div class="h-body">${parts}</div></details>`;
      }).join('');
    }

    root.innerHTML = html;

    const sh = $('#qShuffle', root);
    if (sh) sh.onclick = () => {
      let n = Math.floor(Math.random() * IK.QUESTIONS.length);
      if (n === qIdx) n = (n + 1) % IK.QUESTIONS.length;
      App.send({ type: 'question_change', idx: n });
    };
    const rm = $('#qRemind', root);
    if (rm) rm.onclick = () => { if (App.send({ type: 'poke', kind: 'remind' })) App.toast('Hatırlatma gönderildi ⏰'); };

    if (!mine) {
      $('#compTabs', root).onclick = (e) => {
        const b = e.target.closest('[data-mode]');
        if (!b) return;
        composerMode = b.dataset.mode;
        $$('#compTabs button', root).forEach((x) => x.classList.toggle('active', x === b));
        renderComposerBody();
      };
      renderComposerBody();
      $('#qSend', root).onclick = () => sendAnswer(qIdx);
    }
  }

  function renderComposerBody() {
    const el = $('#compBody');
    if (!el) return;
    if (composerMode === 'text') {
      const prev = el.dataset.text || '';
      el.innerHTML = `<textarea id="ansText" maxlength="600" placeholder="İçinden geldiği gibi yaz…">${esc(prev)}</textarea>`;
      $('#ansText').oninput = (e) => { el.dataset.text = e.target.value; };
    } else if (composerMode === 'photo') {
      el.innerHTML = `
        <label class="photo-pick" id="photoPick">
          ${pendingPhoto ? `<img src="${pendingPhoto}" alt="">` : `${IK.icon('camera', 30)}<span>Fotoğraf seç ya da çek</span>`}
          <input type="file" accept="image/*" id="photoInput" hidden>
        </label>
        <input id="photoCaption" maxlength="200" placeholder="Kısa bir açıklama (isteğe bağlı)" style="margin-top:10px">`;
      $('#photoInput').onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          pendingPhoto = await fileToDataUrl(f);
          renderComposerBody();
        } catch (_) {
          App.toast('Fotoğraf okunamadı');
        }
      };
    } else {
      const supported = window.isSecureContext && navigator.mediaDevices && window.MediaRecorder;
      if (!supported) {
        el.innerHTML = `<div class="rec"><span style="font-size:34px">🎙️</span><p class="rec-hint">Tarayıcılar ses kaydına yalnızca güvenli bağlantıda (localhost veya HTTPS) izin verir.<br>Bu cihazda yazı veya fotoğraf ile cevap verebilirsin.</p></div>`;
        return;
      }
      el.innerHTML = `
        <div class="rec">
          <button class="rec-btn ${recorder ? 'recording' : ''}" id="recBtn">${IK.icon(recorder ? 'stop' : 'mic', 30)}</button>
          <span class="rec-time" id="recTime">${pendingVoice ? `${pendingVoice.duration} sn` : '0:00'}</span>
          ${pendingVoice ? `<audio controls src="${pendingVoice.url}"></audio><button class="btn btn-link" id="recRedo">Yeniden kaydet</button>` : '<span class="rec-hint">Kaydı başlatmak için dokun (en fazla 2 dakika)</span>'}
        </div>`;
      $('#recBtn').onclick = toggleRecording;
      const redo = $('#recRedo');
      if (redo) redo.onclick = () => { pendingVoice = null; renderComposerBody(); };
    }
  }

  async function toggleRecording() {
    if (recorder) {
      recorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recChunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size) recChunks.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(recTimer);
        const blob = new Blob(recChunks, { type: recorder.mimeType || 'audio/webm' });
        const duration = Math.max(1, Math.round((Date.now() - recStart) / 1000));
        const dataUrl = await blobToDataUrl(blob);
        pendingVoice = { dataUrl, url: URL.createObjectURL(blob), duration };
        recorder = null;
        renderComposerBody();
      };
      recorder.start();
      recStart = Date.now();
      renderComposerBody();
      recTimer = setInterval(() => {
        const sec = Math.round((Date.now() - recStart) / 1000);
        const t = $('#recTime');
        if (t) t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        if (sec >= 120 && recorder) recorder.stop();
      }, 250);
    } catch (_) {
      App.toast('Mikrofona erişilemedi 🎙️');
      recorder = null;
    }
  }

  function sendAnswer(qIdx) {
    const base = { type: 'question_answer', dateKey: todayKey(), questionId: qIdx };
    let ok = false;
    if (composerMode === 'text') {
      const t = ($('#ansText') && $('#ansText').value.trim()) || '';
      if (!t) return App.toast('Bir şeyler yaz ✍️');
      ok = App.send({ ...base, ansType: 'text', text: t });
      if (ok) $('#compBody').dataset.text = '';
    } else if (composerMode === 'photo') {
      if (!pendingPhoto) return App.toast('Önce bir fotoğraf seç 📷');
      ok = App.send({ ...base, ansType: 'photo', dataUrl: pendingPhoto, text: ($('#photoCaption') && $('#photoCaption').value) || '' });
      if (ok) pendingPhoto = null;
    } else {
      if (!pendingVoice) return App.toast('Önce ses kaydı yap 🎙️');
      ok = App.send({ ...base, ansType: 'voice', dataUrl: pendingVoice.dataUrl, duration: pendingVoice.duration });
      if (ok) pendingVoice = null;
    }
    if (ok) {
      IK.sound.play('pop');
      const btn = $('#qSend');
      if (btn) { btn.disabled = true; btn.textContent = 'Gönderiliyor…'; }
    }
  }

  // ─── MEMORIES ───────────────────────────────────────────────────────────────
  let memMounted = false;
  function renderMemories() {
    const s = App.state;
    if (!s) return;
    const root = $('#view-memories');
    if (!memMounted) {
      root.innerHTML = `
        <div class="mem-head">
          <div><h2 class="view-title">Anılarımız</h2><p class="view-sub">Haritaya dokun, oraya bir anı iğnele.</p></div>
          <button class="btn btn-accent btn-sm" id="memAdd">${IK.icon('plus', 16)} Anı ekle</button>
        </div>
        <div class="map-box" id="memMap"></div>
        <div class="map-stats" id="memStats"></div>
        <div class="section-title">${IK.icon('list', 18)} Zaman tüneli</div>
        <div class="timeline" id="memTimeline"></div>`;
      $('#memAdd', root).onclick = () => openMemoryForm();
      mapMod.mount($('#memMap', root));
      memMounted = true;
    }
    const mems = s.memories || [];
    const places = new Set(mems.map((m) => m.location)).size;
    const trips = mems.filter((m) => m.category === 'trip').length;
    $('#memStats', root).innerHTML = `
      <div class="map-stat"><b>${mems.length}</b><small>Anı</small></div>
      <div class="map-stat"><b>${places}</b><small>Yer</small></div>
      <div class="map-stat"><b>${trips}</b><small>Seyahat</small></div>`;

    const sorted = [...mems].sort((a, b) => b.date.localeCompare(a.date));
    $('#memTimeline', root).innerHTML = sorted.length ? sorted.map((m) => {
      const cat = IK.MEMORY_CATEGORIES[m.category] || IK.MEMORY_CATEGORIES.date;
      return `<article class="tl-item" style="--cc:${cat.color}">
        ${m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy">` : ''}
        <div class="tl-body">
          <div class="tl-top"><span class="chip" style="--cc:${cat.color}">${cat.emoji} ${cat.label}</span>
            <div class="tl-actions">
              <button data-focus="${esc(m.id)}" title="Haritada göster">${IK.icon('pin', 18)}</button>
              <button data-del-mem="${esc(m.id)}" title="Sil">${IK.icon('trash', 18)}</button>
            </div>
          </div>
          <div class="tl-title">${esc(m.title)}</div>
          <div class="tl-meta">${IK.icon('calendar', 13)} ${formatDate(m.date)} · ${IK.icon('pin', 13)} ${esc(m.location)}</div>
          ${m.note ? `<p class="tl-note">${esc(m.note)}</p>` : ''}
          <div class="tl-foot"><span class="by" style="--c:${m.by === 'a' ? 'var(--pa)' : 'var(--pb)'}">${esc(App.nameOf(m.by))} ekledi</span><span>${timeAgo(m.date + 'T12:00:00')}</span></div>
        </div>
      </article>`;
    }).join('') : '<div class="empty-mini">İlk anınızı ekleyin: ilk buluşma, ilk tatil, favori kafeniz…</div>';

    $$('[data-focus]', root).forEach((b) => {
      b.onclick = () => {
        const m = mems.find((x) => x.id === b.dataset.focus);
        if (m) { $('.views').scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }); mapMod.focus(m.lat, m.lng); }
      };
    });
    $$('[data-del-mem]', root).forEach((b) => {
      b.onclick = async () => {
        if (await App.confirm('Bu anı ikiniz için de silinecek.', 'Sil')) App.send({ type: 'memory_delete', id: b.dataset.delMem });
      };
    });

    mapMod.render(mems, s.partners);
  }

  function openMemoryForm(prefill = {}) {
    let photo = null;
    const hasPoint = Number.isFinite(prefill.lat);
    const me = App.me();
    openSheet(`
      <h3>Yeni anı 📍</h3>
      <label>Başlık<input id="mTitle" maxlength="80" placeholder="Örn. Sahilde ilk kahvaltımız"></label>
      <div class="row2">
        <label>Tarih<input id="mDate" type="date" max="${todayKey()}" value="${todayKey()}"></label>
        <label>Tür<select id="mCat">${Object.entries(IK.MEMORY_CATEGORIES).map(([k, v]) => `<option value="${k}" ${k === 'date' ? 'selected' : ''}>${v.emoji} ${v.label}</option>`).join('')}</select></label>
      </div>
      <label>Yer adı<input id="mLoc" maxlength="80" placeholder="Örn. Moda Sahili"></label>
      ${hasPoint
        ? `<p class="hint">📍 Haritadan seçilen nokta: ${prefill.lat.toFixed(4)}, ${prefill.lng.toFixed(4)}</p>`
        : `<label>Haritadaki konum (şehir)<select id="mCity">${cityOptions(me.city)}</select></label>
           <p class="hint">İpucu: Tam nokta için Anılar haritasında istediğin yere dokunabilirsin.</p>`}
      <label>Not<textarea id="mNote" maxlength="600" placeholder="O gün neler oldu?"></textarea></label>
      <label class="photo-pick" id="mPhotoPick">${IK.icon('image', 26)}<span>Fotoğraf ekle (isteğe bağlı)</span><input type="file" accept="image/*" id="mPhoto" hidden></label>
      <button class="btn btn-primary btn-lg" id="mSave">Anıyı kaydet</button>
    `, (body) => {
      body.querySelector('#mPhoto').onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        photo = await fileToDataUrl(f, 1280, 0.8);
        body.querySelector('#mPhotoPick').innerHTML = `<img src="${photo}" alt="">`;
      };
      body.querySelector('#mSave').onclick = () => {
        const title = body.querySelector('#mTitle').value.trim();
        if (!title) return App.toast('Anıya bir başlık ver ✍️');
        let lat = prefill.lat;
        let lng = prefill.lng;
        let loc = body.querySelector('#mLoc').value.trim();
        if (!hasPoint) {
          const c = IK.findCity(body.querySelector('#mCity').value);
          if (c) {
            // Aynı şehirdeki iğneler üst üste binmesin
            lat = c[1] + (Math.random() - 0.5) * 0.04;
            lng = c[2] + (Math.random() - 0.5) * 0.04;
            if (!loc) loc = c[0];
          }
        }
        const ok = App.send({
          type: 'memory_add', title, date: body.querySelector('#mDate').value, category: body.querySelector('#mCat').value,
          location: loc || 'Özel bir yer', lat, lng, note: body.querySelector('#mNote').value, dataUrl: photo,
        });
        if (ok) { closeSheet(); IK.sound.play('chime'); if (App.currentView !== 'memories') go('memories'); }
      };
    });
  }

  // ─── SETTINGS ───────────────────────────────────────────────────────────────
  function openSettings() {
    const s = App.state;
    if (!s) return;
    const me = App.me();
    const urls = (s.serverUrls || []).map((u) => `${u}/?join=${s.code}`);
    const partnerLink = App.session && App.session.partnerToken ? `${location.origin}/?code=${s.code}&token=${App.session.partnerToken}` : null;
    let newPhoto = null;
    const notifSupported = 'Notification' in window && window.isSecureContext;

    openSheet(`
      <h3>Ayarlar</h3>
      <div class="settings-group">
        <h4>Profilin</h4>
        <div class="profile-photo">
          <div id="setAvatar">${avatar(App.role)}</div>
          <label class="btn btn-soft btn-sm" style="flex-direction:row">${IK.icon('camera', 16)} Fotoğraf değiştir<input type="file" accept="image/*" id="setPhoto" hidden></label>
        </div>
        <label>Adın<input id="setName" maxlength="30" value="${esc(me.name)}"></label>
        <label>Şehrin<select id="setCity">${cityOptions(me.city)}</select></label>
        <label>Birlikteliğinizin başlangıcı<input id="setStart" type="date" max="${todayKey()}" value="${esc(s.startDate)}"></label>
        <button class="btn btn-primary" id="setSave">Kaydet</button>
      </div>

      <div class="settings-group">
        <h4>Eşleşme</h4>
        <div style="text-align:center"><div class="invite-code" style="display:inline-block">${esc(s.code)}</div></div>
        ${urls.map((u) => `<div class="url-row"><span>${esc(u)}</span><button data-copy="${esc(u)}">${IK.icon('copy', 18)}</button></div>`).join('')}
        <p class="hint">Telefonundan bağlanmak için bilgisayarınla aynı Wi‑Fi ağında olman yeterli. Adresi telefonun tarayıcısında aç ve “Ana ekrana ekle” ile uygulama gibi kullan.</p>
        ${partnerLink ? `
          <div class="url-row" style="background:var(--accent-soft)"><span>🧪 Demo partner (${esc(App.nameOf(App.other))}) görünümü</span></div>
          <div class="row2">
            <a class="btn btn-accent btn-sm" href="${esc(partnerLink)}" target="_blank" rel="noopener">${IK.icon('link', 14)} Yeni sekmede aç</a>
            <button class="btn btn-ghost btn-sm" data-copy="${esc(partnerLink)}">${IK.icon('copy', 14)} Bağlantıyı kopyala</button>
          </div>
          <p class="hint">Bu bağlantıyı başka bir sekmede ya da telefonda açarak gerçek zamanlı senkronu iki taraftan da deneyebilirsin.</p>` : ''}
      </div>

      <div class="settings-group">
        <h4>Tercihler</h4>
        <div class="toggle-row"><span>🔊 Efekt sesleri</span><button class="switch ${IK.sound.enabled ? 'on' : ''}" id="setSound" aria-label="Sesler"></button></div>
        ${notifSupported ? `<div class="toggle-row"><span>🔔 Bildirimler</span><button class="btn btn-sm btn-soft" id="setNotif">${Notification.permission === 'granted' ? 'Açık ✓' : 'İzin ver'}</button></div>` : ''}
      </div>

      <button class="btn btn-danger" id="setLogout">${IK.icon('logout', 16)} Bu cihazda oturumu kapat</button>
      <p class="hint" style="text-align:center">İkimiz · verileriniz yalnızca bu bilgisayardaki sunucuda saklanır.</p>
    `, (body) => {
      body.querySelector('#setPhoto').onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        newPhoto = await fileToDataUrl(f, 400, 0.85);
        body.querySelector('#setAvatar').innerHTML = `<div class="avatar" style="--c:var(--pa)"><img src="${newPhoto}" alt=""></div>`;
      };
      body.querySelector('#setSave').onclick = () => {
        const c = IK.findCity(body.querySelector('#setCity').value);
        const ok = App.send({
          type: 'profile_update', name: body.querySelector('#setName').value,
          city: c ? c[0] : undefined, lat: c ? c[1] : undefined, lng: c ? c[2] : undefined,
          startDate: body.querySelector('#setStart').value, photoDataUrl: newPhoto,
        });
        if (ok) { closeSheet(); App.toast('Profil güncellendi ✓'); mapMod.fitted = false; }
      };
      $$('[data-copy]', body).forEach((b) => { b.onclick = () => copyText(b.dataset.copy); });
      body.querySelector('#setSound').onclick = (e) => {
        IK.sound.enabled = !IK.sound.enabled;
        e.currentTarget.classList.toggle('on', IK.sound.enabled);
        IK.sound.play('pop');
      };
      const n = body.querySelector('#setNotif');
      if (n) n.onclick = async () => {
        const p = await Notification.requestPermission();
        n.textContent = p === 'granted' ? 'Açık ✓' : 'Reddedildi';
      };
      body.querySelector('#setLogout').onclick = async () => {
        closeSheet();
        if (await App.confirm('Bu cihazda oturum kapanacak. Tekrar katılmak için eşleşme kodu gerekir (zaten iki kişi eşleştiyse yeni kişi katılamaz).', 'Oturumu kapat')) logout();
      };
    });
  }

  // ─── Boot ───────────────────────────────────────────────────────────────────
  function boot() {
    const params = new URLSearchParams(location.search);
    const joinCode = params.get('join');
    App.session = loadSession();
    setTimeout(() => $('#splash').classList.add('fade'), 350);
    setTimeout(() => $('#splash').remove(), 800);

    if (App.session && App.session.code && App.session.token) {
      $('#app').classList.remove('hidden');
      connect();
    } else {
      if (joinCode) history.replaceState(null, '', '/');
      showOnboarding(joinCode ? joinCode.toUpperCase() : null);
    }

    // Gün değişince soruyu yenile
    let lastDay = todayKey();
    setInterval(() => {
      if (todayKey() !== lastDay) { lastDay = todayKey(); renderAll(); }
      else if (App.state && App.currentView === 'home') renderHome(); // "x dk önce" güncellemesi
    }, 60000);

    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  boot();
})();
