window.IK = window.IK || {};

// ─── Ruh hali karakterleri (özgün "bulut" karakterler) ───────────────────────
IK.MOODS = [
  { key: 'happy', label: 'Mutlu', color: '#FFCF5C' },
  { key: 'loved', label: 'Âşık', color: '#FF8FA3' },
  { key: 'calm', label: 'Huzurlu', color: '#9ED9C8' },
  { key: 'missing', label: 'Özlüyorum', color: '#B9A6E8' },
  { key: 'excited', label: 'Heyecanlı', color: '#FFA867' },
  { key: 'sleepy', label: 'Uykulu', color: '#A9C4EB' },
  { key: 'tired', label: 'Yorgun', color: '#C9BBA8' },
  { key: 'sad', label: 'Üzgün', color: '#8FB3D9' },
];

IK.moodInfo = function (key) {
  return IK.MOODS.find((m) => m.key === key) || IK.MOODS[0];
};

IK.moodSVG = function (key, size = 64) {
  const m = IK.moodInfo(key);
  const ink = '#2E2235';
  const body = `<path d="M50 8c14 0 22 8 26 16 10 2 18 11 18 24 0 20-17 42-44 42S6 68 6 48c0-13 8-22 18-24 4-8 12-16 26-16z" fill="${m.color}"/>
    <path d="M28 26c4-6 10-9 18-9" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55" fill="none"/>`;
  const cheeks = `<ellipse cx="27" cy="60" rx="7" ry="4.5" fill="#FF6F8E" opacity=".35"/><ellipse cx="73" cy="60" rx="7" ry="4.5" fill="#FF6F8E" opacity=".35"/>`;
  let face = '';
  let extra = '';
  switch (m.key) {
    case 'happy':
      face = `<path d="M32 48q5-6 10 0M58 48q5-6 10 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M38 60q12 14 24 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="${ink}" fill-opacity=".12"/>`;
      break;
    case 'loved':
      face = `<path d="M37 52l-5-5a3.4 3.4 0 015-5 3.4 3.4 0 015 5zM63 52l-5-5a3.4 3.4 0 015-5 3.4 3.4 0 015 5z" fill="#E8456A" transform="translate(0 -2) scale(1)"/>
        <path d="M42 62q8 7 16 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      extra = `<path d="M84 18l-4-4a2.8 2.8 0 014-4 2.8 2.8 0 014 4z" fill="#E8456A"/><path d="M14 22l-3-3a2.2 2.2 0 013-3 2.2 2.2 0 013 3z" fill="#E8456A" opacity=".7"/>`;
      break;
    case 'calm':
      face = `<path d="M32 50q5 4 10 0M58 50q5 4 10 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M43 62q7 4 14 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      extra = `<path d="M86 30c-6 0-8 6-8 6s6 2 8-6z" fill="#5AA6A0"/>`;
      break;
    case 'missing':
      face = `<circle cx="37" cy="49" r="5" fill="${ink}"/><circle cx="63" cy="49" r="5" fill="${ink}"/>
        <circle cx="38.5" cy="47.5" r="1.8" fill="#fff"/><circle cx="64.5" cy="47.5" r="1.8" fill="#fff"/>
        <path d="M30 40l12-3M70 40l-12-3" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>
        <path d="M44 64q6-4 12 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      extra = `<path d="M86 22l-5-5a3.4 3.4 0 015-5 3.4 3.4 0 015 5z" fill="#fff" stroke="#8E6BC9" stroke-width="2"/>`;
      break;
    case 'excited':
      face = `<path d="M31 50l6-6 6 6M57 50l6-6 6 6" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M38 58h24q0 12-12 12t-12-12z" fill="${ink}"/><path d="M44 66q6 4 12 0" fill="#FF6F8E"/>`;
      extra = `<path d="M88 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM12 30l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#FFB800"/>`;
      break;
    case 'sleepy':
      face = `<path d="M31 50h11M58 50h11" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="50" cy="63" rx="4" ry="5" fill="${ink}" opacity=".8"/>`;
      extra = `<text x="74" y="22" font-family="Nunito,sans-serif" font-weight="900" font-size="14" fill="#6E4A8E">z</text><text x="84" y="12" font-family="Nunito,sans-serif" font-weight="900" font-size="10" fill="#6E4A8E" opacity=".7">z</text>`;
      break;
    case 'tired':
      face = `<path d="M31 48q5 4 10 2M59 50q5 2 10-2" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M41 64q9-5 18 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      extra = `<path d="M80 30q4 6 0 9q-4-3 0-9z" fill="#7FB7E6"/>`;
      break;
    case 'sad':
      face = `<circle cx="37" cy="50" r="4.5" fill="${ink}"/><circle cx="63" cy="50" r="4.5" fill="${ink}"/>
        <path d="M30 42l10 3M70 42l-10 3" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>
        <path d="M41 67q9-8 18 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
      extra = `<path d="M32 58q3 5 0 8q-3-3 0-8z" fill="#4C9BE6"/>`;
      break;
  }
  return `<svg class="mood-svg" width="${size}" height="${size}" viewBox="0 0 100 100" aria-label="${m.label}" role="img">${body}${cheeks}${face}${extra}</svg>`;
};

// ─── Arayüz ikonları ─────────────────────────────────────────────────────────
const ICON_PATHS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  chat: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/><path d="M9 11h.01M12 11h.01M15 11h.01"/>',
  brush: '<path d="M18 3l3 3-9.5 9.5-3-3z"/><path d="M8.5 12.5c-2.5 0-4 1.5-4 4 0 1.5-1 2.5-2 3 4 1 8 .5 9-3.5"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5M15.5 12h.01M18 14h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  heart: '<path d="M12 21s-8-5.2-8-11.2A4.8 4.8 0 0112 7a4.8 4.8 0 018 2.8C20 15.8 12 21 12 21z"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0014 0M12 17v5"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1z"/><circle cx="12" cy="13" r="4"/>',
  text: '<path d="M4 6h16M4 12h10M4 18h13"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 017.5-2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  save: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  refresh: '<path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3 3 0 000-6H8a3 3 0 010-6h7.5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  logout: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>',
  bell: '<path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  link: '<path d="M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1"/><path d="M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/>',
};

IK.icon = function (name, size = 22, extraClass = '') {
  const p = ICON_PATHS[name] || ICON_PATHS.heart;
  return `<svg class="ic ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
};
