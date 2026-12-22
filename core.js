// Shared by the lead and member pages. No DOM access at load, so Node can test it.
(function (root) {
  const HEAD = /^\s*(?:\d+\.\s*)?(.+?)\s*\(([A-G][#b]?m?)\)\s*$/;
  // Raise with every release, together with ?v= in the HTML files. It is part of the
  // join link, so phones never open an older cached member page.
  const VERSION = 11;
  const esc = s => s.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const CHORD = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M)?\d*(?:b\d+|#\d+)?(?:sus\d)?(?:\/[A-G][#b]?m?\d*)*$/;

  function kind(line) {
    const t = line.trim();
    if (!t) return '';
    if (t.startsWith('[')) return 'h';
    if (/^\(?\|/.test(t)) return 'g';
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

  const api = { VERSION, esc, kind, parseSong, parseLibrary, sheetHtml, fit, newCode, cleanCode, store, toast, keepAwake };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
