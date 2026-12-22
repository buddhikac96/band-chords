(function () {
  const { store, esc, toast } = Core, $ = id => document.getElementById(id);
  const code = Core.cleanCode(location.hash.slice(1));
  if (code.length !== 6) { location.replace('index.html'); return; }
  addEventListener('hashchange', () => location.reload());

  let scale = store.get('mscale', 1), song = '', next = null;

  function show(s) {
    if (!s || !s.song || typeof s.song.text !== 'string') return;
    const id = JSON.stringify(s.song), nx = JSON.stringify(s.next);
    if (id !== song) {
      song = id;
      $('title').textContent = `${s.song.title} (${s.song.key})`;
      $('sheet').innerHTML = Core.sheetHtml(s.song.text);
      Core.fit($('sheet'), scale); scrollTo(0, 0);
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

  // The lead sends its state every 3 s. If it goes quiet, reconnect; the last
  // song stays on screen meanwhile.
  let peer, heard = 0, tried = 0;
  const status = ok => { $('stat').textContent = ok ? 'Live' : song ? 'Reconnecting...' : 'Connecting...'; $('stat').className = ok ? '' : 'bad'; };
  function connect() {
    tried = Date.now();
    if (peer) peer.destroy();
    const p = peer = new Peer();
    p.on('open', () => {
      const c = p.connect(Core.PREFIX + code, { reliable: true });
      c.on('data', d => { if (p !== peer) return; heard = Date.now(); status(true); show(d); });
      c.on('close', () => { if (p === peer) { heard = 0; status(false); } });
    });
    p.on('error', e => { if (p === peer && e.type === 'peer-unavailable') { $('stat').textContent = 'Lead is not online'; $('stat').className = 'bad'; } });
  }
  setInterval(() => {
    const now = Date.now();
    if (now - heard < 9000) return;
    if (heard) status(false);
    if (now - tried > 10000) connect();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - heard > 9000 && Date.now() - tried > 3000) connect(); });
  connect(); Core.keepAwake();
})();
