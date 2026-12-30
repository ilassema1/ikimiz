'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = parseInt(process.env.PORT || '3456', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ─── MIME Types ───────────────────────────────────────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webm': 'audio/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// ─── Persistent Store (Local JSON + Optional Upstash Redis REST) ──────────────
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const HAS_REMOTE_DB = Boolean(UPSTASH_URL && UPSTASH_TOKEN);
const STORE_KEY = 'ikimiz:store:v1';

let store = { rooms: {} };
let saveTimer = null;
let saveInFlight = Promise.resolve();

async function redisCmd(command, ...args) {
  const res = await fetch(UPSTASH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([command, ...args]),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function loadStore() {
  if (HAS_REMOTE_DB) {
    try {
      const raw = await redisCmd('GET', STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.rooms === 'object') {
          store = parsed;
          console.log(`[store] Upstash Redis'ten yüklendi (${Object.keys(store.rooms).length} oda).`);
          return;
        }
      }
      console.log('[store] Upstash Redis boş, yeni veritabanı başlatılıyor.');
      return;
    } catch (err) {
      console.error('[store] Upstash yükleme hatası, yerel dosyaya dönülüyor:', err.message);
    }
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.rooms === 'object') {
        store = parsed;
      }
    }
  } catch (err) {
    console.error('[store] Yükleme hatası, yeni veritabanı başlatılıyor:', err.message);
    store = { rooms: {} };
  }
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushStore();
  }, 250);
}

