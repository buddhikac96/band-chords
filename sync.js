// Carries messages between the lead and members through two public MQTT brokers
// at once, so one being down does not matter. Everything is encrypted with a key
// derived from the room code; the brokers only see a random topic and ciphertext.
(function () {
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function secrets(code) {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('band-chords-v2'), iterations: 150000 }, base, 384));
    return {
      key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
      topic: 'bandchords/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('')
    };
  }

  // listen: channel names to receive. onMessage(channel, object). onLink(brokersUp).
  async function open(code, { listen, onMessage, onLink }) {
    const { key, topic } = await secrets(code);
    const mine = topic + '/ping/' + b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[+/]/g, 'x');
    const asked = []; // when each unanswered ping was sent, or 0
    const make = (url, i) => {
      asked[i] = 0;
      const c = mqtt.connect(url, { connectTimeout: 10000, reconnectPeriod: 2500, keepalive: 20, clean: true });
      const link = () => { if (clients[i] === c) up(); };
      const up = () => onLink(clients.filter(x => x.connected).length);
      c.on('connect', () => { asked[i] = 0; c.subscribe([mine, ...listen.map(ch => topic + '/' + ch)]); link(); });
      c.on('close', link);
      c.on('error', () => {});
      c.on('message', async (t, payload) => {
        if (t === mine) { if (clients[i] === c) asked[i] = 0; return; }
        const ch = t.slice(topic.length + 1);
        let msg;
        try {
          const raw = unb64(payload.toString());
          msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(ch) }, key, raw.slice(12))));
        } catch { return; } // not from someone with the room code
        onMessage(ch, msg);
      });
      return c;
    };
    const clients = [];
    BROKERS.forEach((url, i) => { clients[i] = make(url, i); });

    // After a phone sleeps or changes network a socket can look open but carry
    // nothing. Each one must echo our own ping, or it is thrown away and reopened.
    const check = limit => clients.forEach((c, i) => {
      if (!c.connected) return;
      if (asked[i] && Date.now() - asked[i] > limit) {
        clients[i] = make(BROKERS[i], i); c.end(true);
        onLink(clients.filter(x => x.connected).length);
      } else { asked[i] = asked[i] || Date.now(); c.publish(mine, '1'); }
    });
    setInterval(() => check(7500), 4000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(5000); });
    addEventListener('online', () => check(2000));
    return {
      async send(ch, obj) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(ch) }, key, enc.encode(JSON.stringify(obj))));
        const all = new Uint8Array(12 + body.length); all.set(iv); all.set(body, 12);
        const text = b64(all);
        clients.forEach(c => { if (c.connected) c.publish(topic + '/' + ch, text); });
      }
    };
  }
  window.Sync = { open };
})();
