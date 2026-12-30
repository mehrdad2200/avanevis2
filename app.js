/* Avanevis engine side: models, recognition, recording, files. The recognition flow is adapted from tinyasr's
   web demo (https://github.com/dkaraush/tinyasr). GPL-3.0-or-later. */
"use strict";

/* ---------------- model files: kept in Cache Storage, so they work offline ---------------- */
const SOURCES = ["models/", "https://raw.githubusercontent.com/dkaraush/tinyasr/main/models/", "https://dkaraush.github.io/tinyasr/models/"];
const CACHE = "avanevis-models-v1";
const cacheKey = name => new URL("model-cache/" + name, location.href).href;
const openCache = () => window.caches ? caches.open(CACHE).catch(() => null) : Promise.resolve(null);
async function gunzip(buf) {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  if (!window.DecompressionStream) throw new Error(L("مرورگر قدیمی است؛ آن را به‌روز کن", "Please update your browser"));
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
async function fetchModel(name, mb, onProgress) {
  const cache = await openCache();
  const hit = cache && await cache.match(cacheKey(name));
  if (hit) return gunzip(await hit.arrayBuffer());
  for (const base of SOURCES) {
    try {
      const r = await fetch(base + name + ".gz");
      if (!r.ok) continue;
      const total = +r.headers.get("content-length") || mb * 1e6, rd = r.body.getReader(), parts = [];
      let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(got, total); }
      const blob = new Blob(parts);
      const data = await gunzip(await blob.arrayBuffer());
      if (cache) await cache.put(cacheKey(name), new Response(blob)).catch(() => toast(L("فضای کافی برای ذخیره‌ی مدل نیست", "Not enough space to keep the model")));
      return data;
    } catch (err) { console.warn(base + name, err); }
  }
  throw new Error(L("دانلود نشد؛ اینترنت یا فیلترشکن را بررسی کن", "Download failed; check your connection"));
}
async function local(name) { const r = await fetch(name); if (!r.ok) throw new Error(name + ": " + r.status); return gunzip(await r.arrayBuffer()); }

/* ---------------- language names ---------------- */
const FA_EXTRA = { "uz-Latn": "ازبکی (لاتین)", "uz-Latin-Russian": "ازبکی (لاتین و روسی)", "uz-Cyrl": "ازبکی (سیریلیک)", sr_latn: "صربی (لاتین)",
  "no-Bokmål": "نروژی (بوکمُل)", "no-Nynorsk": "نروژی (نی‌نُشک)", "ja-Hira": "ژاپنی (هیراگانا)", "ja-Kana": "ژاپنی (کاتاکانا)",
  "zh-Hans": "چینی (ساده‌شده)", "zh-Hant": "چینی (سنتی)", "ku-Kurmanji": "کردی کرمانجی", "ku-Sorani": "کردی سورانی", yue: "کانتونی",
  "ar-Levantine": "عربی شامی", "ar-Gulf": "عربی خلیجی", "hi-Deva": "هندی (دیواناگری)", "mr-Deva": "مراتی (دیواناگری)" };
const base = t => t.split(/[-_]/)[0].toLowerCase();
const nativeName = l => NAMES[l] || NAMES[base(l)] || (() => { try { return new Intl.DisplayNames([base(l)], { type: "language" }).of(base(l)); } catch { return l; } })();
function langName(l) {
  if (UI === "fa" && FA_EXTRA[l]) return FA_EXTRA[l];
  try { return new Intl.DisplayNames([UI], { type: "language" }).of(l.replace("_latn", "-Latn")); } catch { return nativeName(l); }
}

