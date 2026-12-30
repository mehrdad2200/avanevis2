/* Avanevis core: helpers, language of the interface, storage, sheets. GPL-3.0-or-later. */
"use strict";
const $ = id => document.getElementById(id);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const store = {
  get(k, d = null) { try { const v = localStorage.getItem("avanevis." + k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("avanevis." + k, v); } catch {} },
  json(k, d) { try { return JSON.parse(this.get(k)) ?? d; } catch { return d; } },
  put(k, v) { this.set(k, JSON.stringify(v)); },
};
const UI = store.get("ui", "fa");
const L = (fa, en) => UI === "en" ? en : fa;
const num = n => Number(n).toLocaleString(UI === "en" ? "en-US" : "fa-IR", { maximumFractionDigits: 1 });
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600); return (h ? h + ":" : "") + String(Math.floor(s / 60) % 60).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
const status = s => $("status").textContent = s;
let toastTimer;
function toast(s) {
  const t = $("toast"); t.textContent = s; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
async function shareFile(blob, name, text) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e.name === "AbortError") return; } }
  download(blob, name); toast(L("فایل ذخیره شد", "File saved"));
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select();
    const ok = document.execCommand("copy"); a.remove();
    if (!ok) { toast(L("کپی نشد", "Could not copy")); return; }
  }
  toast(L("کپی شد", "Copied"));
}

