(function () {
  const { store, esc, toast } = Core, $ = id => document.getElementById(id);
  const code = Core.cleanCode(location.hash.slice(1));
  // BandLocal is set when the lead's Android app serves this page; no code is needed there.
  if (!window.BandLocal && code.length !== 8) { location.replace('index.html'); return; }
  addEventListener('hashchange', () => location.reload());

  let scale = store.get('mscale', 1), lscale = store.get('lscale', 1), words = store.get('view', '') === 'lyrics', now = null, song = '', title = '', next = null, soon = 'Next songs';
  const label = () => { $('nxt').textContent = $('next').hidden ? soon : 'Close'; };

  // Each member picks chords or Sinhala lyrics; the choice stays on this device.
  const reading = () => words && !!now && !!now.si;
  function size(d) {
    const next = v => Math.min(2, Math.max(.6, +(v + d).toFixed(1)));
    if (reading()) { lscale = next(lscale); store.set('lscale', lscale); } else { scale = next(scale); store.set('mscale', scale); }
    fit();
  }
  function fit() {
    const el = $('sheet');
    if (reading()) el.style.fontSize = (Math.min(30, Math.max(20, el.clientWidth / 17)) * lscale).toFixed(1) + 'px'; else Core.fit(el, scale);
  }
  function sheet() {
    if (!now) return;
    $('sheet').className = reading() ? 'sheet words' : 'sheet';
    $('sheet').innerHTML = reading() ? Core.lyricsHtml(now.si) : Core.sheetHtml(now.text);
    $('none').hidden = !words || reading();
    fit();
  }
  $('ly').onclick = () => {
    const page = document.documentElement, at = scrollY / Math.max(1, page.scrollHeight - innerHeight);
    words = !words; store.set('view', words ? 'lyrics' : 'chords'); pressed(); sheet();
    scrollTo(0, at * (page.scrollHeight - innerHeight));
  };
  const pressed = () => $('ly').setAttribute('aria-pressed', words);

  function show(s) {
    if (!s || !s.song || typeof s.song.text !== 'string') return;
    const id = JSON.stringify(s.song), nx = JSON.stringify(s.next);
    if (id !== song) {
      const was = now; song = id; now = s.song;
      $('title').innerHTML = Core.titleHtml(now); $('wait').hidden = true;
      sheet();
      // A key change keeps the reader's place; a new song starts at the top.
      if (now.title !== title) scrollTo(0, 0); else if (now.key !== was.key) toast('Key: ' + now.key);
      title = now.title;
    }
    if (nx !== next) {
      next = nx; soon = s.next.length ? 'Next: ' + s.next[0].title : 'Queue is empty';
      $('next').innerHTML = '<b>Next songs</b>' + (s.next.length ? '<ol>' + s.next.map(n => `<li><span>${esc(n.title)}</span><b class="k">${esc(n.key)}</b></li>`).join('') + '</ol>' : '<p class="mut">Queue is empty</p>');
      label();
    }
  }

  $('nx').onclick = () => { const open = $('next').hidden; $('next').hidden = !open; label(); $('nx').setAttribute('aria-expanded', open); };
  $('up').onclick = () => size(.1); $('dn').onclick = () => size(-.1);
  addEventListener('resize', () => { if (now) fit(); });

  // The lead repeats its state every few seconds. If it goes quiet the last song
  // stays on screen and the status says why.
  const id = Core.newCode() + Core.newCode(), t0 = Date.now();
  let bus = null, up = 0, heard = 0, seq = 0;
  function status() {
    const live = up && Date.now() - heard < 10000;
    const wait = !live && Date.now() - t0 < 6000;
    $('stat').textContent = live ? 'Live' : wait ? 'Connecting...' : up ? 'Lead is not online' : 'No connection';
    $('stat').className = 'dot ' + (live ? 'live' : wait ? '' : 'bad');
  }
  const hello = () => { if (bus && up) bus.send('here', { id }); };
  Sync.open(code, {
    listen: ['state'],
    onLink: n => { up = n; status(); hello(); },
    onMessage: (ch, s) => { if (!(s.seq >= seq)) return; seq = s.seq; heard = Date.now(); status(); show(s); }
  }).then(b => { bus = b; hello(); });
  setInterval(() => { status(); hello(); }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { status(); hello(); } });
  pressed(); Core.icons(); Core.theme($('theme')); Core.keepAwake();
})();