/* ---------------- choosing language and model ---------------- */
let chosen = store.get("choice", "fa");
const modelIndexOf = code => MODELS.findIndex(m => m.langs.includes(code));
if (chosen !== "auto" && modelIndexOf(chosen) < 0) chosen = "fa";
function code(file, l) {
  const M = MODELS.find(m => m.file === file);
  l = CODES[l] || l;
  return M.langs.includes(l) ? l : M.langs.find(t => base(t) === l) || M.langs[0];
}
const lastLang = () => { const l = store.get("lang"); return l && l in MODEL_OF ? l : "fa"; };
function setChoice(l) {
  chosen = l; store.set("choice", l);
  let quick = false;
  $$(".chip[data-lang]").forEach(c => { const on = c.dataset.lang === l; c.classList.toggle("on", on); quick = quick || on; });
  $("langBtn").classList.toggle("on", !quick);
  $("langLabel").textContent = quick ? L("زبان‌های دیگر", "More languages") : langName(l);
}

/* ---------------- engine ---------------- */
let worker, ready = false, readyWait, working = false, job = null, live = null, helperSrc = "";
const loaded = {}, loading = {};
const threads = () => self.crossOriginIsolated && typeof SharedArrayBuffer === "function" ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
const getBin = f => fetch(f).then(r => { if (!r.ok) throw new Error(f + ": " + r.status); return r.arrayBuffer(); });
const pick = name => getBin(name + "-relaxed.wasm").catch(() => null).then(b => b && WebAssembly.validate(b) ? b : getBin(name + ".wasm"));

