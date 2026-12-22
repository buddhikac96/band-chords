(function () {
  const { store, esc, toast } = Core, $ = id => document.getElementById(id);
  const code = Core.cleanCode(location.hash.slice(1));
  // BandLocal is set when the lead's Android app serves this page; no code is needed there.
  if (!window.BandLocal && code.length !== 8) { location.replace('index.html'); return; }
  addEventListener('hashchange', () => location.reload());

  let scale = store.get('mscale', 1), song = '', title = '', next = null;

  function show(s) {
    if (!s || !s.song || typeof s.song.text !== 'string') return;
    const id = JSON.stringify(s.song), nx = JSON.stringify(s.next);
    if (id !== song) {
      song = id;
      $('title').textContent = `${s.song.title} (${s.song.key})`;
      $('sheet').innerHTML = Core.sheetHtml(s.song.text);
      Core.fit($('sheet'), scale);
      // A key change keeps the reader's place; a new song starts at the top.
      if (s.song.title !== title) scrollTo(0, 0); else toast('Key: ' + s.song.key);
      title = s.song.title;
    }
    if (nx !== next) {
      const first = next === null; next = nx;
      $('next').innerHTML = '<b>Next songs</b>' + (s.next.length ? '<ol>' + s.next.map(n => `<li>${esc(n.title)} (${esc(n.key)})</li>`).join('') + '</ol>' : '<p class="mut">Queue is empty</p>');
      if (!first) toast(s.next.length ? 'Up next: ' + s.next[0].title : 'Queue is empty');
    }
  }

  $('nx').onclick = () => { const open = $('next').hidden; $('next').hidden = !open; $('nx').textContent = open ? 'Close' : 'Next 3'; $('nx').setAttribute('aria-expanded', open); };
  const size = d => { scale = Math.min(2, Math.max(.6, +(scale + d).toFixed(1))); store.set('mscale', scale); Core.fit($('sheet'), scale); };
  $('up').onclick = () => size(.1); $('dn').onclick = () => size(-.1);
  addEventListener('resize', () => Core.fit($('sheet'), scale));

  // The lead repeats its state every few seconds. If it goes quiet the last song
  // stays on screen and the status says why.
  const id = Core.newCode() + Core.newCode(), t0 = Date.now();
  let bus = null, up = 0, heard = 0, seq = 0;
  function status() {
    const live = up && Date.now() - heard < 10000;
    $('stat').textContent = live ? 'Live' : !up ? (Date.now() - t0 < 6000 ? 'Connecting...' : 'No connection') : Date.now() - t0 < 6000 ? 'Connecting...' : 'Lead is not online';
    $('stat').className = live ? '' : 'bad';
  }
  const hello = () => { if (bus && up) bus.send('here', { id }); };
  Sync.open(code, {
    listen: ['state'],
    onLink: n => { up = n; status(); hello(); },
    onMessage: (ch, s) => { if (!(s.seq >= seq)) return; seq = s.seq; heard = Date.now(); status(); show(s); }
  }).then(b => { bus = b; hello(); });
  setInterval(() => { status(); hello(); }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { status(); hello(); } });
  Core.keepAwake();
})();
