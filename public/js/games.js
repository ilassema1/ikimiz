window.IK = window.IK || {};

const MEMORY_EMOJI = {
  heart: '💜', star: '⭐', moon: '🌙', flower: '🌸', coffee: '☕', plane: '✈️', music: '🎵', camera: '📷',
};

IK.Games = class {
  constructor(App) {
    this.App = App;
    this.current = 'ttt';
    this.root = null;
  }

  mount(root) {
    this.root = root;
    root.innerHTML = `
      <h2 class="view-title">Mini Oyunlar</h2>
      <p class="view-sub">Sıra tabanlı, ikiniz için canlı senkron oyunlar.</p>
      <div class="seg" id="gmTabs">
        <button data-game="ttt" class="active">❌⭕ XOX</button>
        <button data-game="c4">🔴 Dörtle</button>
        <button data-game="memory">🃏 Hafıza</button>
      </div>
      <div class="card game-card">
        <div class="scoreboard" id="gmScore"></div>
        <div class="turn-banner" id="gmTurn"></div>
        <div class="game-stage" id="gmStage"></div>
        <div class="game-actions">
          <div class="react-bar" id="gmReact">
            ${['😂', '😍', '😤', '🔥', '👏', '😘'].map((e) => `<button data-emoji="${e}">${e}</button>`).join('')}
          </div>
          <button class="btn btn-ghost btn-sm" id="gmReset">${IK.icon('refresh', 16)} Yeni oyun</button>
        </div>
      </div>
    `;
    root.querySelector('#gmTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-game]');
      if (!b) return;
      this.current = b.dataset.game;
      root.querySelectorAll('#gmTabs button').forEach((x) => x.classList.toggle('active', x === b));
      IK.sound.play('tap');
      this.render();
    });
    root.querySelector('#gmReset').addEventListener('click', () => {
      this.App.send({ type: 'game_reset', game: this.current });
    });
    root.querySelector('#gmReact').addEventListener('click', (e) => {
      const b = e.target.closest('[data-emoji]');
      if (!b) return;
      this.App.send({ type: 'game_react', emoji: b.dataset.emoji });
    });
    root.querySelector('#gmStage').addEventListener('click', (e) => this.onStageClick(e));
    this.render();
  }

  get data() {
    return this.App.state && this.App.state.games ? this.App.state.games[this.current] : null;
  }

  onStageClick(e) {
    const g = this.data;
    if (!g) return;
    if (!this.App.partner()) {
      this.App.toast('Partnerin katılınca birlikte oynayabilirsiniz 💌');
      return;
    }
    if (g.winner) return;
    if (g.turn !== this.App.role) {
      this.App.toast(`Sıra ${this.App.nameOf(g.turn)}'de ⏳`);
      return;
    }
    if (this.current === 'ttt') {
      const cell = e.target.closest('[data-i]');
      if (!cell) return;
      this.App.send({ type: 'game_move', game: 'ttt', index: Number(cell.dataset.i) });
    } else if (this.current === 'c4') {
      const col = e.target.closest('[data-col]');
      if (!col) return;
      this.App.send({ type: 'game_move', game: 'c4', col: Number(col.dataset.col) });
    } else if (this.current === 'memory') {
      const card = e.target.closest('[data-i]');
      if (!card) return;
      this.App.send({ type: 'game_move', game: 'memory', index: Number(card.dataset.i) });
    }
    IK.sound.play('tap');
  }

  mark(role) {
    if (role === 'a') {
      return `<svg viewBox="0 0 40 40" class="mark mark-a"><path d="M10 10l20 20M30 10L10 30" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 40 40" class="mark mark-b"><circle cx="20" cy="20" r="11" stroke="currentColor" stroke-width="6" fill="none"/></svg>`;
  }

  render() {
    if (!this.root) return;
    const g = this.data;
    const App = this.App;
    if (!g) return;

    const nameA = App.esc(App.nameOf('a'));
    const nameB = App.esc(App.nameOf('b'));
    const scores = g.scores || { a: 0, b: 0 };
    const extra = this.current === 'memory' ? g.matchedCount || { a: 0, b: 0 } : null;
    this.root.querySelector('#gmScore').innerHTML = `
      <div class="sb-player ${g.turn === 'a' && !g.winner ? 'turn' : ''}" style="--c:var(--pa)">
        <span class="sb-name">${nameA}${App.role === 'a' ? ' (sen)' : ''}</span>
        <span class="sb-score">${scores.a || 0}</span>
        ${extra ? `<span class="sb-extra">${extra.a} çift</span>` : ''}
      </div>
      <div class="sb-vs">${scores.draw ? `<small>${scores.draw} beraberlik</small>` : 'vs'}</div>
      <div class="sb-player ${g.turn === 'b' && !g.winner ? 'turn' : ''}" style="--c:var(--pb)">
        <span class="sb-name">${nameB}${App.role === 'b' ? ' (sen)' : ''}</span>
        <span class="sb-score">${scores.b || 0}</span>
        ${extra ? `<span class="sb-extra">${extra.b} çift</span>` : ''}
      </div>`;

    const turnEl = this.root.querySelector('#gmTurn');
    let turnText = '';
    let cls = '';
    if (!App.partner()) {
      turnText = 'Partnerini davet et, sonra oyuna başlayın 💌';
    } else if (g.winner === 'draw') {
      turnText = 'Berabere! Bir el daha? 🤝';
      cls = 'draw';
    } else if (g.winner) {
      turnText = g.winner === App.role ? 'Kazandın! 🎉' : `${App.nameOf(g.winner)} kazandı! 🏆`;
      cls = g.winner === App.role ? 'win' : 'lose';
    } else {
      turnText = g.turn === App.role ? 'Sıra sende ✨' : `Sıra ${App.nameOf(g.turn)}'de…`;
      cls = g.turn === App.role ? 'mine' : '';
    }
    turnEl.className = `turn-banner ${cls}`;
    turnEl.textContent = turnText;

    const stage = this.root.querySelector('#gmStage');
    if (this.current === 'ttt') stage.innerHTML = this.renderTTT(g);
    else if (this.current === 'c4') stage.innerHTML = this.renderC4(g);
    else stage.innerHTML = this.renderMemory(g);
  }

  renderTTT(g) {
    const win = new Set(g.winLine || []);
    return `<div class="ttt">${g.board.map((v, i) => `
      <button class="ttt-cell ${v ? 'filled' : ''} ${win.has(i) ? 'win' : ''}" data-i="${i}" aria-label="Kare ${i + 1}">
        ${v ? this.mark(v) : ''}
      </button>`).join('')}</div>`;
  }

  renderC4(g) {
    const win = new Set((g.winCells || []).map(([r, c]) => `${r}-${c}`));
    let html = '<div class="c4">';
    for (let c = 0; c < 7; c++) {
      html += `<div class="c4-col" data-col="${c}">`;
      for (let r = 0; r < 6; r++) {
        const v = g.board[r][c];
        html += `<div class="c4-slot"><span class="c4-disc ${v ? `d-${v}` : ''} ${win.has(`${r}-${c}`) ? 'win' : ''}"></span></div>`;
      }
      html += '</div>';
    }
    return html + '</div>';
  }

  renderMemory(g) {
    return `<div class="mem-grid">${g.cards.map((card, i) => {
      const open = card.matchedBy || g.flipped.includes(i);
      return `<button class="mem-card ${open ? 'open' : ''} ${card.matchedBy ? `matched m-${card.matchedBy}` : ''}" data-i="${i}" aria-label="Kart">
        <span class="mc-inner">
          <span class="mc-front">💜</span>
          <span class="mc-back">${MEMORY_EMOJI[card.symbol] || '❔'}</span>
        </span>
      </button>`;
    }).join('')}</div>`;
  }

  onUpdate(msg) {
    const prev = this.App.state.games[msg.game];
    const wasWinner = prev && prev.winner;
    this.App.state.games[msg.game] = msg.data;
    if (msg.game === this.current) this.render();
    const g = msg.data;
    if (g.winner && !wasWinner) {
      if (g.winner === this.App.role) { IK.sound.play('win'); this.App.confetti(); }
      else if (g.winner === 'draw') IK.sound.play('chime');
      else IK.sound.play('lose');
    } else if (msg.by && msg.by !== this.App.role) {
      IK.sound.play('pop');
      if (this.App.currentView !== 'games') {
        this.App.toast(`${this.App.nameOf(msg.by)} hamlesini yaptı, sıra sende 🎲`);
        this.App.markBadge('games');
      }
    }
    if (msg.match === true) IK.sound.play('chime');
  }

  showReaction(msg) {
    if (!this.root) return;
    const stage = this.root.querySelector('.game-card');
    const el = document.createElement('div');
    el.className = 'float-react';
    el.textContent = msg.emoji;
    el.style.left = `${15 + Math.random() * 70}%`;
    el.style.setProperty('--c', msg.by === 'a' ? 'var(--pa)' : 'var(--pb)');
    stage.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }
};