async function boot() {
  ready = false; status(L("در حال آماده‌سازی موتور…", "Starting the engine…"));
  const done = new Promise((res, rej) => readyWait = { res, rej });
  const n = threads();
  const [wasm, vad, para, mt, helper] = await Promise.all([
    pick("tinyasr"), local("silero_vad.onnx.gz"), local("tinypar.tpar.gz").catch(() => null),
    n > 1 ? pick("tinyasr-mt").catch(() => null) : null, fetch("helper-worker.js").then(r => r.text()),
  ]);
  helperSrc = helper;
  worker = new Worker("asr-worker.js");
  worker.onmessage = onWorker;
  worker.onerror = e => fail(e.message || "engine");
  worker.postMessage({ type: "init", wasm, vad, para, mt, threads: n, helper }, [wasm, vad].concat(para ? [para] : [], mt ? [mt] : []));
  return done;
}
let dlm = null;
function progress(text, a, b, phase = text) {
  dlm ||= meter($("dl"));
  const passed = Math.max(.5, (performance.now() - (progress.t0 || 0)) / 1000);
  if (progress.phase !== phase) { progress.phase = phase; progress.t0 = performance.now(); }
  dlm.set({ phase, title: text, k: b ? a / b : null,
    rows: b ? [[L("دانلود شده", "Downloaded"), size(a)], [L("حجم کل", "Size"), size(b)], [L("سرعت", "Speed"), num(a / 1e6 / passed) + " MB/s"]] : [] });
}
function fileProgress(k) {
  dlm ||= meter($("dl"));
  const passed = (performance.now() - job.t0) / 1000, len = job.len;
  dlm.set({ phase: "job" + job.t0, title: L("در حال تبدیل گفتار به متن", "Transcribing") + (job.label ? " · " + job.label : ""), k,
    rows: [[L("طول صدا", "Audio length"), mmss(len)], [L("پردازش شده", "Processed"), mmss(len * k)],
      [L("سرعت", "Speed"), passed > 1 && k > 0 ? num(len * k / passed) + "×" : "…"], [L("کلمه‌ی پیدا شده", "Words found"), num(job.words.length)]] });
}
function getModel(i) {
  const M = MODELS[i];
  if (loaded[M.file]) return Promise.resolve();
  if (loading[M.file]) return loading[M.file].p;
  const item = {};
  item.p = new Promise((res, rej) => { item.res = res; item.rej = rej; });
  loading[M.file] = item;
  const label = langName(M.langs[0]);
  (async () => {
    try {
      progress(L(`آماده‌سازی مدل ${label}…`, `Preparing the ${label} model…`));
      const buf = await fetchModel(M.file, M.mb, (a, b) => progress(L(`دانلود مدل ${label}`, `Downloading ${label}`), a, b, "dl" + M.file));
      progress(L(`بارگذاری مدل ${label}…`, `Loading ${label}…`));
      worker.postMessage({ type: "model", file: M.file, buf }, [buf]);
    } catch (err) { $("dl").hidden = true; delete loading[M.file]; item.rej(err); }
  })();
  return item.p;
}
function fail(msg) {
  console.error(msg); $("dl").hidden = true;
  const err = new Error(String(msg).split("\n")[0]);
  readyWait?.rej(err);
  for (const [f, item] of Object.entries(loading)) if (!loaded[f]) { delete loading[f]; item.rej(err); }
  job?.rej(err); job = null;
  if (live) stopMic();
  status(L("خطا: ", "Error: ") + err.message);
}
function setBusy(b) {
  working = b;
  $("mic").disabled = !ready || (b && !live);
  $("file").disabled = !ready || b;
  $$(".chip").forEach(c => c.disabled = b);
}
function onWorker(ev) {
  const m = ev.data;
  if (m.type === "ready") { ready = true; setBusy(false); status(L("آماده", "Ready")); readyWait?.res(); }
  else if (m.type === "loaded") { loaded[m.file] = true; $("dl").hidden = true; loading[m.file]?.res(); }
  else if (m.type === "error") fail(m.text);
  else if (m.type === "events") {
    if (job) { for (const e of m.ev) if (e.type === "commit") job.words.push(...e.words); job.on.words?.(job.words.slice()); return; }
    if (live?.skip) return;
    if (!live) return;
    if (m.reset) { live.words = []; live.open = []; live.tail = []; }
    for (const e of m.ev) {
      if (e.type === "commit") { live.words.push(...e.words); live.open = []; live.tail = []; }
      else if (e.type === "replace") { live.words = e.words.slice(); live.open = []; live.tail = []; }
      else if (e.type === "partial") { live.open = e.open; live.tail = e.tail; }
    }
    renderLive(live);
  } else if (m.type === "stopped") {
    if (live?.skip) { live.skip--; return; }
    const l = live?.stopped ? live : null;
    if (l) { live = null; l.done(); }
  } else if (m.type === "progress") {
    if (job) { job.on.pct?.(m.done); if (!job.quiet) { status(L("در حال تبدیل…", "Transcribing…")); fileProgress(m.done); } }
  } else if (m.type === "filedone") {
    $("dl").hidden = true; const j = job; job = null; j?.res({ words: j.words, lang: m.lang, speed: 1 / m.rtf });
  }
}
// 16 kHz mono audio -> words; used by files, and by the pronunciation practice
async function transcribePcm(x, lang, label = "", on = {}, quiet = false) {
  if (job || live) throw new Error(L("موتور مشغول است", "The engine is busy"));
  const mi = MODEL_OF[lang] ?? modelIndexOf(lang);
  await getModel(mi);
  const file = MODELS[mi].file, copy = x.slice();
  return new Promise((res, rej) => {
    job = { words: [], res, rej, label, on, quiet, t0: performance.now(), len: x.length / 16000 };
    if (!quiet) fileProgress(0);
    worker.postMessage({ type: "file", file, x: copy, lang: code(file, lang) }, [copy.buffer]);
  });
}

