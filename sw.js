/* TuL'asOuPas — copie locale du site : l'écran peut redémarrer même si internet tombe.
   Réseau d'abord (toujours la dernière version), copie locale si le réseau ne répond pas en 4 s. */
var C = "tlop-3.3.2", CORE = ["index.html", "banque.js", "reseau.js", "peerjs.min.js", "config.js", "qrcode.min.js", "logo.png", "manifest.webmanifest"];
self.addEventListener("install", function (e) { self.skipWaiting(); e.waitUntil(caches.open(C).then(function (c) { return Promise.all(CORE.map(function (f) { return c.add(new Request(f, { cache: "reload" })).catch(function () { }); })); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf("tlop-") === 0 && x !== C; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.indexOf("/data/") >= 0 || r.headers.get("range")) return;
  var name = u.pathname.split("/").pop() || "index.html", key = r.mode === "navigate" && !/\.html$/.test(name) ? "index.html" : name;
  if (r.mode === "navigate" && name !== "index.html" && /\.html$/.test(name)) return;
  var known = CORE.indexOf(key) >= 0, son = /\/sons\//.test(u.pathname);
  if (!known && !son) return;
  if (son) { e.respondWith(caches.match(r).then(function (m) { return m || fetch(r).then(function (x) { if (x.status === 200) { var y = x.clone(); caches.open(C).then(function (c) { c.put(r, y); }); } return x; }); })); return; }
  e.respondWith(new Promise(function (ok, ko) {
    var done = false, old = function () { return caches.open(C).then(function (c) { return c.match(key); }); };
    var t = setTimeout(function () { old().then(function (m) { if (m && !done) { done = true; ok(m); } }); }, 4000);
    fetch(u.href, { cache: "no-cache", credentials: "same-origin" }).then(function (x) { clearTimeout(t); if (x.ok) { var y = x.clone(); caches.open(C).then(function (c) { c.put(key, y); }); } if (!done) { done = true; ok(x); } },
      function (er) { clearTimeout(t); old().then(function (m) { if (done) return; done = true; m ? ok(m) : ko(er); }); });
  }));
});
