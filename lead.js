(function () {
  const { store, esc, toast } = Core, $ = id => document.getElementById(id);
  const code = store.get('room', null) || Core.newCode();
  store.set('room', code);

  let songs = store.get('songs', null) || SAMPLE_SONGS;
  let scale = store.get('scale', 1);
  const saved = store.get('set', {});
  const byTitle = t => songs.find(s => s.title === t);
  const known = list => (list || []).filter(byTitle);
  let cur = byTitle(saved.cur) ? saved.cur : songs[0].title;
  let queue = known(saved.queue), past = known(saved.past);
  const conns = new Set();

  // Members only ever receive this. Nothing a member sends is read, so only
  // the lead can change the song or the queue.
  const state = () => ({ v: 1, song: byTitle(cur), next: queue.slice(0, 3).map(t => ({ title: t, key: byTitle(t).key })) });
  const send = c => { try { if (c.open) c.send(state()); } catch { /* dropped; the heartbeat retries */ } };
  const broadcast = () => conns.forEach(send);

  function changed() { store.set('set', { cur, queue, past: past.slice(-50) }); draw(); broadcast(); }

  function results() {
    const v = $('q').value.trim().toLowerCase();
    if (!v) { $('results').innerHTML = ''; return; }
    const hits = songs.filter(s => s.title.toLowerCase().includes(v)).slice(0, 20);
    $('results').innerHTML = hits.map(s => `<div class="row"><span class="n">${esc(s.title)} (${esc(s.key)})</span>${queue.includes(s.title) ? '<span class="mut">In queue</span>' : `<button data-add="${esc(s.title)}">Add</button>`}</div>`).join('') || '<p class="mut">No songs found</p>';
  }

  function draw() {
    const s = byTitle(cur);
    if ($('title').dataset.t !== cur) $('pane').scrollTop = 0;
    $('title').dataset.t = cur;
    $('title').textContent = `${s.title} (${s.key})`;
    $('sheet').innerHTML = Core.sheetHtml(s.text);
    Core.fit($('sheet'), scale);
    $('list').innerHTML = queue.map(t => `<div class="row" data-t="${esc(t)}"><button class="icon grip" aria-label="Drag ${esc(t)}">&#8801;</button><span class="n">${esc(t)}</span><span class="mut">${esc(byTitle(t).key)}</span><button class="icon" data-rm="${esc(t)}" aria-label="Remove ${esc(t)}">&times;</button></div>`).join('') || '<p class="mut">Search for a song and add it.</p>';
    $('go').textContent = queue.length ? 'Next: ' + queue[0] : 'Queue is empty';
    $('go').disabled = !queue.length;
    $('prev').disabled = !past.length;
    results();
  }

  $('q').oninput = results;
  $('results').onclick = e => { const b = e.target.closest('[data-add]'); if (b) { queue.push(b.dataset.add); $('q').value = ''; changed(); } };
  $('list').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { queue = queue.filter(t => t !== b.dataset.rm); changed(); } };
  $('go').onclick = () => { if (queue.length) { past.push(cur); cur = queue.shift(); changed(); } };
  $('prev').onclick = () => { if (past.length) { queue = [cur, ...queue.filter(t => t !== cur)]; cur = past.pop(); queue = queue.filter(t => t !== cur); changed(); } };
  const size = d => { scale = Math.min(2, Math.max(.6, +(scale + d).toFixed(1))); store.set('scale', scale); Core.fit($('sheet'), scale); };
  $('up').onclick = () => size(.1); $('dn').onclick = () => size(-.1);
  addEventListener('resize', () => Core.fit($('sheet'), scale));

  $('list').addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g) return;
    e.preventDefault();
    const list = $('list'), row = g.closest('.row'); row.classList.add('drag');
    const move = v => {
      if (v.pointerId !== e.pointerId) return;
      const after = [...list.querySelectorAll('.row')].filter(x => x !== row).find(x => { const r = x.getBoundingClientRect(); return v.clientY < r.top + r.height / 2; }) || null;
      if (row.nextElementSibling !== after) list.insertBefore(row, after);
    };
    const up = v => {
      if (v.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      queue = [...list.querySelectorAll('.row')].map(x => x.dataset.t); changed();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });

  // ---- songs on this device
  const libText = () => { $('lib').textContent = store.get('songs', null) ? `${songs.length} imported songs, saved on this device only.` : `${songs.length} sample songs. Import your chord book to use the real ones.`; };
  $('imp').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const f = $('file').files[0]; $('file').value = ''; if (!f) return;
    let list = [];
    try { list = Core.parseLibrary(await f.text()); } catch { /* reported below */ }
    const seen = new Set(); list = list.filter(s => !seen.has(s.title) && seen.add(s.title));
    if (!list.length) { $('lib').textContent = 'No songs found in that file.'; return; }
    songs = list;
    const kept = store.set('songs', songs);
    if (!byTitle(cur)) cur = songs[0].title;
    queue = known(queue); past = known(past);
    changed(); libText();
    if (!kept) $('lib').textContent = 'Songs loaded, but this browser could not save them.';
  };

  // ---- join dialog
  const url = new URL('member.html#' + code, location.href).href;
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
  $('code').textContent = code; $('url').textContent = url;
  $('join').onclick = () => { libText(); $('dlg').showModal(); };
  $('close').onclick = () => $('dlg').close();

  // ---- connections
  const count = () => { $('join').textContent = 'Members: ' + conns.size; };
  let peer, wait;
  const retry = (fn, ms) => { clearTimeout(wait); wait = setTimeout(fn, ms); };
  function start() {
    if (peer) peer.destroy();
    peer = new Peer(Core.PREFIX + code);
    peer.on('open', () => { $('net').textContent = 'Ready'; });
    peer.on('connection', c => {
      const drop = () => { conns.delete(c); count(); };
      c.on('open', () => { conns.add(c); count(); send(c); });
      c.on('close', drop); c.on('error', drop);
    });
    peer.on('disconnected', () => { if (!peer.destroyed) { $('net').textContent = 'Reconnecting...'; retry(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000); } });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { $('net').textContent = 'Lead page open elsewhere?'; retry(start, 5000); }
      else if (e.type !== 'peer-unavailable') { $('net').textContent = 'Reconnecting...'; retry(() => { if (peer.destroyed) start(); else if (peer.disconnected) peer.reconnect(); }, 3000); }
    });
  }
  setInterval(() => {
    conns.forEach(c => { const s = c.peerConnection && c.peerConnection.connectionState; if (!c.open || s === 'failed' || s === 'closed') { conns.delete(c); c.close(); } });
    count(); broadcast();
  }, 3000);

  draw(); start(); Core.keepAwake();
})();
