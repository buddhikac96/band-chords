// Shared by the lead and member pages. No DOM access at load, so Node can test it.
(function (root) {
  const HEAD = /^\s*(?:\d+\.\s*)?(.+?)\s*\(([A-G][#b]?m?)\)\s*$/;
  // Raise with every release, together with ?v= in the HTML files. It is part of the
  // join link, so phones never open an older cached member page.
  const VERSION = 13;
  const esc = s => s.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const CHORD = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M)?\d*(?:b\d+|#\d+)?(?:sus\d)?(?:\/[A-G][#b]?m?\d*)*$/;

  function kind(line) {
    const t = line.trim();
    if (!t) return '';
    if (t.startsWith('[')) return 'h';
    if (/^(?:[\w ]+:\s*)?\(?\|/.test(t)) return 'g';
    const tokens = t.replace(/[()]/g, ' ').trim().replace(/\s+\//g, '/').split(/\s+/).filter(x => !/^[-|.:()\/]+$/.test(x));
    return tokens.length && tokens.every(x => CHORD.test(x.replace(/\.+$/, ''))) ? 'c' : '';
  }

  function parseSong(text) {
    const lines = text.replace(/\r/g, '').trim().split('\n');
    const m = lines[0].match(HEAD);
    return m ? { title: m[1], key: m[2], text: lines.slice(1).join('\n').replace(/^\n+/, '') } : null;
  }

  // Accepts the Song Chord Book page, a JSON list of songs, or plain text
  // where each song starts with a numbered line such as "1. Title (G)".
  function parseLibrary(src) {
    const raw = src.match(/const RAW=(\[.*\]);?\s*$/m);
    let parts;
    if (raw) parts = JSON.parse(raw[1]);
    else if (src.trim().startsWith('[') && /^\[\s*"/.test(src.trim())) parts = JSON.parse(src);
    else parts = src.replace(/\r/g, '').split(/^(?=\s*\d+\.\s.*\([A-G][#b]?m?\)\s*$)/m);
    return parts.map(p => parseSong(String(p))).filter(Boolean);
  }

  // ---- transpose
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  const pitch = s => (NOTE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
  const steps = n => { const m = ((n % 12) + 12) % 12; return m > 6 ? m - 12 : m; };

  function transposeKey(key, n) {
    if (!steps(n)) return key;
    const m = key.endsWith('m'), p = (pitch(key) + steps(n) + 12) % 12;
    return m ? MINOR[p] + 'm' : MAJOR[p];
  }

  // Names a note the way it is usually written in the new key.
  function speller(key) {
    const tonic = (pitch(key) + (key.endsWith('m') ? 3 : 0)) % 12, flatKey = [5, 10, 3, 8, 1].includes(tonic);
    return (p, quality) => {
      const step = (p - tonic + 12) % 12;
      if ([0, 2, 4, 5, 7, 9, 11].includes(step)) return (flatKey ? FLAT : SHARP)[p];
      if (/^dim/.test(quality)) return SHARP[p];
      if (/^m(?!aj)/.test(quality)) return MINOR[p];
      return (step === 6 && !flatKey ? SHARP : FLAT)[p];
    };
  }

  // Moves every chord by n semitones and keeps each one above the same letter.
  function transpose(text, key, n) {
    n = steps(n);
    if (!n) return text;
    const name = speller(transposeKey(key, n)), move = s => (pitch(s) + n + 12) % 12;
    const chord = tok => {
      const m = tok.match(/^(\/?)(.*?)(\.*)$/);
      if (!CHORD.test(m[2])) return tok;
      let root = null;
      return m[1] + m[2].split('/').map(part => {
        const [, note, rest] = part.match(/^([A-G][#b]?)(.*)$/), p = move(note);
        // The bass of E/G# is the third of the chord, so it follows the chord's own spelling.
        const third = root && (p - pitch(root) + 12) % 12 === 4 && !rest;
        const out = third ? (root[1] === 'b' || root === 'F' ? FLAT : SHARP)[p] : name(p, rest);
        root = root || out;
        return out + rest;
      }).join('/') + m[3];
    };
    const line = l => {
      let out = '', end = 0;
      for (const m of l.matchAll(/[|()]|[^\s|()]+/g)) {
        const gap = m.index > end || !end ? 1 : 0;
        if (out.length < m.index) out = out.padEnd(m.index); else if (gap && out) out += ' ';
        out += chord(m[0]); end = m.index + m[0].length;
      }
      return out;
    };
    // Bar rows next to each other are lined up again, because Bb7 is wider than A7.
    const bars = rows => {
      const cells = rows.map(r => r.trim().split('|').slice(1).map(c => line(c.trim())));
      const wide = [];
      cells.forEach(r => r.slice(0, -1).forEach((c, i) => { wide[i] = Math.max(wide[i] || 2, c.length); }));
      return cells.map(r => ('|' + r.slice(0, -1).map((c, i) => ' ' + c.padEnd(wide[i]) + ' |').join('') + ' ' + r[r.length - 1]).trimEnd());
    };
    const out = [], all = text.split('\n');
    for (let i = 0; i < all.length; i++) {
      const k = kind(all[i]);
      if (k === 'g' && /^\s*\|.*\|/.test(all[i])) {
        const rows = [];
        while (i < all.length && kind(all[i]) === 'g' && /^\s*\|.*\|/.test(all[i])) rows.push(all[i++]);
        i--; out.push(...bars(rows));
      } else out.push(k === 'c' || k === 'g' ? line(all[i]) : all[i]);
    }
    return out.join('\n');
  }

  const sheetHtml = text => text.split('\n').map(l => `<span class="${kind(l)}">${esc(l) || ' '}</span>`).join('');

  function fit(el, scale) {
    const longest = Math.max(12, ...el.textContent.length ? [...el.children].map(s => s.textContent.length) : [12]);
    const base = Math.min(22, Math.max(12, el.clientWidth / (0.605 * (longest + 1))));
    el.style.fontSize = (base * scale).toFixed(1) + 'px';
  }

  function newCode() {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    return [...crypto.getRandomValues(new Uint8Array(8))].map(n => abc[n % abc.length]).join('');
  }
  const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('bc-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('bc-' + k, JSON.stringify(v)); return true; } catch { return false; } }
  };

  let timer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3000);
  }

  function keepAwake() {
    const ask = () => { if (document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
    ask();
    document.addEventListener('visibilitychange', ask);
    document.addEventListener('click', ask, { once: true });
  }

  const api = { VERSION, esc, kind, parseSong, parseLibrary, steps, transposeKey, transpose, sheetHtml, fit, newCode, cleanCode, store, toast, keepAwake };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