const ICONS = {
  range: '<path d="M5 4v16M19 4v16M9 12h6M11 9.5 8.500 12l2.500 2.500M13 9.5l2.500 2.500-2.500 2.500"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>',
  text: '<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>',
  clap: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="m3.500 9 2-5 15.500 2.500-.5 2.500M9 4.700 11.500 9M14.500 5.600 17 9"/>',
  tools: '<path d="m4 20 11-11M14 4v2M19 9h2M17.500 5.500 19 4M9 4l.8 2.200L12 7l-2.200.8L9 10l-.8-2.200L6 7l2.200-.8zM18 14l.8 2.200L21 17l-2.200.8L18 20l-.8-2.200L15 17l2.200-.8z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500Z"/>',
  upload: '<path d="M12 15V4m0 0L8 8m4-4 4 4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M4 19.500h16"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8.500 20h7M12 16v4"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  story: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 7h2M4 7v10M20 7v10"/>',
  cc: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M7 14h4M14 14h3M7 10.500h2M12 10.500h5"/>',
  lines: '<path d="M4 6h10M4 11h7M4 16h5M14 19l1-3.500 5-5 2.500 2.500-5 5z"/>',
  export: '<path d="M13 4h7v7M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  cap: '<path d="M12 5 2.500 9.500 12 14l9.500-4.500zM6.500 11.500V16c3 2.500 8 2.500 11 0v-4.500M21.500 9.500V15"/>',
  play: '<path class="f" d="M8 5.500v13l11-6.500z"/>',
  pause: '<path d="M9 5.500v13M15 5.500v13"/>',
  stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="2"/>',
  prev: '<path d="M17 6 9 12l8 6zM6 6v12"/>',
  next: '<path d="m7 6 8 6-8 6zM18 6v12"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="m5 19 1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L9 18zM14 7l3 3"/>',
  undo: '<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10"/>',
  redo: '<path d="m15 7 5 5-5 5M20 12H9a5 5 0 0 0 0 10"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  wand: '<path d="m4 20 12-12M15 4v3M19.500 8.500h-3M19 4l-2 2M10 4v2M9 5h2"/>',
  book: '<path d="M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 1h12v-3"/>',
  addword: '<path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-1.500H4zM20 12v5.500h-6a2 2 0 0 0-2 1.500M17 4v6M14 7h6"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  share: '<circle cx="6" cy="12" r="2.500"/><circle cx="17" cy="6" r="2.500"/><circle cx="17" cy="18" r="2.500"/><path d="m8.300 10.800 6.400-3.600M8.300 13.200l6.400 3.600"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 10.500v6M13.500 10.500v6"/>',
  star: '<path d="m12 4 2.400 5 5.400.7-4 3.800 1 5.400-4.800-2.700-4.800 2.700 1-5.400-4-3.800 5.400-.7z"/>',
  repeat: '<path d="m17 3 3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="9" cy="10" r="1.500"/><path d="m5 18 5-5 3 3 3-3 4 4"/>',
  volume: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>',
  noise: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/>',
  skip: '<path d="m5 6 7 6-7 6zM13 6l7 6-7 6z"/>',
  cut: '<circle cx="6.500" cy="7" r="2.500"/><circle cx="6.500" cy="17" r="2.500"/><path d="M8.500 8.500 20 18M8.500 15.500 20 6"/>',
  bookmark: '<path d="M7 4h10v17l-5-4-5 4z"/>',
  layers: '<path d="M12 3 3 7.500l9 4.500 9-4.500zM3 12l9 4.500 9-4.500M3 16.500 12 21l9-4.500"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  install: '<rect x="6" y="3" width="12" height="18" rx="2.500"/><path d="M12 8v7m0 0 3-3m-3 3-3-3"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17-5-5-5-12 0-17"/>',
  chev: '<path d="m14 6-6 6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  merge: '<path d="M7 4v3l5 5 5-5V4M12 12v8m0 0-3-3m3 3 3-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cards: '<rect x="7" y="7" width="13" height="13" rx="2.500"/><path d="M4 15V6a2 2 0 0 1 2-2h9"/>',
  ear: '<path d="M7 9a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-5.500 1.500M10 9.500a2 2 0 0 1 4 0"/>',
  music: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.01"/>',
  tg: '<path class="f" d="M21.900 4.300 18.600 19.800c-.25 1.100-.9 1.350-1.820.84l-5.020-3.700-2.420 2.330c-.27.270-.5.500-1.010.500l.36-5.120 9.320-8.420c.4-.360-.09-.560-.63-.200L5.860 13.280.9 11.730c-1.08-.340-1.100-1.080.22-1.600L20.500 2.660c.9-.330 1.690.2 1.4 1.640Z"/>',
  github: '<path class="f" d="M12 .5A11.5 11.5 0 0 0 8.4 22.9c.6.1.8-.25.8-.56v-2c-3.2.7-3.9-1.36-3.9-1.36-.52-1.34-1.28-1.700-1.28-1.700-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.190 1.77 1.190 1.030 1.77 2.7 1.260 3.36.96.1-.75.4-1.260.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.260.45-2.29 1.190-3.10-.12-.29-.52-1.47.11-3.05 0 0 .97-.31 3.180 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.170-1.18 3.170-1.18.63 1.58.23 2.76.11 3.05.74.81 1.190 1.84 1.190 3.10 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.140v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/>',
};
const ic = n => `<svg class="i i-${n}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const paintIcons = (root = document) => $$("[data-ic]", root).forEach(e => e.innerHTML = ic(e.dataset.ic));

/* sections of the app */
function go(view) {
  document.body.dataset.view = view;
  $$("[data-go]").forEach(b => b.classList.toggle("on", b.dataset.go === view));
  scrollTo(0, 0);
  if (view === "text" && typeof Player !== "undefined" && Player.el) Player.draw();
}

/* progress panel: percent, time passed, time left and whatever else the job reports */
function meter(host) {
  let t0 = 0, phase = null, state = {}, timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; };
  function draw() {
    if (!host.isConnected || host.hidden) return stop();
    if (!host.firstElementChild?.classList.contains("mt-top"))
      host.innerHTML = `<div class="mt-top"><b></b><strong></strong></div><div class="bar"><i></i></div><div class="mt-grid"></div>`;
    const passed = (performance.now() - t0) / 1000, k = state.k;
    const left = k > 0.02 && passed > 0.8 ? passed * (1 - k) / k : state.left ?? null;
    host.querySelector("b").textContent = state.title || "";
    host.querySelector("strong").textContent = k == null ? "" : num(Math.floor(clamp(k, 0, 1) * 100)) + L("٪", "%");
    host.classList.toggle("busy", k == null);
    host.querySelector(".bar i").style.width = k == null ? "" : clamp(k, 0, 1) * 100 + "%";
    const rows = [[L("زمان گذشته", "Elapsed"), mmss(passed)], [L("زمان مانده", "Remaining"), left == null ? "…" : mmss(Math.ceil(left))],
      [L("کل (تقریبی)", "Total (est.)"), left == null ? "…" : mmss(Math.ceil(passed + left))], ...(state.rows || [])];
    host.querySelector(".mt-grid").innerHTML = rows.map(([a, v]) => `<div><small>${esc(a)}</small><span dir="ltr">${esc(v)}</span></div>`).join("");
  }
  return {
    set(next) {
      if (next.phase !== phase || host.hidden || !timer) { if (next.phase !== phase || host.hidden) t0 = performance.now(); phase = next.phase; }
      state = next; host.hidden = false; draw();
      timer ||= setInterval(draw, 500);
    },
    stop,
  };
}
const size = bytes => num(bytes / 1e6) + " MB";

/* sheets (bottom panels) built on demand */
let sheetClose = null;
function sheet(title, html, { wide = false, onClose } = {}) {
  closeSheet();
  const shade = document.createElement("div"); shade.className = "shade";
  const el = document.createElement("aside"); el.className = "sheet" + (wide ? " wide" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", title);
  el.innerHTML = `<div class="sheethead"><h3>${esc(title)}</h3><button class="ic sm x" aria-label="${L("بستن", "Close")}">${ic("x")}</button></div><div class="sheetbody">${html}</div>`;
  document.body.append(shade, el); document.body.classList.add("noscroll");
  sheetClose = () => { shade.remove(); el.remove(); document.body.classList.remove("noscroll"); sheetClose = null; onClose?.(); };
  shade.onclick = el.querySelector(".x").onclick = () => closeSheet();
  return el.querySelector(".sheetbody");
}
const closeSheet = () => sheetClose?.();

/* IndexedDB: the library of projects and small blobs */
let dbp;
function db() {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open("avanevis", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("projects", { keyPath: "id" }); r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idb(name, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(name, mode), r = fn(t.objectStore(name));
    t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error);
  });
}
