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
    const clients = BROKERS.map(url => {
      const c = mqtt.connect(url, { connectTimeout: 10000, reconnectPeriod: 2500, keepalive: 20, clean: true });
      const link = () => onLink(clients.filter(x => x.connected).length);
      c.on('connect', () => { c.subscribe(listen.map(ch => topic + '/' + ch)); link(); });
      c.on('close', link);
      c.on('error', () => {});
      c.on('message', async (t, payload) => {
        const ch = t.slice(topic.length + 1);
        let msg;
        try {
          const raw = unb64(payload.toString());
          msg = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(ch) }, key, raw.slice(12))));
        } catch { return; } // not from someone with the room code
        onMessage(ch, msg);
      });
      return c;
    });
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