/* ---------------- automatic language detection (tinylid) ---------------- */
let lid = null, lidLangs = null, lidSeq = 0, lidBooting = null;
const lidWait = {};
function lidBoot() {
  return lidBooting ||= (async () => {
    const n = threads();
    const [wasm, model, mt] = await Promise.all([pick("tinyasr"), local("tinylid.bin.gz"), n > 1 ? pick("tinyasr-mt").catch(() => null) : null]);
    lid = new Worker("lid-worker.js");
    await new Promise((resolve, reject) => {
      lid.onerror = reject;
      lid.onmessage = ev => {
        const m = ev.data;
        if (m.type === "ready") { lidLangs = m.langs; resolve(); }
        else if (m.type === "probs") { lidWait[m.id]?.(m.probs); delete lidWait[m.id]; }
      };
      lid.postMessage({ type: "init", wasm, model, mt, threads: n, helper: helperSrc }, [wasm, model].concat(mt ? [mt] : []));
    });
  })().catch(e => { lidBooting = null; throw e; });
}
function speechOnly(a) {
  const hop = 480, nf = Math.floor(a.length / hop);
  if (!nf) return a.subarray(0, 0);
  const db_ = new Float32Array(nf);
  for (let f = 0; f < nf; f++) { let e = 0; for (let i = f * hop; i < (f + 1) * hop; i++) e += a[i] * a[i]; db_[f] = 10 * Math.log10(e / hop + 1e-12); }
  const floor = [...db_].sort((x, y) => x - y)[Math.floor(nf * 0.1)], thr = Math.max(floor + 12, -55), pad = 7;
  const keep = new Uint8Array(nf);
  for (let f = 0; f < nf; f++) if (db_[f] > thr) for (let g = Math.max(0, f - pad); g <= Math.min(nf - 1, f + pad); g++) keep[g] = 1;
  const out = new Float32Array(keep.reduce((s, k) => s + k, 0) * hop);
  let o = 0;
  for (let f = 0; f < nf; f++) if (keep[f]) { out.set(a.subarray(f * hop, (f + 1) * hop), o); o += hop; }
  return out;
}
// the language of a recording or file: tinylid on its speech (<= 30 s); the last language when it is not sure
async function detectLang(pcm) {
  await lidBoot();
  const x = speechOnly(pcm).slice(0, 30 * 16000);
  if (x.length < 8000) return lastLang();
  const id = ++lidSeq;
  const probs = await new Promise(res => { lidWait[id] = res; lid.postMessage({ type: "predict", id, x }, [x.buffer]); });
  if (!probs) return lastLang();
  const top = [...probs].map((p, i) => ({ lang: lidLangs[i], p })).sort((a, b) => b.p - a.p);
  const t = top.find(t => t.lang in MODEL_OF && t.p >= 0.4);
  if (t) { store.set("lang", t.lang); return t.lang; }
  return lastLang();
}
const concat = chunks => {
  const x = new Float32Array(chunks.reduce((a, c) => a + c.length, 0));
  let k = 0; for (const c of chunks) { x.set(c, k); k += c.length; }
  return x;
};
function wav(pcm, rate = 16000, channels = [pcm]) {
  const nc = channels.length, n = channels[0].length, b = new DataView(new ArrayBuffer(44 + 2 * n * nc));
  const str = (o, t) => [...t].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF"); b.setUint32(4, 36 + 2 * n * nc, true); str(8, "WAVEfmt "); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, nc, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2 * nc, true);
  b.setUint16(32, 2 * nc, true); b.setUint16(34, 16, true); str(36, "data"); b.setUint32(40, 2 * n * nc, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { b.setInt16(o, clamp(channels[c][i], -1, 1) * 32767, true); o += 2; }
  return new Blob([b], { type: "audio/wav" });
}

/* ---------------- microphone ---------------- */
async function openMic(onChunk, { raw = true, stream } = {}) {
  stream ||= await navigator.mediaDevices.getUserMedia({ audio: raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true });
  let ctx;
  try {
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule("mic-worklet.js");
    const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, "p");
    node.port.onmessage = ev => onChunk(ev.data);
    src.connect(node);
    if (ctx.state === "suspended") await ctx.resume();
    return { stream, close() { node.port.onmessage = null; stream.getTracks().forEach(t => t.stop()); ctx.close(); } };
  } catch (err) { stream.getTracks().forEach(t => t.stop()); ctx?.close(); throw err; }
}
let level = 0;
const micError = err => ({ NotAllowedError: L("اجازه داده نشد؛ از تنظیمات مرورگر فعالش کن", "Permission denied; enable it in browser settings"), NotFoundError: L("میکروفونی پیدا نشد", "No microphone found"), NotReadableError: L("میکروفون در اختیار برنامه‌ی دیگری است", "Microphone is in use") }[err.name] || err.message);

