(function () {
  const { store, esc, toast } = Core, $ = id => document.getElementById(id);
  const old = store.get('room', ''), code = old.length === 8 ? old : Core.newCode();
  store.set('room', code);

  let songs = store.get('songs', null) || SAMPLE_SONGS;
  let scale = store.get('scale', 1);
  const saved = store.get('set', {});
  const byTitle = t => songs.find(s => s.title === t);
  const known = list => (list || []).filter(byTitle);
  let cur = byTitle(saved.cur) ? saved.cur : songs[0].title;
  let queue = known(saved.queue), past = known(saved.past);

  // Transpose is kept per song, and dropped if the song's written key changes.
  const keys = store.get('keys', {});
  const shift = s => keys[s.title] && keys[s.title][0] === s.key ? keys[s.title][1] : 0;
  const keyOf = s => Core.transposeKey(s.key, shift(s));
  const played = s => ({ title: s.title, key: keyOf(s), text: Core.transpose(s.text, s.key, shift(s)) });
  function setKey(n) {
    const s = byTitle(cur); n = Core.steps(n);
    if (n) keys[cur] = [s.key, n]; else delete keys[cur];
    store.set('keys', keys); changed();
  }

  // Members send only "I am here" with a random id. Songs and queue flow one way.
  let sid = Date.now();
  const seen = new Map();
  let bus = null, active = true, seq = 0, sentAt = 0;
  function broadcast() {
    if (!bus || !active) return;
    sentAt = Date.now(); seq = Math.max(seq + 1, sentAt);
    bus.send('state', { sid, seq, song: played(byTitle(cur)), next: queue.slice(0, 3).map(t => ({ title: t, key: keyOf(byTitle(t)) })) });
  }

  function changed() {
    // Whichever lead page is being used takes over from any other open one.
    if (!active) { active = true; sid = Date.now(); net(); }
    store.set('set', { cur, queue, past: past.slice(-50) }); draw(); broadcast();
  }

  function results() {
    const v = $('q').value.trim().toLowerCase();
    if (!v) { $('results').innerHTML = ''; return; }
    const hits = songs.filter(s => s.title.toLowerCase().includes(v)).slice(0, 20);
    $('results').innerHTML = hits.map(s => `<div class="row"><span class="n">${esc(s.title)} (${esc(keyOf(s))})</span>${queue.includes(s.title) ? '<span class="mut">In queue</span>' : `<button data-add="${esc(s.title)}">Add</button>`}</div>`).join('') || '<p class="mut">No songs found</p>';
  }

  const TOP = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14M12 20V9M7 13l5-5 5 5"/></svg>';
  function draw() {
    const s = played(byTitle(cur)), n = shift(byTitle(cur));
    if ($('title').dataset.t !== cur) $('pane').scrollTop = 0;
    $('title').dataset.t = cur;
    $('title').textContent = `${s.title} (${s.key})`;
    $('key').textContent = 'Key ' + s.key + (n ? ` (${n > 0 ? '+' : ''}${n})` : '');
    $('k0').disabled = !n;
    $('sheet').innerHTML = Core.sheetHtml(s.text);
    Core.fit($('sheet'), scale);
    $('list').innerHTML = queue.map((t, i) => `<div class="row" data-t="${esc(t)}"><button class="icon grip" aria-label="Drag ${esc(t)}">&#8801;</button><span class="n">${esc(t)}</span><span class="mut">${esc(keyOf(byTitle(t)))}</span><button class="icon" data-top="${esc(t)}" aria-label="Move ${esc(t)} to top" title="Move to top"${i ? '' : ' disabled'}>${TOP}</button><button class="icon" data-rm="${esc(t)}" aria-label="Remove ${esc(t)}">&times;</button></div>`).join('') || '<p class="mut">Search for a song and add it.</p>';
    $('go').textContent = queue.length ? 'Next: ' + queue[0] : 'Queue is empty';
    $('go').disabled = !queue.length;
    $('prev').disabled = !past.length;
    results();
  }

  $('ku').onclick = () => setKey(shift(byTitle(cur)) + 1);
  $('kd').onclick = () => setKey(shift(byTitle(cur)) - 1);
  $('k0').onclick = () => setKey(0);
  $('q').oninput = results;
  $('results').onclick = e => { const b = e.target.closest('[data-add]'); if (b) { queue.push(b.dataset.add); $('q').value = ''; changed(); } };
  $('list').onclick = e => {
    const b = e.target.closest('[data-rm],[data-top]'); if (!b) return;
    const t = b.dataset.top || b.dataset.rm, rest = queue.filter(x => x !== t);
    queue = b.dataset.top ? [t, ...rest] : rest; changed();
  };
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
  const libText = () => { $('lib').textContent = store.get('songs', null) ? `${songs.length} songs saved on this device.` : `${songs.length} sample songs. Import your chord book to use the real ones.`; };
  function useSongs(list) {
    const dup = new Set(); songs = list.filter(s => !dup.has(s.title) && dup.add(s.title));
    const kept = store.set('songs', songs);
    if (!byTitle(cur)) cur = songs[0].title;
    queue = known(queue); past = known(past);
    changed(); libText();
    return kept;
  }

  // The band's own book is published encrypted. The lead's private link carries
  // the key after '#', which browsers do not send to the server.
  async function getEnc(name) {
    const res = await fetch(name + '?v=' + Core.VERSION); if (!res.ok) throw Error('missing');
    return (await res.text()).trim();
  }
  async function decrypt(text) {
    const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const raw = bytes(text), key = await crypto.subtle.importKey('raw', bytes(store.get('bookkey', '')), 'AES-GCM', false, ['decrypt']);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12)));
  }
  async function loadBook() {
    if (window.BandLocal) {
      const text = await (await fetch('songs.json')).text(), tag = text.length + ':' + text.slice(-40);
      if (store.get('book', '') !== tag || !store.get('songs', null)) { useSongs(Core.parseLibrary(text)); store.set('book', tag); }
      return;
    }
    const given = location.hash.slice(1);
    if (given) { store.set('bookkey', given); history.replaceState(null, '', location.pathname + location.search); }
    if (!store.get('bookkey', '')) return;
    try {
      const text = await getEnc('songs.enc');
      if (store.get('book', '') === text.slice(0, 32) && store.get('songs', null)) return;
      const list = Core.parseLibrary(await decrypt(text));
      if (!list.length) throw Error('empty');
      useSongs(list); store.set('book', text.slice(0, 32));
      toast(`${songs.length} songs loaded`);
    } catch { toast('Could not load the song book. Check the link and the internet.'); }
  }

  $('imp').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const f = $('file').files[0]; $('file').value = ''; if (!f) return;
    let list = [];
    try { list = Core.parseLibrary(await f.text()); } catch { /* reported below */ }
    if (!list.length) { $('lib').textContent = 'No songs found in that file.'; return; }
    if (!useSongs(list)) $('lib').textContent = 'Songs loaded, but this browser could not save them.';
  };

  // ---- ready-made sessions: [{ name, songs: [title, ...] }], published like the book
  let sets = store.get('sets', []), sure = -1;
  function drawSets() {
    $('sets').hidden = !sets.length;
    $('setlist').innerHTML = sets.map((x, i) => {
      const have = known(x.songs).length, gone = x.songs.filter(t => !byTitle(t));
      return `<div class="row"><span class="n">${esc(x.name)}<small class="mut">${have} songs${gone.length ? `. Not in the book: ${esc(gone.join(', '))}` : ''}</small></span><button data-set="${i}"${sure === i ? ' class="go"' : ''}${have ? '' : ' disabled'}>${sure === i ? 'Replace queue?' : 'Load'}</button></div>`;
    }).join('');
  }
  async function loadSets() {
    if (!window.BandLocal && !store.get('bookkey', '')) return;
    try {
      const list = JSON.parse(window.BandLocal ? await (await fetch('sets.json')).text() : await decrypt(await getEnc('sets.enc')));
      sets = list.filter(x => typeof x.name === 'string' && Array.isArray(x.songs)); store.set('sets', sets); drawSets();
    } catch { /* the sessions saved on this device stay in use */ }
  }
  $('sets').onclick = () => { sure = -1; drawSets(); $('setdlg').showModal(); };
  $('setclose').onclick = () => $('setdlg').close();
  $('setlist').onclick = e => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    const i = +b.dataset.set;
    if (queue.length && sure !== i) { sure = i; drawSets(); return; }
    queue = known(sets[i].songs); changed(); $('list').scrollTop = 0; $('setdlg').close();
    toast(`${sets[i].name} loaded`);
  };

  // ---- join dialog
  // BandLocal exists only inside the Android app, which serves members itself.
  const local = window.BandLocal;
  function drawJoin() {
    const url = local ? local.url() : new URL(`member.html?v=${Core.VERSION}#${code}`, location.href).href;
    $('code').textContent = local ? '' : code;
    $('url').textContent = url || 'Connect this tablet to the band Wi-Fi first, or turn on its hotspot.';
    $('qr').hidden = !url;
    if (!url) return;
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
  }
  if (local) setInterval(() => { if ($('dlg').open) drawJoin(); }, 2000);
  $('join').onclick = () => { libText(); drawJoin(); $('dlg').showModal(); };
  $('close').onclick = () => $('dlg').close();

  // ---- connections
  let up = 0;
  const count = () => { const now = Date.now(); seen.forEach((t, id) => { if (now - t > 14000) seen.delete(id); }); $('join').textContent = 'Members: ' + seen.size; };
  const net = () => { $('net').textContent = !active ? 'Lead is open in another tab' : up ? 'Ready' : 'No connection'; };
  Sync.open(code, {
    listen: ['here', 'state'],
    onLink: n => { up = n; net(); if (n) broadcast(); },
    onMessage: (ch, m) => {
      if (ch === 'state') { if (m.sid > sid && active) { active = false; net(); } return; }
      if (typeof m.id !== 'string' || m.id.length > 40) return;
      const fresh = !seen.has(m.id); seen.set(m.id, Date.now()); count();
      // Answering here keeps members live even when this tab's timers are slowed.
      if (fresh || Date.now() - sentAt > 2500) broadcast();
    }
  }).then(b => { bus = b; broadcast(); });
  setInterval(() => { count(); if (Date.now() - sentAt > 2500) broadcast(); }, 3000);

  draw(); drawSets(); loadBook(); loadSets(); Core.keepAwake();
})();
