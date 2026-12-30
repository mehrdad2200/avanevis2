// Offline app shell, files shared to the app, and the COOP / COEP headers WebAssembly threads need on a static host.
// Change VERSION after editing any file of the app.
const VERSION = "avanevis-app-v5";
const SHELL = ["./", "index.html", "style.css", "core.js", "models.js", "id3.js", "app.js", "player.js", "doc.js", "export.js", "tools.js", "studio.js", "learn.js", "cinema.js", "main.js", "media.js", "exporter.js", "vendor/mediabunny.js", "vendor/mediabunny-ac3.js",
  "asr-worker.js", "lid-worker.js", "helper-worker.js", "mic-worklet.js", "manifest.webmanifest", "vazirmatn.woff2", "icon-192.png", "icon-512.png",
  "tinyasr.wasm", "tinyasr-mt.wasm", "tinyasr-relaxed.wasm", "tinyasr-mt-relaxed.wasm", "silero_vad.onnx.gz", "tinypar.tpar.gz", "tinylid.bin.gz"];
self.addEventListener("install", ev => ev.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", ev => ev.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith("avanevis-app-") && k !== VERSION).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
function isolate(res) {
  if (res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "cross-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
async function takeShare(request) {
  const data = await request.formData(), c = await caches.open("avanevis-share");
  let i = 0;
  for (const f of data.getAll("media")) await c.put("shared/" + Date.now() + i++, new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name) } }));
  return Response.redirect("./?shared=1", 303);
}
self.addEventListener("fetch", ev => {
  const r = ev.request, url = new URL(r.url);
  if (r.method === "POST" && url.pathname.endsWith("/share-target")) return ev.respondWith(takeShare(r));
  // speech models (other sites, or models/) are cached by the app itself
  if (r.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/models/")) return;
  ev.respondWith((async () => {
    // the large converter files are kept apart, so an update of the app does not download them again
    const cache = await caches.open(url.pathname.includes("/vendor/") ? "avanevis-vendor-1" : VERSION);
    const hit = await cache.match(r, { ignoreSearch: true });
    if (hit) return isolate(hit);
    const res = await fetch(r);
    if (res.ok && url.pathname.includes("/vendor/")) ev.waitUntil(cache.put(r, res.clone()));
    return isolate(res);
  })());
});
