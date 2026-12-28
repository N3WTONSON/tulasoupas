/* =====================================================================
   TuL'asOuPas — connexion des téléphones sur tous les réseaux (ES5)
   1. connexion directe entre appareils (WebRTC, via PeerJS) ;
   2. si elle n'aboutit pas : relais par WebSocket sécurisé, messages chiffrés de bout en bout
      (ECDH P-256 + AES-GCM), accusés de réception et renvoi automatique.
   NetPeer a la même interface que Peer (PeerJS).
   ===================================================================== */
(function () {
  "use strict";
  var CFG = window.QB_CONFIG || {};
  var PUBLICS = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
  var subtle = window.crypto && (window.crypto.subtle || window.crypto.webkitSubtle);
  var now = function () { return Date.now(); };
  function rnd(n) { var a = new Uint8Array(n), s = ""; window.crypto.getRandomValues(a); for (var i = 0; i < n; i++) s += "abcdefghijklmnopqrstuvwxyz012345"[a[i] & 31]; return s; }
  function b64(buf) { var u = new Uint8Array(buf), s = "", i; for (i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function unb64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  var enc = function (s) { return new TextEncoder().encode(s); }, dec = function (b) { return new TextDecoder().decode(b); };

  function relayList() {
    if (!subtle || !window.WebSocket || typeof TextEncoder === "undefined") return [];
    var l = [], s = CFG.RELAIS_SUPABASE;
    if (s && s.url && s.key) l.push({ k: "supa", url: String(s.url).replace(/\/+$/, ""), key: String(s.key) });
    if (CFG.RELAIS_PUBLIC !== false) (CFG.RELAIS_MQTT || PUBLICS).forEach(function (u) { l.push({ k: "mqtt", url: u, slow: /emqx/.test(u) }); }); // EMQX public : environ 10 messages/s, au-delà il en jette
    return l;
  }

  /* ---------- petits événements ---------- */
  function Em() { this._h = {}; }
  Em.prototype.on = function (e, f) { (this._h[e] = this._h[e] || []).push(f); return this; };
  Em.prototype.emit = function (e, a) { (this._h[e] || []).slice().forEach(function (f) { try { f(a); } catch (x) { setTimeout(function () { throw x; }, 0); } }); };
  function sub(C) { C.prototype = Object.create(Em.prototype); C.prototype.constructor = C; }

  /* ---------- liaison avec un serveur relais (reconnexion automatique) ---------- */
  function Link(o, topics, onmsg, onstate) {
    this.o = o; this.topics = topics; this.onmsg = onmsg; this.onstate = onstate;
    this.up = false; this.dead = false; this.fails = 0; this.downAt = now(); this.start();
  }
  Link.prototype.start = function () {
    var me = this, w;
    if (me.dead) return;
    clearTimeout(me.rt);
    me.last = now();
    try {
      w = me.ws = me.o.k === "mqtt" ? new WebSocket(me.o.url, "mqtt")
        : new WebSocket(me.o.url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(me.o.key) + "&vsn=1.0.0");
    } catch (e) { return me.lost(null); }
    w.binaryType = "arraybuffer";
    w.onopen = function () { if (me.ws === w) me.o.k === "mqtt" ? me.mqOpen() : me.suOpen(); };
    w.onmessage = function (e) { if (me.ws !== w) return; me.last = now(); me.o.k === "mqtt" ? me.mqData(e.data) : me.suData(e.data); };
    w.onclose = w.onerror = function () { me.lost(w); };
    clearInterval(me.pi);
    me.pi = setInterval(function () {
      if (me.ws !== w) return;
      if (!me.up && now() - me.last > 9000 || now() - me.last > 50000) return me.lost(w);
      if (me.up) try { me.o.k === "mqtt" ? w.send(new Uint8Array([0xC0, 0])) : w.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++me.ref) })); } catch (e) { }
    }, 20000);
    clearTimeout(me.ot);
    me.ot = setTimeout(function () { if (me.ws === w && !me.up) me.lost(w); }, 9000);
  };
  Link.prototype.lost = function (w) {
    if (this.dead || (w && this.ws !== w)) return;
    var me = this, was = me.up;
    me.ws = null; me.up = false; me.fails++;
    if (was) me.downAt = now();
    clearInterval(me.pi); clearTimeout(me.ot);
    if (w) try { w.close(); } catch (e) { }
    me.onstate(me);
    clearTimeout(me.rt);
    me.rt = setTimeout(function () { me.start(); }, Math.min(15000, 700 * Math.pow(2, Math.min(me.fails - 1, 5))) + Math.random() * 500);
  };
  Link.prototype.ready = function () { if (this.up) return; this.up = true; this.fails = 0; clearTimeout(this.ot); this.onstate(this); };
  Link.prototype.kick = function () { if (!this.dead && !this.ws) { this.fails = 0; this.start(); } };
  Link.prototype.close = function () { this.dead = true; this.up = false; clearInterval(this.pi); clearTimeout(this.rt); clearTimeout(this.ot); var w = this.ws; this.ws = null; if (w) try { w.onclose = w.onerror = w.onmessage = null; w.close(); } catch (e) { } };
  Link.prototype.pub = function (topic, obj) {
    if (!this.up || !this.ws) return false;
    if (this.o.slow) { // débit limité : le message refusé ici repart au passage suivant
      var t = now(); this.tok = Math.min(5, (this.tok == null ? 5 : this.tok) + (t - (this.tokAt || t)) / 110); this.tokAt = t;
      if (this.tok < 1) return false; this.tok--;
    }
    try { this.o.k === "mqtt" ? this.mqPub(topic, JSON.stringify(obj)) : this.suPub(topic, obj); return true; } catch (e) { return false; }
  };
  /* MQTT 3.1.1 (QoS 0 : la fiabilité est assurée plus haut) */
  function mqStr(s) { var b = enc(s), u = new Uint8Array(b.length + 2); u[0] = b.length >> 8; u[1] = b.length & 255; u.set(b, 2); return u; }
  function mqPack(h, parts) {
    var l = 0, hd = [h], p = 0; parts.forEach(function (x) { l += x.length; });
    var n = l; do { var d = n % 128; n = Math.floor(n / 128); hd.push(n ? d | 128 : d); } while (n);
    var u = new Uint8Array(hd.length + l); u.set(hd, 0); p = hd.length; parts.forEach(function (x) { u.set(x, p); p += x.length; }); return u;
  }
  Link.prototype.mqOpen = function () { this.buf = new Uint8Array(0); this.ws.send(mqPack(0x10, [mqStr("MQTT"), new Uint8Array([4, 2, 0, 60]), mqStr("tlop" + rnd(16))])); };
  Link.prototype.mqPub = function (t, s) { this.ws.send(mqPack(0x30, [mqStr(t), enc(s)])); };
  Link.prototype.mqData = function (d) {
    var b = new Uint8Array(d), a = this.buf; if (a.length) { var j = new Uint8Array(a.length + b.length); j.set(a, 0); j.set(b, a.length); b = j; }
    for (;;) {
      var i = 1, m = 1, l = 0, x; if (b.length < 2) break;
      do { if (i >= b.length) { this.buf = b; return; } x = b[i++]; l += (x & 127) * m; m *= 128; } while (x & 128 && i < 5);
      if (b.length < i + l) break;
      var k = b[0] >> 4, q = (b[0] >> 1) & 3, p = b.subarray(i, i + l); b = b.slice(i + l);
      if (k === 2) { if (p[1] !== 0) return this.lost(this.ws); var P = [new Uint8Array([0, 1])]; this.topics.forEach(function (t) { P.push(mqStr(t), new Uint8Array([0])); }); this.ws.send(mqPack(0x82, P)); }
      else if (k === 9) this.ready();
      else if (k === 3) { var tl = (p[0] << 8) + p[1], msg = null; try { msg = JSON.parse(dec(p.subarray(2 + tl + (q ? 2 : 0)))); } catch (e) { } if (msg) this.onmsg(this, msg); }
    }
    this.buf = b;
  };
  /* Supabase Realtime (diffusion, port 443) */
  var suT = function (t) { return "realtime:" + t.replace(/\//g, "-"); };
  Link.prototype.suOpen = function () { var me = this; me.ref = 0; me.ch = {}; me.topics.forEach(function (t) { me.suJoin(t); }); };
  Link.prototype.suJoin = function (t) { var r = String(++this.ref); this.ch[suT(t)] = { ok: false, ref: r, q: [] }; this.ws.send(JSON.stringify({ topic: suT(t), event: "phx_join", payload: { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, private: false } }, ref: r, join_ref: r })); };
  Link.prototype.suPub = function (t, o) { var k = suT(t); if (!this.ch[k]) this.suJoin(t); var c = this.ch[k], f = JSON.stringify({ topic: k, event: "broadcast", payload: { type: "broadcast", event: "m", payload: o }, ref: String(++this.ref), join_ref: c.ref }); if (c.ok) this.ws.send(f); else if (c.q.length < 50) c.q.push(f); };
  Link.prototype.suData = function (d) {
    var m, me = this; try { m = JSON.parse(d); } catch (e) { return; }
    var c = me.ch[m.topic];
    if (m.event === "phx_reply" && c && m.ref === c.ref) {
      if (!m.payload || m.payload.status !== "ok") return me.lost(me.ws);
      c.ok = true; c.q.splice(0).forEach(function (f) { me.ws.send(f); });
      if (me.topics.every(function (t) { return me.ch[suT(t)] && me.ch[suT(t)].ok; })) me.ready();
    }
    else if (m.event === "broadcast" && m.payload && m.payload.payload) me.onmsg(me, m.payload.payload);
    else if ((m.event === "phx_error" || m.event === "phx_close") && c) me.lost(me.ws);
  };
  Link.prototype.drop = function (t) { if (this.o.k === "supa" && this.ch && this.ch[suT(t)] && this.ws) { try { this.ws.send(JSON.stringify({ topic: suT(t), event: "phx_leave", payload: {}, ref: String(++this.ref) })); } catch (e) { } delete this.ch[suT(t)]; } };

  /* ---------- clés ---------- */
  function keyPair() { return subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]).then(function (k) { return subtle.exportKey("raw", k.publicKey).then(function (p) { return { k: k, pub: b64(p) }; }); }); }
  function shared(kp, pub) { return subtle.importKey("raw", unb64(pub), { name: "ECDH", namedCurve: "P-256" }, false, []).then(function (p) { return subtle.deriveKey({ name: "ECDH", public: p }, kp.k.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }); }
  function topicOf(id) { return subtle.digest("SHA-256", enc(id)).then(function (h) { var u = new Uint8Array(h), s = ""; for (var i = 0; i < 10; i++) s += ("0" + u[i].toString(16)).slice(-2); return "tlop2/" + s; }); }

  /* ---------- conversation fiable et chiffrée sur un relais ---------- */
  var STATE = { state: 1, dstate: 1, astate: 1 }, CH = 48000, WIN = 12;
  function Relay(cid, link, topic, key) {
    Em.call(this); this.cid = cid; this.link = link; this.topic = topic; this.key = key; this.open = true;
    this.nOut = 0; this.un = {}; this.base = 0; this.nIn = 0; this.hold = {}; this.part = ""; this.tx = Promise.resolve(); this.rx = Promise.resolve(); this.pend = null; this.lastSt = 0; this.sig = "";
  }
  sub(Relay);
  Relay.prototype.send = function (d) {
    if (!this.open) throw new Error("closed");
    var me = this, s = JSON.stringify(d);
    if (d && STATE[d.t]) { // états complets : seul le dernier compte, on n'inonde pas le relais
      var g = [d.phase, d.qi, d.view, d.answered, d.paused].join("|"), wait = this.lastSt + 450 - now();
      if (g === this.sig && wait > 0) { this.pend = s; if (!this.pt) this.pt = setTimeout(function () { me.flush(); }, wait); return; }
      this.sig = g; this.pend = s; return this.flush();
    }
    this.flush(); this.put(s);
  };
  Relay.prototype.flush = function () { clearTimeout(this.pt); this.pt = 0; if (this.pend != null && this.open) { var s = this.pend; this.pend = null; this.lastSt = now(); this.put(s); } };
  Relay.prototype.put = function (s) { for (var i = 0; i < s.length || !i; i += CH) this.one((i + CH < s.length ? "1" : "0") + s.slice(i, i + CH)); };
  Relay.prototype.one = function (s) {
    var me = this, n = ++me.nOut;
    me.tx = me.tx.then(function () { var iv = window.crypto.getRandomValues(new Uint8Array(12)); return subtle.encrypt({ name: "AES-GCM", iv: iv }, me.key, enc(s)).then(function (c) { me.un[n] = { i: b64(iv), x: b64(c), t: 0, z: 0, at: now() }; me.pump(); }); });
  };
  Relay.prototype.pump = function () {
    var me = this, n, u, left = 0;
    if (!me.open) return;
    for (n = me.base + 1; n <= me.nOut && n <= me.base + WIN; n++) {
      u = me.un[n]; if (!u) continue; left++;
      if (now() - u.at > 25000) return me.die();
      if (!u.t || now() - u.t > Math.min(4000, 900 * (u.z || 1))) { if (me.link.pub(me.topic, { k: "d", c: me.cid, n: n, a: me.nIn, i: u.i, x: u.x })) { u.t = now(); u.z++; me.ackDue = false; } }
    }
    if (left && !me.pumpT) me.pumpT = setTimeout(function () { me.pumpT = 0; me.pump(); }, 400);
  };
  Relay.prototype.ack = function (a) { if (!(a > this.base) || a > this.nOut) return; for (var n = this.base + 1; n <= a; n++) delete this.un[n]; this.base = a; this.pump(); };
  Relay.prototype.frame = function (m) {
    var me = this; if (!me.open) return; me.ack(m.a);
    if (m.k !== "d") return;
    me.ackDue = true; if (!me.at) me.at = setTimeout(function () { me.at = 0; if (me.ackDue && me.open) { me.ackDue = false; me.link.pub(me.topic, { k: "a", c: me.cid, a: me.nIn }); } }, 80);
    if (!(m.n > me.nIn) || m.n > me.nIn + 200) return;
    me.hold[m.n] = m;
    while (me.hold[me.nIn + 1]) (function (f) {
      delete me.hold[f.n]; me.nIn = f.n;
      me.rx = me.rx.then(function () { return subtle.decrypt({ name: "AES-GCM", iv: unb64(f.i) }, me.key, unb64(f.x)); }).then(function (b) {
        var s = dec(b); me.part += s.slice(1); if (s[0] === "1") return; var t = me.part; me.part = ""; if (me.open) me.emit("data", JSON.parse(t));
      }).catch(function () { me.die(); });
    })(me.hold[me.nIn + 1]);
  };
  Relay.prototype.die = function () { if (!this.open) return; this.open = false; clearTimeout(this.pt); clearTimeout(this.pumpT); this.emit("close"); };
  Relay.prototype.close = function () { var me = this; if (!me.open) return; me.flush(); me.tx.then(function () { me.pump(); setTimeout(function () { me.link.pub(me.topic, { k: "x", c: me.cid }); me.die(); }, 60); }, function () { me.die(); }); };

  /* ---------- connexion vue par l'appli : directe ou relayée, avec contrôle de vie ---------- */
  var alive = [];
  function Conn(host) { Em.call(this); this.host = host; this.open = false; this.done = false; this.raw = null; this.via = ""; }
  sub(Conn);
  Conn.prototype.use = function (raw, via) {
    if (this.done || this.raw) { try { raw.close(); } catch (e) { } return false; }
    var me = this; me.raw = raw; me.via = via; me.open = true; me.rxAt = now(); me.seen = false;
    raw.on("data", function (d) {
      if (me.done) return; me.rxAt = now();
      if (d && d.t === "~p") { me.seen = true; me.low({ t: "~q" }); return; }
      if (d && d.t === "~q") { me.seen = true; return; }
      me.emit("data", d);
    });
    raw.on("close", function () { me.end(); }); raw.on("error", function () { me.end(); });
    alive.push(me);
    if (!me.host) { me.low({ t: "~p" }); me.tick = now(); me.iv = setInterval(function () { me.beat(); }, 6000); }
    else me.iv = setInterval(function () { if (me.seen && now() - me.rxAt > 60000) me.kill(); }, 10000);
    me.emit("open");
    return true;
  };
  Conn.prototype.low = function (d) { try { this.raw && this.raw.open && this.raw.send(d); } catch (e) { } };
  Conn.prototype.beat = function () { var late = now() - this.tick > 14000; this.tick = now(); if (late) return this.probe(); if (this.seen && now() - this.rxAt > 16000) return this.kill(); this.low({ t: "~p" }); };
  // retour de veille, changement de réseau : on vérifie tout de suite que la liaison répond encore
  Conn.prototype.probe = function () { var me = this, t = now(); if (me.host || me.done || !me.open || !me.seen) return; me.low({ t: "~p" }); clearTimeout(me.pt); me.pt = setTimeout(function () { if (me.open && me.rxAt < t) me.kill(); }, 3500); };
  Conn.prototype.send = function (d) { if (!this.open) throw new Error("closed"); this.raw.send(d); };
  Conn.prototype.kill = function () { var r = this.raw; this.end(); try { r && r.close(); } catch (e) { } };
  Conn.prototype.end = function () { if (this.done) return; var was = this.open; this.stop(); if (was) this.emit("close"); };
  Conn.prototype.stop = function () { this.done = true; this.open = false; clearInterval(this.iv); clearTimeout(this.pt); clearTimeout(this.t1); clearTimeout(this.t2); clearInterval(this.hi); if (this.links) this.links.forEach(function (l) { l.close(); }); alive = alive.filter(function (c) { return c !== this; }, this); };
  Conn.prototype.close = function () {
    if (this.done) return; var r = this.raw, was = this.open, L = this.links;
    if (r && this.via === "relais") this.links = null; // le temps d'envoyer les derniers messages
    this.stop(); if (r) try { r.close(); } catch (e) { }
    if (L && r) setTimeout(function () { L.forEach(function (l) { l.close(); }); }, 1500);
    if (was) this.emit("close");
  };
  function wake() { alive.slice().forEach(function (c) { c.probe(); }); peers.forEach(function (p) { p.kick(); }); }
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") wake(); });
  try { if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener("change", wake); } catch (e) { }

  /* ---------- NetPeer ---------- */
  var peers = [];
  function NetPeer(id, opts, resume, epoch) {
    Em.call(this); var me = this;
    me.id = id || ""; me.host = !!id; me.opts = opts || {}; me.resume = !!resume; me.epoch = epoch || 0; me.open = false; me.destroyed = false; me.dcOk = false; me.dcWait = 1500; me.conns = {}; me.links = []; me.cs = []; me.sess = "";
    peers.push(me);
    if (window.Peer) me.mkDC();
    if (!me.host) { setTimeout(function () { if (!me.destroyed) { me.open = true; me.emit("open"); } }, 0); return; }
    if (relayList().length) { me.sess = rnd(12); me.hostRelay(); }
    // sans serveur de mise en relation, la partie s'ouvre quand même avec le relais seul
    me.t0 = now(); me.chk = setInterval(function () { me.state(); }, 700);
  }
  sub(NetPeer);
  Object.defineProperty(NetPeer.prototype, "disconnected", { get: function () { return this.open && !this.net(); } });
  NetPeer.prototype.relayUp = function () { return this.links.some(function (l) { return l.up; }); };
  NetPeer.prototype.net = function () { return !this.host || this.dcOk || this.relayUp(); };
  NetPeer.prototype.state = function () {
    if (this.destroyed) return;
    var on = this.dcOk || (this.relayUp() && (this.open || !window.Peer || (this.resume && now() - this.whoAt > 1300) || this.dcFail || now() - this.t0 > 5000));
    if (on && !this.on1) { this.on1 = true; this.open = true; this.emit("open", this.id); }
    else if (!on && this.on1 && !this.relayUp()) { this.on1 = false; this.emit("disconnected"); }
    else if (!on && !this.open && this.dcFail && now() - this.t0 > 8000 && !this.said) { this.said = true; this.emit("error", { type: "network" }); }
  };
  NetPeer.prototype.mkDC = function () {
    var me = this, p; if (me.destroyed) return;
    try { p = me.dc = me.host ? new window.Peer(me.id, me.opts) : new window.Peer(me.opts); } catch (e) { me.dcFail = true; return; }
    var again = function () {
      if (me.destroyed || me.dc !== p) return; clearTimeout(me.dt);
      me.dt = setTimeout(function () { if (me.destroyed || me.dc !== p || me.dcOk) return; me.dcWait = Math.min(15000, me.dcWait * 1.6); try { if (p.destroyed) me.mkDC(); else if (p.disconnected) { p.reconnect(); again(); } } catch (e) { me.mkDC(); } }, me.dcWait);
    };
    p.on("open", function () { if (me.dc !== p) return; me.dcOk = true; me.dcFail = false; me.dcWait = 1500; me.host ? me.state() : me.cs.forEach(function (c) { me.tryDC(c); }); });
    p.on("disconnected", function () { if (me.dc !== p || me.destroyed) return; me.dcOk = false; me.host && me.state(); again(); });
    p.on("connection", function (c) { c.on("open", function () { var w = new Conn(true); if (me.destroyed) return; me.cs.push(w); w.on("open", function () { me.emit("connection", w); }); w.use(c, "direct"); }); });
    p.on("error", function (e) {
      if (me.dc !== p || me.destroyed) return;
      if (e.type === "peer-unavailable") { me.cs.forEach(function (c) { if (!c.open && !c.done) { c.dcNo = true; me.tryRelay(c); me.none(c); } }); return; }
      if (e.type === "unavailable-id") {
        if (me.open || (me.resume && relayList().length)) { me.dcOk = false; me.dcFail = true; try { p.destroy(); } catch (x) { } clearTimeout(me.dt); me.dt = setTimeout(function () { me.mkDC(); }, 4000); if (!me.open) setTimeout(function () { if (!me.open && !me.destroyed) me.emit("error", e); }, 6000); return; }
        me.emit("error", e); return;
      }
      if (["network", "server-error", "socket-error", "socket-closed", "browser-incompatible", "ssl-unavailable"].indexOf(e.type) >= 0) { me.dcOk = false; me.dcFail = true; if (me.host) me.state(); else me.cs.forEach(function (c) { if (!c.open && !c.done) me.tryRelay(c); }); if (e.type !== "browser-incompatible") again(); }
    });
  };
  /* côté écran : reçoit les téléphones qui passent par un relais */
  NetPeer.prototype.hostRelay = function () {
    var me = this;
    topicOf(me.id).then(function (T) {
      if (me.destroyed) return; me.T = T;
      var got = function (l, m) {
        if (me.destroyed || !m) return;
        if ((m.k === "who" || m.k === "me") && m.s !== me.sess && (m.e || 0) > me.epoch) { if (!me.gone) { me.gone = true; me.emit("error", { type: "superseded" }); } return; } // partie reprise sur un autre appareil
        if (m.k === "who") { if (m.s !== me.sess && me.open) l.pub(T + "/h", { k: "me", s: me.sess, e: me.epoch }); return; }
        if (m.k === "me") { if (m.s !== me.sess && !me.open && !me.resume && !me.dcOk) me.emit("error", { type: "unavailable-id" }); return; }
        if (typeof m.c !== "string" || m.c.length !== 16) return;
        var r = me.conns[m.c], top = T + "/c/" + m.c;
        if (m.k === "hi") {
          if (r) { if (r.pub) l.pub(top, { k: "ok", p: r.pub }); return; }
          if (Object.keys(me.conns).length > 250) return;
          r = me.conns[m.c] = { at: now() };
          keyPair().then(function (kp) { return shared(kp, m.p).then(function (key) { r.key = key; r.pub = kp.pub; l.pub(top, { k: "ok", p: kp.pub }); }); }).catch(function () { delete me.conns[m.c]; });
          setTimeout(function () { if (!r.rc) delete me.conns[m.c]; }, 40000);
          return;
        }
        if (!r || !r.key) { if (m.k === "d") l.pub(top, { k: "x", c: m.c }); return; }
        if (m.k === "x") { if (r.rc) r.rc.die(); delete me.conns[m.c]; return; }
        if (!r.rc) { // le téléphone a choisi ce relais
          if (m.k !== "d") return;
          var rc = r.rc = new Relay(m.c, l, top, r.key), w = new Conn(true);
          me.cs.push(w); w.on("open", function () { me.emit("connection", w); });
          rc.on("close", function () { delete me.conns[m.c]; me.links.forEach(function (x) { x.drop(top); }); });
          w.use(rc, "relais");
        }
        r.rc.link = l; r.rc.frame(m);
      };
      me.links = relayList().map(function (o) { return new Link(o, [T + "/h"], got, function (l) { if (l.up) { me.whoAt = me.whoAt || now(); l.pub(T + "/h", { k: "who", s: me.sess, e: me.epoch }); } me.state(); }); });
    });
  };
  /* côté téléphone : connexion directe d'abord, relais juste après */
  NetPeer.prototype.connect = function (remote) {
    var me = this, c = new Conn(false), pref = ""; c.remote = remote; c.t0 = now(); me.cs = me.cs.filter(function (x) { return !x.done; }); me.cs.push(c);
    try { pref = sessionStorage.getItem("tlop_net") || ""; } catch (e) { }
    c.t2 = setTimeout(function () { me.giveUp(c); }, 13000);
    me.tryDC(c);
    c.t1 = setTimeout(function () { me.tryRelay(c); }, !window.Peer || !me.dc || me.dcFail ? 0 : pref === "relais" ? 300 : 2500);
    return c;
  };
  NetPeer.prototype.tryDC = function (c) {
    var me = this; if (c.done || c.raw || c.dcTry || !me.dcOk) return; c.dcTry = true;
    try { var d = me.dc.connect(c.remote, { reliable: true }); if (!d) return; d.on("open", function () { if (c.use(d, "direct")) { me.note("direct"); me.endRelay(c); } }); d.on("error", function () { }); c.dcc = d; } catch (e) { }
  };
  NetPeer.prototype.note = function (v) { try { sessionStorage.setItem("tlop_net", v); } catch (e) { } };
  NetPeer.prototype.endRelay = function (c) { clearInterval(c.hi); clearTimeout(c.t1); clearTimeout(c.t2); (c.links || []).forEach(function (l) { l.close(); }); c.links = null; };
  NetPeer.prototype.tryRelay = function (c) {
    var me = this, L = relayList(); if (c.done || c.raw || c.relTry || !L.length) return; c.relTry = true; clearTimeout(c.t1);
    if (!me.dcOk) me.none(c);
    var cid = rnd(16);
    Promise.all([topicOf(c.remote), keyPair()]).then(function (a) {
      if (c.done || c.raw) return;
      var T = a[0], kp = a[1], rc = null, busy = false;
      var t0 = now(), hi = function (l) { if (l.o.slow && now() - t0 < 2000) return; l.pub(T + "/h", { k: "hi", c: cid, p: kp.pub }); };
      c.links = L.map(function (o) { return new Link(o, [T + "/c/" + cid], function (l, m) {
        if (m.k === "ok" && !rc && !busy && !c.raw && !c.done) {
          busy = true;
          shared(kp, m.p).then(function (key) {
            if (c.done || c.raw) return;
            rc = new Relay(cid, l, T + "/h", key); clearInterval(c.hi);
            if (!c.use(rc, "relais")) return; me.note("relais");
            c.links.forEach(function (x) { if (x !== l) x.close(); }); c.links = [l];
            if (c.dcc) try { c.dcc.close(); } catch (e) { }
          }).catch(function () { busy = false; });
        }
        else if (rc && m.k === "x") rc.die();
        else if (rc) rc.frame(m);
      }, function (l) { if (l.up) { c.upAt = c.upAt || now(); if (!rc) hi(l); } else if (rc && rc.link === l) setTimeout(function () { if (!l.up && rc.open) rc.die(); }, 6000); }); });
      c.hi = setInterval(function () { if (!c.links || rc) return; c.links.forEach(function (l) { if (l.up) hi(l); }); }, 1300);
    }).catch(function () { c.relTry = false; });
  };
  // « Partie introuvable » : seulement si aucun des deux chemins ne trouve l'écran
  NetPeer.prototype.none = function (c) {
    var me = this; clearInterval(c.nn);
    c.nn = setInterval(function () {
      if (c.done || c.raw) return clearInterval(c.nn);
      var L = c.links || [], none = !relayList().length || (L.length && !c.upAt && L.every(function (l) { return l.fails > 0; }));
      if (none || (c.upAt && now() - c.upAt > 5000) || now() - c.t0 > 11000) me.giveUp(c);
    }, 300);
  };
  NetPeer.prototype.giveUp = function (c) { clearInterval(c.nn); if (c.done || c.raw || this.destroyed) return; var seen = this.dcOk || c.upAt; c.stop(); this.emit("error", { type: seen ? "peer-unavailable" : "network" }); };
  NetPeer.prototype.kick = function () { this.links.forEach(function (l) { l.kick(); }); this.reconnect(); };
  NetPeer.prototype.reconnect = function () { var p = this.dc; if (this.destroyed || this.dcOk || !p) return; try { if (p.destroyed) this.mkDC(); else if (p.disconnected) p.reconnect(); } catch (e) { } };
  NetPeer.prototype.destroy = function () {
    if (this.destroyed) return; this.destroyed = true; this.open = false; clearInterval(this.chk); clearTimeout(this.dt);
    this.cs.forEach(function (c) { c.close(); }); var L = this.links, d = this.dc; peers.splice(peers.indexOf(this), 1);
    setTimeout(function () { L.forEach(function (l) { l.close(); }); }, 300); try { d && d.destroy(); } catch (e) { }
  };
  window.TlopNet = { Peer: NetPeer, Link: Link, relays: relayList, stats: function () { return alive.map(function (c) { return c.via; }); } };
})();
