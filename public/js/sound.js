window.IK = window.IK || {};

// Küçük sentezlenmiş efekt sesleri (dosya gerektirmez)
IK.sound = (() => {
  let ctx = null;
  let enabled = localStorage.getItem('ikimiz_sound') !== 'off';

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type = 'sine', gain = 0.12) {
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime + start);
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + start);
    o.stop(c.currentTime + start + dur + 0.05);
  }

  const presets = {
    pop: () => tone(660, 0, 0.12, 'triangle', 0.1),
    tap: () => tone(520, 0, 0.07, 'sine', 0.06),
    chime: () => { tone(784, 0, 0.35); tone(1046, 0.12, 0.45); },
    poke: () => { tone(880, 0, 0.15, 'triangle'); tone(1174, 0.1, 0.2, 'triangle'); tone(1568, 0.2, 0.3, 'sine', 0.08); },
    unlock: () => { tone(523, 0, 0.2); tone(659, 0.1, 0.2); tone(784, 0.2, 0.4); },
    win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.1)); },
    lose: () => { tone(392, 0, 0.25, 'sine'); tone(330, 0.18, 0.4, 'sine'); },
  };

  return {
    play(name) {
      if (!enabled) return;
      try { (presets[name] || presets.pop)(); } catch (_) {}
    },
    vibrate(pattern = 40) {
      if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (_) {} }
    },
    get enabled() { return enabled; },
    set enabled(v) {
      enabled = Boolean(v);
      localStorage.setItem('ikimiz_sound', enabled ? 'on' : 'off');
    },
  };
})();
