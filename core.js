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
  toast(L("کپی شد ✅", "Copied ✅"));
}

/* sheets (bottom panels) built on demand */
let sheetClose = null;
function sheet(title, html, { wide = false, onClose } = {}) {
  closeSheet();
  const shade = document.createElement("div"); shade.className = "shade";
  const el = document.createElement("aside"); el.className = "sheet" + (wide ? " wide" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", title);
  el.innerHTML = `<div class="sheethead"><h3>${esc(title)}</h3><button class="ic sm x" aria-label="${L("بستن", "Close")}">✕</button></div><div class="sheetbody">${html}</div>`;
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