function flushStore() {
  const payload = JSON.stringify(store);
  try {
    const tmp = STORE_PATH + '.tmp';
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.error('[store] Kayıt hatası:', err.message);
  }
  if (HAS_REMOTE_DB) {
    saveInFlight = saveInFlight
      .then(() => redisCmd('SET', STORE_KEY, payload))
      .catch((err) => console.error('[store] Upstash kayıt hatası:', err.message));
  }
  return saveInFlight;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
  }
  return store.rooms[code] ? generateRoomCode() : code;
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeText(str, maxLen = 500) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetween(dateA, dateB) {
  const a = new Date(dateA + 'T00:00:00');
  const b = new Date(dateB + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function defaultGames() {
  return {
    ttt: {
      board: Array(9).fill(null),
      turn: 'a',
      winner: null,
      winLine: null,
      scores: { a: 0, b: 0, draw: 0 },
    },
    c4: {
      board: Array(6).fill(null).map(() => Array(7).fill(null)),
      turn: 'a',
      winner: null,
      winCells: null,
      scores: { a: 0, b: 0, draw: 0 },
    },
    memory: makeMemoryBoard({ a: 0, b: 0 }),
  };
}

const MEMORY_SYMBOLS = ['heart', 'star', 'moon', 'flower', 'coffee', 'plane', 'music', 'camera'];

function makeMemoryBoard(scores = { a: 0, b: 0 }) {
  const deck = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS]
    .map((symbol) => ({ symbol, sort: Math.random() }))
    .sort((x, y) => x.sort - y.sort)
    .map((x, idx) => ({ id: idx, symbol: x.symbol, matchedBy: null }));
  return {
    cards: deck,
    flipped: [],
    turn: 'a',
    matchedCount: { a: 0, b: 0 },
    winner: null,
    scores,
  };
}

function createRoom({ creatorName, startDate, city, lat, lng, isDemo = false }) {
  const code = generateRoomCode();
  const today = todayKey();
  const room = {
    code,
    createdAt: new Date().toISOString(),
    startDate: startDate || today,
    streak: 0,
    lastStreakDate: null,
    partners: {
      a: {
        id: 'a',
        token: crypto.randomBytes(16).toString('hex'),
        name: sanitizeText(creatorName, 30) || 'Ben',
        color: '#F2895F',
        avatarStyle: 'rose',
        photo: null,
        mood: 'loved',
        moodNote: 'Seninle her an güzel',
        moodUpdatedAt: new Date().toISOString(),
        city: sanitizeText(city, 40) || 'İstanbul',
        lat: typeof lat === 'number' ? lat : 41.0082,
        lng: typeof lng === 'number' ? lng : 28.9784,
      },
      b: null,
    },
    loveNote: {
      text: 'Bugün seni düşündüm, iyi ki varsın!',
      by: 'a',
      updatedAt: new Date().toISOString(),
    },
    answers: {},
    customQuestion: null,
    canvas: {
      bg: 'cream',
      strokes: [],
      snapshot: null,
      snapshotBy: null,
      snapshotAt: null,
      gallery: [],
    },
    memories: [],
    events: [],
    pokes: [],
    games: defaultGames(),
  };

  if (isDemo) {
    const start = new Date();
    start.setDate(start.getDate() - 248);
    room.startDate = start.toISOString().slice(0, 10);
    room.streak = 12;
    room.lastStreakDate = today;

    room.partners.a.name = creatorName || 'Ece';
    room.partners.a.mood = 'loved';
    room.partners.a.moodNote = 'Akşam kahvesi bekliyorum ☕';
    room.partners.a.city = 'İstanbul';
    room.partners.a.lat = 41.0082;
    room.partners.a.lng = 28.9784;

    room.partners.b = {
      id: 'b',
      token: crypto.randomBytes(16).toString('hex'),
      name: 'Deniz',
      color: '#5AA6A0',
      avatarStyle: 'sage',
      photo: null,
      mood: 'missing',
      moodNote: 'Seni çok özledim!',
      moodUpdatedAt: new Date().toISOString(),
      city: 'İzmir',
      lat: 38.4237,
      lng: 27.1428,
    };

    room.loveNote = {
      text: 'Bu hafta sonu sahilde yürüyelim mi? Çok özledim 💗',
      by: 'b',
      updatedAt: new Date().toISOString(),
    };

    // Pre-seed today's question with partner B answered (to showcase Blind Answer reveal!)
    room.answers[today] = {
      questionId: null, // frontend picks daily default
      a: null,
      b: {
        type: 'text',
        text: 'İlk buluşmamızda kahveni döktükten sonra kahkaha atıp hiç bozuntuya vermemen… O an kalbim erimişti!',
        at: new Date().toISOString(),
      },
    };

    // Pre-seed memories
    const m1 = new Date(); m1.setDate(m1.getDate() - 248);
    const m2 = new Date(); m2.setDate(m2.getDate() - 160);
    const m3 = new Date(); m3.setDate(m3.getDate() - 62);
    room.memories = [
      {
        id: uid('mem'),
        title: 'İlk Buluşma & Sahil Kahvesi',
        date: m1.toISOString().slice(0, 10),
        location: 'Moda Sahili, İstanbul',
        category: 'first',
        lat: 40.9801,
        lng: 29.0267,
        note: 'Saatler nasıl geçti anlamadık. Güneş batarken eve dönmek istememiştik.',
        photo: null,
        by: 'a',
        createdAt: m1.toISOString(),
      },
      {
        id: uid('mem'),
        title: 'Kapadokya Balon Sabahı',
        date: m2.toISOString().slice(0, 10),
        location: 'Göreme, Nevşehir',
        category: 'trip',
        lat: 38.6431,
        lng: 34.8289,
        note: 'Sabah 5’te uykulu ama çok mutluyduk. Gökyüzü rengarenkti.',
        photo: null,
        by: 'b',
        createdAt: m2.toISOString(),
      },
      {
        id: uid('mem'),
        title: 'Kordon’da Gün Batımı',
        date: m3.toISOString().slice(0, 10),
        location: 'Alsancak Kordon, İzmir',
        category: 'date',
        lat: 38.4362,
        lng: 27.1419,
        note: 'Çimlerde oturup şarkı dinlediğimiz huzurlu bir akşam.',
        photo: null,
        by: 'a',
        createdAt: m3.toISOString(),
      },
    ];

    const ann = new Date(room.startDate + 'T00:00:00');
    ann.setFullYear(new Date().getFullYear());
    if (ann < new Date()) ann.setFullYear(ann.getFullYear() + 1);
    const trip = new Date(); trip.setDate(trip.getDate() + 19);
    room.events = [
      { id: uid('evt'), title: '1. Yıl Dönümümüz', date: ann.toISOString().slice(0, 10), icon: 'ring' },
      { id: uid('evt'), title: 'Hafta Sonu Kaçamağı', date: trip.toISOString().slice(0, 10), icon: 'plane' },
    ];
  }

  store.rooms[code] = room;
  scheduleSave();
  return room;
}

function publicPartner(p) {
  if (!p) return null;
  const { token, ...rest } = p;
  return rest;
}

function sanitizeAnswersForRole(answers, role) {
  const out = {};
  for (const [dateKey, entry] of Object.entries(answers || {})) {
    const myAns = entry[role] || null;
    const otherRole = role === 'a' ? 'b' : 'a';
    const otherAns = entry[otherRole] || null;
    // Blind Answer: hide partner's text/media until I submit my own answer!
    const locked = Boolean(otherAns && !myAns);
    out[dateKey] = {
      questionId: entry.questionId ?? null,
      [role]: myAns,
      [otherRole]: locked
        ? { locked: true, type: otherAns.type, at: otherAns.at }
        : otherAns,
    };
  }
  return out;
}

function serializeRoomFor(room, role) {
  const presence = getRoomPresence(room.code);
  return {
    code: room.code,
    startDate: room.startDate,
    streak: room.streak,
    customQuestion: room.customQuestion || null,
    myRole: role,
    partners: {
      a: publicPartner(room.partners.a),
      b: publicPartner(room.partners.b),
    },
    presence,
    loveNote: room.loveNote,
    answers: sanitizeAnswersForRole(room.answers, role),
    canvas: room.canvas,
    memories: room.memories,
    events: room.events,
    pokes: (room.pokes || []).slice(-10),
    games: room.games,
    serverUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`),
    port: PORT,
  };
}

// ─── WebSocket Server (RFC 6455, zero dependencies) ───────────────────────────
const wsClients = new Set(); // { socket, roomCode, role, alive }

function getRoomPresence(roomCode) {
  const online = { a: false, b: false };
  for (const c of wsClients) {
    if (c.roomCode === roomCode && (c.role === 'a' || c.role === 'b')) {
      online[c.role] = true;
    }
  }
  return online;
}

function wsEncode(payload, opcode = 0x1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}

function wsSend(client, obj) {
  if (!client || client.socket.destroyed) return;
  try {
    client.socket.write(wsEncode(JSON.stringify(obj)));
  } catch (_) {}
}

function broadcastRoom(roomCode, obj, excludeClient = null) {
  const frame = wsEncode(JSON.stringify(obj));
  for (const c of wsClients) {
    if (c.roomCode === roomCode && c !== excludeClient && !c.socket.destroyed) {
      try {
        c.socket.write(frame);
      } catch (_) {}
    }
  }
}

function broadcastRoomState(roomCode) {
  const room = store.rooms[roomCode];
  if (!room) return;
  for (const c of wsClients) {
    if (c.roomCode === roomCode && !c.socket.destroyed) {
      wsSend(c, { type: 'room_state', state: serializeRoomFor(room, c.role) });
    }
  }
}

function broadcastPresence(roomCode) {
  broadcastRoom(roomCode, { type: 'presence', presence: getRoomPresence(roomCode) });
}

function handleWsUpgrade(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key.trim() + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n')
  );

  const client = { socket, roomCode: null, role: null, alive: true };
  wsClients.add(client);

  let buffer = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
  let fragOpcode = null;
  let fragChunks = [];

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const b0 = buffer[0];
      const b1 = buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        const bigLen = buffer.readBigUInt64BE(2);
        if (bigLen > 12n * 1024n * 1024n) {
          socket.destroy();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (buffer.length < offset + maskLen + payloadLen) return;

      let payload = buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      }

      buffer = buffer.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        // Close
        try { socket.write(wsEncode(Buffer.alloc(0), 0x8)); } catch (_) {}
        socket.end();
        return;
      } else if (opcode === 0x9) {
        // Ping -> Pong
        try { socket.write(wsEncode(payload, 0xa)); } catch (_) {}
      } else if (opcode === 0xa) {
        client.alive = true;
      } else if (opcode === 0x0 || opcode === 0x1 || opcode === 0x2) {
        if (opcode !== 0x0) {
          fragOpcode = opcode;
          fragChunks = [payload];
        } else {
          fragChunks.push(payload);
        }
        if (fin && fragOpcode === 0x1) {
          const text = Buffer.concat(fragChunks).toString('utf8');
          fragOpcode = null;
          fragChunks = [];
          try {
            const msg = JSON.parse(text);
            handleWsMessage(client, msg);
          } catch (_) {}
        } else if (fin) {
          fragOpcode = null;
          fragChunks = [];
        }
      }
    }
  });

  const cleanup = () => {
    const code = client.roomCode;
    wsClients.delete(client);
    if (code) broadcastPresence(code);
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

// Heartbeat
setInterval(() => {
  for (const c of wsClients) {
    if (!c.alive) {
      c.socket.destroy();
      wsClients.delete(c);
      if (c.roomCode) broadcastPresence(c.roomCode);
      continue;
    }
    c.alive = false;
    try { c.socket.write(wsEncode(Buffer.alloc(0), 0x9)); } catch (_) {}
  }
}, 25000).unref();

// ─── Game Logic Helpers ───────────────────────────────────────────────────────
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkTTT(board) {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], winLine: line };
    }
  }
  if (board.every(Boolean)) return { winner: 'draw', winLine: null };
  return { winner: null, winLine: null };
}

function checkC4(board) {
  const rows = 6, cols = 7;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = board[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const cells = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || board[nr][nc] !== p) break;
          cells.push([nr, nc]);
        }
        if (cells.length === 4) return { winner: p, winCells: cells };
      }
    }
  }
  const full = board[0].every(Boolean);
  if (full) return { winner: 'draw', winCells: null };
  return { winner: null, winCells: null };
}

// ─── WebSocket Message Router ─────────────────────────────────────────────────
function handleWsMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'auth') {
    const code = String(msg.code || '').toUpperCase().trim();
    const room = store.rooms[code];
    if (!room) {
      wsSend(client, { type: 'auth_error', message: 'Oda bulunamadı' });
      return;
    }
    let role = null;
    if (room.partners.a && room.partners.a.token === msg.token) role = 'a';
    else if (room.partners.b && room.partners.b.token === msg.token) role = 'b';
    if (!role) {
      wsSend(client, { type: 'auth_error', message: 'Oturum geçersiz' });
      return;
    }
    client.roomCode = code;
    client.role = role;
    client.alive = true;
    wsSend(client, { type: 'room_state', state: serializeRoomFor(room, role) });
    broadcastPresence(code);
    return;
  }

  if (!client.roomCode || !client.role) return;
  const room = store.rooms[client.roomCode];
  if (!room) return;
  const role = client.role;
  const otherRole = role === 'a' ? 'b' : 'a';

  switch (msg.type) {
    case 'mood_update': {
      const allowed = ['happy', 'loved', 'calm', 'missing', 'sleepy', 'excited', 'tired', 'sad'];
      const mood = allowed.includes(msg.mood) ? msg.mood : 'happy';
      const note = sanitizeText(msg.note, 80);
      room.partners[role].mood = mood;
      room.partners[role].moodNote = note;
      room.partners[role].moodUpdatedAt = new Date().toISOString();
      scheduleSave();
      broadcastRoom(room.code, {
        type: 'mood_updated',
        role,
        mood,
        note,
        updatedAt: room.partners[role].moodUpdatedAt,
      });
      break;
    }

    case 'love_note': {
      const text = sanitizeText(msg.text, 160);
      if (!text) break;
      room.loveNote = { text, by: role, updatedAt: new Date().toISOString() };
      scheduleSave();
      broadcastRoom(room.code, { type: 'love_note_updated', loveNote: room.loveNote });
      break;
    }

    case 'poke': {
      const kind = sanitizeText(msg.kind, 20) || 'heart';
      const poke = { id: uid('poke'), by: role, kind, at: new Date().toISOString() };
      room.pokes = [...(room.pokes || []).slice(-19), poke];
      scheduleSave();
      broadcastRoom(room.code, { type: 'poke_received', poke });
      break;
    }

    case 'canvas_stroke': {
      if (!msg.stroke || !Array.isArray(msg.stroke.points)) break;
      const stroke = {
        id: sanitizeText(msg.stroke.id, 40) || uid('s'),
        by: role,
        tool: ['pen', 'glow', 'eraser', 'stamp'].includes(msg.stroke.tool) ? msg.stroke.tool : 'pen',
        color: sanitizeText(msg.stroke.color, 20) || '#E85D75',
        size: Math.max(1, Math.min(48, Number(msg.stroke.size) || 4)),
        stamp: sanitizeText(msg.stroke.stamp, 16),
        points: msg.stroke.points.slice(0, 1000).map((p) => [
          Math.max(0, Math.min(1, Number(p[0]) || 0)),
          Math.max(0, Math.min(1, Number(p[1]) || 0)),
        ]),
      };
      if (msg.final) {
        room.canvas.strokes.push(stroke);
        if (room.canvas.strokes.length > 400) {
          room.canvas.strokes = room.canvas.strokes.slice(-400);
        }
        scheduleSave();
      }
      broadcastRoom(room.code, { type: 'canvas_stroke', stroke, final: Boolean(msg.final) }, client);
      break;
    }

    case 'canvas_cursor': {
      broadcastRoom(
        room.code,
        {
          type: 'canvas_cursor',
          role,
          x: Math.max(0, Math.min(1, Number(msg.x) || 0)),
          y: Math.max(0, Math.min(1, Number(msg.y) || 0)),
          active: Boolean(msg.active),
          hide: Boolean(msg.hide),
        },
        client
      );
      break;
    }

    case 'canvas_undo': {
      const idx = [...room.canvas.strokes].reverse().findIndex((s) => s.by === role);
      if (idx !== -1) {
        room.canvas.strokes.splice(room.canvas.strokes.length - 1 - idx, 1);
        scheduleSave();
        broadcastRoom(room.code, { type: 'canvas_sync', canvas: room.canvas });
      }
      break;
    }

    case 'canvas_clear': {
      room.canvas.strokes = [];
      scheduleSave();
      broadcastRoom(room.code, { type: 'canvas_clear', by: role });
      break;
    }

    case 'canvas_bg': {
      const allowed = ['cream', 'blush', 'grid', 'night', 'mint'];
      if (allowed.includes(msg.bg)) {
        room.canvas.bg = msg.bg;
        scheduleSave();
        broadcastRoom(room.code, { type: 'canvas_bg', bg: msg.bg });
      }
      break;
    }

    case 'canvas_save': {
      const dataUrl = typeof msg.dataUrl === 'string' && msg.dataUrl.startsWith('data:image/')
        ? saveDataUrl(msg.dataUrl, 'canvas')
        : null;
      if (dataUrl) {
        room.canvas.snapshot = dataUrl;
        room.canvas.snapshotBy = role;
        room.canvas.snapshotAt = new Date().toISOString();
        room.canvas.gallery = [
          { id: uid('art'), url: dataUrl, by: role, at: room.canvas.snapshotAt },
          ...(room.canvas.gallery || []),
        ].slice(0, 20);
        scheduleSave();
        broadcastRoom(room.code, {
          type: 'canvas_saved',
          snapshot: dataUrl,
          snapshotBy: role,
          snapshotAt: room.canvas.snapshotAt,
          gallery: room.canvas.gallery,
        });
      }
      break;
    }

    case 'question_answer': {
      const dateKey = sanitizeText(msg.dateKey, 12) || todayKey();
      const ansType = ['text', 'photo', 'voice'].includes(msg.ansType) ? msg.ansType : 'text';
      let answerObj = { type: ansType, at: new Date().toISOString() };
      if (ansType === 'text') {
        answerObj.text = sanitizeText(msg.text, 600);
        if (!answerObj.text) break;
      } else if (ansType === 'photo') {
        answerObj.url = saveDataUrl(msg.dataUrl, 'ans_img');
        answerObj.text = sanitizeText(msg.text, 200);
        if (!answerObj.url) break;
      } else if (ansType === 'voice') {
        answerObj.url = saveDataUrl(msg.dataUrl, 'ans_audio');
        answerObj.duration = Math.max(1, Math.min(180, Number(msg.duration) || 1));
        if (!answerObj.url) break;
      }

      if (!room.answers[dateKey]) {
        room.answers[dateKey] = { questionId: msg.questionId ?? null, a: null, b: null };
      }
      if (msg.questionId !== undefined && msg.questionId !== null) {
        room.answers[dateKey].questionId = msg.questionId;
      }
      room.answers[dateKey][role] = answerObj;

      // Update streak if both answered today (or first time today)
      const entry = room.answers[dateKey];
      if (entry.a && entry.b && dateKey === todayKey() && room.lastStreakDate !== dateKey) {
        const diff = room.lastStreakDate ? daysBetween(room.lastStreakDate, dateKey) : 99;
        room.streak = diff === 1 ? (room.streak || 0) + 1 : 1;
        room.lastStreakDate = dateKey;
      } else if (!room.lastStreakDate && dateKey === todayKey()) {
        // Count partial streak gently only when both answer; keep visual motivation
      }

      scheduleSave();
      broadcastRoomState(room.code);
      broadcastRoom(room.code, {
        type: 'question_event',
        dateKey,
        by: role,
        unlocked: Boolean(entry.a && entry.b),
      });
      break;
    }

    case 'question_change': {
      const tk = todayKey();
      const todayEntry = room.answers[tk];
      if (todayEntry && (todayEntry.a || todayEntry.b)) break; // cevap verildiyse soru değişmez
      const idx = Number(msg.idx);
      if (!Number.isInteger(idx) || idx < 0) break;
      room.customQuestion = { date: tk, idx };
      scheduleSave();
      broadcastRoom(room.code, { type: 'question_changed', customQuestion: room.customQuestion });
      break;
    }

    case 'game_move': {
      const game = msg.game;
      if (game === 'ttt') {
        const g = room.games.ttt;
        const idx = Number(msg.index);
        if (g.winner || g.turn !== role || !Number.isInteger(idx) || idx < 0 || idx > 8 || g.board[idx]) break;
        g.board[idx] = role;
        const res = checkTTT(g.board);
        g.winner = res.winner;
        g.winLine = res.winLine;
        if (res.winner) g.scores[res.winner] = (g.scores[res.winner] || 0) + 1;
        else g.turn = otherRole;
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'ttt', data: g, by: role });
      } else if (game === 'c4') {
        const g = room.games.c4;
        const col = Number(msg.col);
        if (g.winner || g.turn !== role || !Number.isInteger(col) || col < 0 || col > 6) break;
        let row = -1;
        for (let r = 5; r >= 0; r--) {
          if (!g.board[r][col]) { row = r; break; }
        }
        if (row === -1) break;
        g.board[row][col] = role;
        const res = checkC4(g.board);
        g.winner = res.winner;
        g.winCells = res.winCells;
        if (res.winner) g.scores[res.winner] = (g.scores[res.winner] || 0) + 1;
        else g.turn = otherRole;
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'c4', data: g, by: role, lastMove: { row, col } });
      } else if (game === 'memory') {
        const g = room.games.memory;
        const idx = Number(msg.index);
        if (g.winner || g.turn !== role || !Number.isInteger(idx) || idx < 0 || idx >= g.cards.length) break;
        if (g.flipped.length >= 2) break;
        const card = g.cards[idx];
        if (card.matchedBy || g.flipped.includes(idx)) break;
        g.flipped.push(idx);
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'memory', data: g, by: role });

        if (g.flipped.length === 2) {
          const [i1, i2] = g.flipped;
          const match = g.cards[i1].symbol === g.cards[i2].symbol;
          setTimeout(() => {
            if (!store.rooms[room.code]) return;
            const mg = store.rooms[room.code].games.memory;
            if (mg.flipped.length !== 2) return;
            if (match) {
              mg.cards[i1].matchedBy = role;
              mg.cards[i2].matchedBy = role;
              mg.matchedCount[role] = (mg.matchedCount[role] || 0) + 1;
              mg.flipped = [];
              if (mg.cards.every((c) => c.matchedBy)) {
                if (mg.matchedCount.a > mg.matchedCount.b) { mg.winner = 'a'; mg.scores.a++; }
                else if (mg.matchedCount.b > mg.matchedCount.a) { mg.winner = 'b'; mg.scores.b++; }
                else { mg.winner = 'draw'; }
              }
            } else {
              mg.flipped = [];
              mg.turn = otherRole;
            }
            scheduleSave();
            broadcastRoom(room.code, { type: 'game_updated', game: 'memory', data: mg, match });
          }, match ? 650 : 950);
        }
      }
      break;
    }

    case 'game_reset': {
      const game = msg.game;
      if (game === 'ttt') {
        const s = room.games.ttt.scores;
        room.games.ttt = { board: Array(9).fill(null), turn: room.games.ttt.turn === 'a' ? 'b' : 'a', winner: null, winLine: null, scores: s };
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'ttt', data: room.games.ttt });
      } else if (game === 'c4') {
        const s = room.games.c4.scores;
        room.games.c4 = { board: Array(6).fill(null).map(() => Array(7).fill(null)), turn: room.games.c4.turn === 'a' ? 'b' : 'a', winner: null, winCells: null, scores: s };
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'c4', data: room.games.c4 });
      } else if (game === 'memory') {
        room.games.memory = makeMemoryBoard(room.games.memory.scores);
        scheduleSave();
        broadcastRoom(room.code, { type: 'game_updated', game: 'memory', data: room.games.memory });
      }
      break;
    }

    case 'game_react': {
      const emoji = sanitizeText(msg.emoji, 10);
      if (emoji) {
        broadcastRoom(room.code, { type: 'game_react', by: role, emoji });
      }
      break;
    }

    case 'memory_add': {
      const title = sanitizeText(msg.title, 80);
      if (!title) break;
      const photo = msg.dataUrl ? saveDataUrl(msg.dataUrl, 'mem') : null;
      const mem = {
        id: uid('mem'),
        title,
        date: sanitizeText(msg.date, 12) || todayKey(),
        location: sanitizeText(msg.location, 80) || 'Özel Bir Yer',
        category: ['first', 'trip', 'date', 'food', 'special'].includes(msg.category) ? msg.category : 'date',
        lat: Number.isFinite(Number(msg.lat)) ? Number(msg.lat) : 41.0082,
        lng: Number.isFinite(Number(msg.lng)) ? Number(msg.lng) : 28.9784,
        note: sanitizeText(msg.note, 600),
        photo,
        by: role,
        createdAt: new Date().toISOString(),
      };
      room.memories.unshift(mem);
      scheduleSave();
      broadcastRoom(room.code, { type: 'memories_updated', memories: room.memories, added: mem });
      break;
    }

    case 'memory_delete': {
      const id = sanitizeText(msg.id, 60);
      room.memories = room.memories.filter((m) => m.id !== id);
      scheduleSave();
      broadcastRoom(room.code, { type: 'memories_updated', memories: room.memories });
      break;
    }

    case 'event_add': {
      const title = sanitizeText(msg.title, 60);
      const date = sanitizeText(msg.date, 12);
      if (!title || !date) break;
      room.events.push({
        id: uid('evt'),
        title,
        date,
        icon: ['ring', 'plane', 'cake', 'heart', 'gift'].includes(msg.icon) ? msg.icon : 'heart',
      });
      room.events.sort((x, y) => x.date.localeCompare(y.date));
      scheduleSave();
      broadcastRoom(room.code, { type: 'events_updated', events: room.events });
      break;
    }

    case 'event_delete': {
      const id = sanitizeText(msg.id, 60);
      room.events = room.events.filter((e) => e.id !== id);
      scheduleSave();
      broadcastRoom(room.code, { type: 'events_updated', events: room.events });
      break;
    }

    case 'profile_update': {
      const p = room.partners[role];
      if (msg.name) p.name = sanitizeText(msg.name, 30);
      if (msg.city) p.city = sanitizeText(msg.city, 40);
      if (Number.isFinite(Number(msg.lat)) && Number.isFinite(Number(msg.lng))) {
        p.lat = Number(msg.lat);
        p.lng = Number(msg.lng);
      }
      if (msg.startDate && /^\d{4}-\d{2}-\d{2}$/.test(msg.startDate)) {
        room.startDate = msg.startDate;
      }
      if (msg.photoDataUrl) {
        const saved = saveDataUrl(msg.photoDataUrl, 'avatar');
        if (saved) p.photo = saved;
      }
      if (msg.avatarStyle) p.avatarStyle = sanitizeText(msg.avatarStyle, 20);
      scheduleSave();
      broadcastRoomState(room.code);
      break;
    }
  }
}

// ─── File Upload Helper (base64 data URL -> /uploads/file) ────────────────────
function saveDataUrl(dataUrl, prefix) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];
  const buf = Buffer.from(base64, 'base64');
  if (buf.length > 6 * 1024 * 1024) return null; // 6 MB limit

  const extMap = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'audio/webm': '.webm',
    'audio/ogg': '.ogg',
    'audio/mp4': '.m4a',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
  };
  const baseMime = mime.split(';')[0];
  const ext = extMap[baseMime];
  if (!ext) return null;

  const fileName = `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const fullPath = path.join(UPLOAD_DIR, fileName);
  fs.writeFileSync(fullPath, buf);
  if (HAS_REMOTE_DB) {
    redisCmd('SET', `ikimiz:file:${fileName}`, dataUrl).catch((err) =>
      console.error('[upload] Upstash kayıt hatası:', err.message)
    );
  }
  return `/uploads/${fileName}`;
}

// ─── HTTP Body Reader ─────────────────────────────────────────────────────────
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

// ─── HTTP Server ──────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  // API Routes
  if (pathname === '/api/info' && req.method === 'GET') {
    return sendJson(res, 200, {
      port: PORT,
      lanUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`),
    });
  }

  if (pathname === '/api/rooms' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const room = createRoom({
        creatorName: body.name,
        startDate: body.startDate,
        city: body.city,
        lat: body.lat,
        lng: body.lng,
        isDemo: Boolean(body.demo),
      });
      return sendJson(res, 201, {
        code: room.code,
        role: 'a',
        token: room.partners.a.token,
        partnerToken: room.partners.b ? room.partners.b.token : null,
        state: serializeRoomFor(room, 'a'),
      });
    } catch (e) {
      return sendJson(res, 400, { error: 'Geçersiz istek' });
    }
  }

  if (pathname === '/api/rooms/join' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const code = String(body.code || '').toUpperCase().trim();
      const room = store.rooms[code];
      if (!room) {
        return sendJson(res, 404, { error: 'Bu eşleşme koduna ait bir çift alanı bulunamadı.' });
      }
      if (!room.partners.b) {
        room.partners.b = {
          id: 'b',
          token: crypto.randomBytes(16).toString('hex'),
          name: sanitizeText(body.name, 30) || 'Partner',
          color: '#5AA6A0',
          avatarStyle: 'sage',
          photo: null,
          mood: 'happy',
          moodNote: 'Yeni katıldım!',
          moodUpdatedAt: new Date().toISOString(),
          city: sanitizeText(body.city, 40) || 'Ankara',
          lat: typeof body.lat === 'number' ? body.lat : 39.9334,
          lng: typeof body.lng === 'number' ? body.lng : 32.8597,
        };
        scheduleSave();
        broadcastRoomState(code);
        return sendJson(res, 200, {
          code: room.code,
          role: 'b',
          token: room.partners.b.token,
          state: serializeRoomFor(room, 'b'),
        });
      }
      return sendJson(res, 409, { error: 'Bu çift alanında zaten iki kişi eşleşmiş.' });
    } catch (e) {
      return sendJson(res, 400, { error: 'Geçersiz istek' });
    }
  }

  if (pathname.startsWith('/api/rooms/') && req.method === 'GET') {
    const code = pathname.split('/')[3]?.toUpperCase();
    const token = urlObj.searchParams.get('token');
    const room = store.rooms[code];
    if (!room) return sendJson(res, 404, { error: 'Oda bulunamadı' });
    let role = null;
    if (room.partners.a?.token === token) role = 'a';
    else if (room.partners.b?.token === token) role = 'b';
    if (!role) return sendJson(res, 401, { error: 'Yetkisiz' });
    return sendJson(res, 200, serializeRoomFor(room, role));
  }

  // Uploaded files (with Upstash Redis fallback if ephemeral disk was wiped)
  if (pathname.startsWith('/uploads/')) {
    const safeName = path.basename(pathname);
    const full = path.join(UPLOAD_DIR, safeName);
    if (!full.startsWith(UPLOAD_DIR)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(safeName).toLowerCase();
    if (fs.existsSync(full)) {
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'public, max-age=86400',
      });
      return fs.createReadStream(full).pipe(res);
    }
    if (HAS_REMOTE_DB) {
      try {
        const dataUrl = await redisCmd('GET', `ikimiz:file:${safeName}`);
        const match = typeof dataUrl === 'string' && dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
        if (match) {
          const buf = Buffer.from(match[2], 'base64');
          fs.writeFileSync(full, buf);
          res.writeHead(200, {
            'Content-Type': MIME[ext] || match[1],
            'Cache-Control': 'public, max-age=86400',
          });
          return res.end(buf);
        }
      } catch (err) {
        console.error('[upload] Upstash okuma hatası:', err.message);
      }
    }
    res.writeHead(404);
    return res.end('Not found');
  }

  // Static files
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/ws')) {
    handleWsUpgrade(req, socket, head);
  } else {
    socket.destroy();
  }
});

process.on('SIGINT', async () => { await flushStore(); process.exit(0); });
process.on('SIGTERM', async () => { await flushStore(); process.exit(0); });

loadStore().finally(() => {
  server.listen(PORT, '0.0.0.0', () => {
    const ips = getLocalIPs();
    console.log('\n💜 İkimiz uygulaması çalışıyor!');
    console.log(`   Yerel adres:   http://localhost:${PORT}`);
    console.log(`   Veritabanı:    ${HAS_REMOTE_DB ? 'Upstash Redis (kalıcı)' : 'Yerel JSON (data/store.json)'}`);
    ips.forEach((ip) => console.log(`   Ağ (Telefon):  http://${ip}:${PORT}`));
    console.log('');
  });
});