// source: "mic", or "system" (the sound of a shared tab / screen; desktop browsers)
async function startMic(source = "mic") {
  if (live || working || !ready) return;
  if (!navigator.mediaDevices?.getUserMedia) return toast(L("میکروفون فقط روی https کار می‌کند", "The microphone needs https"));
  setBusy(true); Player.stop();
  let stream;
  try {
    if (source === "system") {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      s.getVideoTracks().forEach(t => t.stop());
      if (!s.getAudioTracks().length) throw new Error(L("صدا انتخاب نشد؛ گزینه‌ی «Share audio» را روشن کن", "No audio; turn on “Share audio”"));
      stream = new MediaStream(s.getAudioTracks());
      stream.getAudioTracks()[0].onended = () => stopMic();
    }
    const lang = chosen === "auto" ? lastLang() : chosen;
    const mi = chosen === "auto" ? MODEL_OF[lang] : modelIndexOf(chosen), file = MODELS[mi].file;
    await getModel(mi);
    const l = { lang, auto: chosen === "auto", words: [], open: [], tail: [], chunks: [], samples: 0, paused: false, id: uid(), saved: 0 };
    let started = false, peak = 0, raw = true, mic;
    const pending = [];
    const onChunk = x => {
      if (l.paused || l.stopped) { level = 0; return; }
      let sum = 0;
      for (const v of x) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      level = Math.min(1, Math.sqrt(sum / x.length) * 7);
      if (raw && source === "mic" && l.samples >= 32000 && peak < 0.001) {  // only silence from the raw microphone
        raw = false; l.mic.close();
        openMic(onChunk, { raw: false }).then(m => live === l ? l.mic = m : m.close()).catch(e => { stopMic(); status(micError(e)); });
      }
      l.chunks.push(x.slice()); l.samples += x.length;
      $("timer").textContent = mmss(l.samples / 16000);
      if (l.samples - l.saved > 16000 * 5) autosave(l);
      if (!started) return pending.push(x);
      worker.postMessage({ type: "audio", x }, [x.buffer]);
    };
    mic = await openMic(onChunk, { stream });
    l.mic = mic; live = l;
    worker.postMessage({ type: "start", file, lang: code(file, lang) });
    started = true; pending.forEach(x => worker.postMessage({ type: "audio", x }, [x.buffer]));
    Doc.clear(); renderLive(l);
    $("mic").disabled = false; $("orbwrap").classList.add("rec"); $("recbar").hidden = false; $("pause").textContent = L("مکث", "Pause"); $("pause").insertAdjacentHTML("afterbegin", ic("pause"));
    status(L("در حال شنیدن… ", "Listening… ") + "(" + langName(lang) + ")");
    navigator.vibrate?.(30);
    navigator.wakeLock?.request("screen").then(w => { if (live === l) l.wake = w; else w.release(); }).catch(() => {});
  } catch (err) { stream?.getTracks().forEach(t => t.stop()); $("dl").hidden = true; setBusy(false); status(micError(err)); }
}
function togglePause() {
  if (!live || live.stopped) return;
  live.paused = !live.paused; level = 0;
  $("pause").innerHTML = live.paused ? ic("play") + L("ادامه", "Resume") : ic("pause") + L("مکث", "Pause");
  status(live.paused ? L("مکث", "Paused") : L("در حال شنیدن…", "Listening…"));
  if (live.paused) autosave(live);
}
// the recording so far is written to the database, so a closed tab loses at most a few seconds
function autosave(l) {
  l.saved = l.samples;
  const pcm = concat(l.chunks);
  idb("kv", "readwrite", s => s.put({ pcm, words: l.words, lang: l.lang, at: Date.now() }, "recording")).catch(() => {});
}
async function stopMic() {
  const l = live;
  if (!l || l.stopped) return;
  l.stopped = true; l.mic.close(); $("livebox").hidden = true; level = 0; l.wake?.release();
  $("orbwrap").classList.remove("rec"); $("recbar").hidden = true; status(L("در حال نهایی‌کردن…", "Finishing…"));
  const stopped = new Promise(res => l.done = res);
  worker.postMessage({ type: "stop" });
  await stopped;
  const pcm = concat(l.chunks);
  let words = l.words, lang = l.lang;
  setBusy(true);
  try {
    if (l.auto && pcm.length > 8000) {
      const d = await detectLang(pcm);
      if (base(d) !== base(lang)) { lang = d; words = (await transcribePcm(pcm, d, langName(d))).words; }
    }
  } catch (e) { console.warn(e); }
  if (pcm.length > 8000) {
    await Doc.create({ words, lang, media: wav(pcm), pcm, title: L("ضبط ", "Recording ") + new Date().toLocaleString(UI === "en" ? "en" : "fa-IR") });
  }
  await idb("kv", "readwrite", s => s.delete("recording")).catch(() => {});
  setBusy(false); status(L("آماده", "Ready")); navigator.vibrate?.(30);
}
function renderLive(l) {
  if (l.cinema) return;
  queueMicrotask(() => { if (l.stopped) return; const box = $("livebox"); box.hidden = false; box.innerHTML = $("out").innerHTML; box.scrollTop = box.scrollHeight; });
  const join = ws => ws.map((w, i) => (i && !w.join ? " " : "") + esc(w.text)).join("");
  $("out").innerHTML = l.words.length || l.open.length || l.tail.length
    ? `<p class="livep">${join(l.words)} ${join(l.open)} <span class="tail">${join(l.tail)}</span></p>`
    : `<span class="empty">${L("حرف بزن…", "Start speaking…")}</span>`;
  $("out").scrollTop = $("out").scrollHeight;
}

