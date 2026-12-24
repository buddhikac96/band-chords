// Shared by the lead and member pages. No DOM access at load, so Node can test it.
(function (root) {
  const HEAD = /^\s*(?:\d+\.\s*)?(.+?)\s*\(([A-G][#b]?m?)\)\s*$/;
  // Raise with every release, together with ?v= in the HTML files. It is part of the
  // join link, so phones never open an older cached member page.
  const VERSION = 16;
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

  // The text stays "Title (Key)"; only the key is coloured.
  const titleHtml = s => `${esc(s.title)} <span>(${esc(s.key)})</span>`;
  const sheetHtml = text => text.split('\n').map(l => `<span class="${kind(l)}">${esc(l) || ' '}</span>`).join('');

  // Words only, in readable type: [Chorus] becomes a small label, and long lines wrap.
  const lyricsHtml = text => text.split('\n').map(l => kind(l) === 'h' ? `<span class="h">${esc(l.trim().replace(/^\[|\]$/g, ''))}</span>` : `<span>${esc(l)}</span>`).join('');

  // Width of one letter of the sheet's font, for a 1px font. Fonts differ between devices.
  function wide(el) {
    const c = document.createElement('canvas').getContext('2d');
    c.font = '700 100px ' + getComputedStyle(el).fontFamily;
    return c.measureText('MMMMMMMMMM').width / 1000 || .605;
  }
  function fit(el, scale) {
    const longest = Math.max(12, ...el.textContent.length ? [...el.children].map(s => s.textContent.length) : [12]);
    const base = Math.min(22, Math.max(12, el.clientWidth / (wide(el) * (longest + 1))));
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

  // ---- icons: <i data-i="name"></i> in the HTML, or Core.icon(name)
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    top: '<path d="M5 4h14M12 20V9M7 13l5-5 5 5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    grip: '<path d="M5 9h14M5 15h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V5a1 1 0 0 1 1-1h10v1"/>',
    share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
    undo: '<path d="M4 5v5h5M4.6 10a8 8 0 1 1-.4 4.5"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>', chev: '<path d="M6 15l6-6 6 6"/>'
  };
  const icon = n => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
  const icons = () => document.querySelectorAll('[data-i]').forEach(e => { e.innerHTML = icon(e.dataset.i); });

  // Follows the device's light or dark setting until the switch is used; then this device remembers the choice.
  function theme(btn) {
    const root = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const bar = document.head.appendChild(document.createElement('meta')); bar.name = 'theme-color';
    const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : mq.matches;
    const paint = () => {
      const to = dark() ? 'light' : 'dark';
      btn.innerHTML = icon(dark() ? 'sun' : 'moon'); btn.title = `Switch to ${to} mode`; btn.setAttribute('aria-label', btn.title);
      bar.content = getComputedStyle(document.body).backgroundColor;
    };
    const load = () => { const t = store.get('theme', ''); if (t === 'dark' || t === 'light') root.dataset.theme = t; else delete root.dataset.theme; paint(); };
    btn.onclick = () => { root.dataset.theme = dark() ? 'light' : 'dark'; store.set('theme', root.dataset.theme); paint(); };
    mq.onchange = paint; addEventListener('storage', e => { if (e.key === 'bc-theme') load(); });
    load();
  }

  function keepAwake() {
    const ask = () => { if (document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
    ask();
    document.addEventListener('visibilitychange', ask);
    document.addEventListener('click', ask, { once: true });
  }

  const api = { VERSION, esc, kind, parseSong, parseLibrary, steps, transposeKey, transpose, titleHtml, sheetHtml, lyricsHtml, fit, newCode, cleanCode, store, toast, icon, icons, theme, keepAwake };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