/* ---------------- files (one or many) ---------------- */
const queue = [];
let queueRunning = false, cancelled = false, stayView = false, afterFiles = null;
async function decodePcm(blob) {
  const tmp = new AudioContext();
  let dec;
  try { dec = await tmp.decodeAudioData(await blob.arrayBuffer()); }
  catch { throw new Error(L("صدای این فایل در مرورگر تو باز نشد", "This browser cannot decode the file's audio")); }
  finally { tmp.close(); }
  const off = new OfflineAudioContext(1, Math.ceil(dec.duration * 16000), 16000);
  const s = off.createBufferSource(); s.buffer = dec; s.connect(off.destination); s.start();
  return (await off.startRendering()).getChannelData(0).slice();
}
// big files and film formats: read and recognised piece by piece
async function longFile(f, rest) {
  let media = f;
  if (await Media.needsConvert(f)) {
    const t = L("آماده‌سازی برای پخش", "Preparing for playback") + " · " + f.name;
    progress(t, 0, 0, "conv" + f.name);
    try { media = await Media.convert(f, k => dlm.set({ phase: "conv" + f.name, title: t, k })); }
    catch (e) { console.warn(e); toast(e.message); }
  }
  const reader = await Media.audioReader(f), t0 = performance.now();
  const title = L("در حال تبدیل گفتار به متن", "Transcribing") + " · " + f.name + rest, phase = "long" + f.name;
  const show = (k, at, n) => { const passed = (performance.now() - t0) / 1000; dlm.set({ phase, title, k, rows: [[L("طول فایل", "Length"), mmss(reader.duration)], [L("پردازش شده", "Processed"), mmss(at)],
    [L("سرعت", "Speed"), passed > 1 && at ? num(at / passed) + "×" : "…"], [L("کلمه‌ی پیدا شده", "Words found"), num(n)]] }); };
  progress(title, 0, 0, phase);
  try {
    const r = await Media.transcribeLong(reader, { language: chosen, alive: () => !cancelled, onPiece: (w, k, at) => show(k, at, w.length) });
    return r && { ...r, media, speed: reader.duration / ((performance.now() - t0) / 1000) };
  } finally { reader.close(); }
}
async function addFiles(files, { stay = false, then } = {}) {
  const all = [...files];
  if (all.length && all.every(f => /\.(srt|vtt)$/i.test(f.name))) { Cinema.open(); return Cinema.load(all[0]); }
  const list = all.filter(Media.accepts);
  if (!list.length) return toast(L("فایل صوتی یا تصویری انتخاب کن", "Choose audio or video files"));
  if (!ready) return toast(L("موتور هنوز آماده نیست", "The engine is not ready yet"));
  queue.push(...list);
  if (queueRunning) return toast(L("به صف اضافه شد", "Added to the queue"));
  if (live || working) { queue.length = 0; return toast(L("اول کار فعلی را تمام کن", "Finish the current task first")); }
  stayView = stay; afterFiles = then;
  if (!stay) { go("home"); $("drop").previousElementSibling.scrollIntoView({ block: "start", behavior: "smooth" }); }
  queueRunning = true; cancelled = false; $("cancel").hidden = false; setBusy(true); Player.stop();
  let ok = 0;
  while (queue.length && !cancelled) {
    const f = queue.shift(), rest = queue.length ? L(` (${num(queue.length)} فایل در صف)`, ` (${queue.length} queued)`) : "";
    try {
      status(L("خواندن ", "Reading ") + f.name + rest); progress(L("خواندن فایل", "Reading the file") + " · " + f.name, 0, 0, "read" + f.name);
      const tags = await readTags(f);
      let data = null;
      if (!Media.isLong(f)) {
        try {
          const pcm = await decodePcm(f);
          if (cancelled) break;
          if (pcm.length > 16000 * 600) throw new Error("long");
          const lang = chosen === "auto" ? await detectLang(pcm) : chosen;
          const r = await transcribePcm(pcm, lang, f.name + rest);
          data = { words: r.words, lang: r.lang || lang, pcm, media: f, speed: r.speed };
        } catch (e) { if (cancelled) break; console.warn(e); }
      }
      data ||= await longFile(f, rest);
      if (!data || cancelled) break;
      await Doc.create({ words: data.words, lang: data.lang, media: data.media, pcm: data.pcm, peaks: data.peaks, dur: data.dur, tags, title: tags.title ? [tags.artist, tags.title].filter(Boolean).join(" - ") : f.name });
      ok++;
      status(L(`تمام شد · ${num(data.speed)} برابر سریع‌تر از زمان واقعی`, `Done · ${num(data.speed)}× real time`));
    } catch (e) { if (!cancelled) { status(f.name + ": " + e.message); toast(e.message); } }
    $("dl").hidden = true;
  }
  queueRunning = false; stayView = false; $("cancel").hidden = true; $("dl").hidden = true;
  if (!cancelled) { setBusy(false); if (ok) { toast(L("متن آماده است", "Your text is ready")); celebrate(); afterFiles?.(); } }
  afterFiles = null;
}
// recognition of a file runs in one go inside the worker: cancelling restarts the engine
async function cancelWork() {
  cancelled = true; queue.length = 0; $("cancel").hidden = true; $("dl").hidden = true;
  worker.terminate(); job?.rej(new Error("cancelled")); job = null;
  for (const k in loaded) delete loaded[k];
  for (const k in loading) { loading[k].rej(new Error("cancelled")); delete loading[k]; }
  ready = false; setBusy(false);
  await boot(); toast(L("لغو شد", "Cancelled"));
}
