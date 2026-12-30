/* Wiring, effects, install, shared files, start-up. GPL-3.0-or-later. */
"use strict";
(() => {
  // interface language: Persian is in the page; English comes from data-en
  if (UI === "en") {
    document.documentElement.lang = "en"; document.documentElement.dir = "ltr";
    $$("[data-en]").forEach(e => e.textContent = e.dataset.en);
    $$("[data-en-title]").forEach(e => { e.title = e.dataset.enTitle; e.setAttribute("aria-label", e.dataset.enTitle); });
    document.title = "Avanevis | offline speech to text";
  }
  paintIcons(); Player.init(); Doc.init(); Tools.theme();
  $$("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
  go("home");
  $$("[data-pick]").forEach(i => { i.accept = Media.ACCEPT + ",.srt,.vtt"; i.onchange = () => { const f = [...i.files]; i.value = ""; addFiles(f, { stay: true }); }; });
  $$("[data-lib]").forEach(b => b.onclick = () => Tools.library());
  $$("[data-cur]").forEach(e => e.textContent = L("هنوز فایلی باز نیست", "No file open yet"));
  // a small effect where a button is pressed
  addEventListener("pointerdown", e => {
    const t = e.target.closest?.(".act,.item-card,.drop,.chip,.pb,.ic,.side button"); if (!t || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = document.createElement("span"), box = t.getBoundingClientRect(); r.className = "ripple";
    r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; r.style.setProperty("--to", Math.max(box.width, box.height) / 8);
    document.body.append(r); setTimeout(() => r.remove(), 600);
  }, { passive: true });
  Media.clean();
  $("pron").onclick = Learn.pronounce; $("clozeBtn").onclick = Learn.cloze; $("noteBtn").onclick = Learn.notebook;
  $("libBtn2").onclick = () => Tools.library(); $("libBtn3").onclick = () => Tools.library(); $("langBtn2").onclick = () => Tools.languages();

  $("mic").onclick = () => live ? stopMic() : startMic();
  $("pause").onclick = togglePause;
  $("sys").onclick = () => startMic("system");
  if (!navigator.mediaDevices?.getDisplayMedia || /Android|iPhone|iPad/i.test(navigator.userAgent)) $("sys").hidden = true;
  $("cancel").onclick = cancelWork;
  $("file").onchange = () => { const f = [...$("file").files]; $("file").value = ""; addFiles(f); };
  const hasFiles = e => e.dataTransfer?.types.includes("Files");
  addEventListener("dragover", e => { if (hasFiles(e)) { e.preventDefault(); $("drop").classList.add("over"); } });
  addEventListener("dragleave", e => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
  addEventListener("drop", e => { if (hasFiles(e)) { e.preventDefault(); $("drop").classList.remove("over"); if (!document.querySelector(".sheet,.cinema")) addFiles(e.dataTransfer.files); } });

  $$(".chip[data-lang]").forEach(c => c.onclick = () => setChoice(c.dataset.lang));
  const on = { cineBtn: Cinema.open, langBtn: Tools.languages, libBtn: Tools.library, modelsBtn: Tools.models, setBtn: Tools.settings, find: () => Tools.find(), fix: Tools.fixPersian, gloss: Tools.glossary, smart: Tools.smart,
    exportBtn: Export.menu, exportBtn2: Export.menu, storyBtn: () => Studio.story(null, Player.el.currentTime || 0), subBtn: Studio.subtitles, linesBtn: () => Studio.lines(Player.el.currentTime) };
  for (const [id, f] of Object.entries(on)) $(id).onclick = () => f();
  $("themeBtn").onclick = () => { store.set("theme", document.documentElement.dataset.theme === "light" ? "dark" : "light"); Tools.theme(); };
  $("copy").onclick = () => Export.need() && copyText(Doc.text());
  $("share").onclick = () => Export.need() && (navigator.share ? navigator.share({ text: Doc.text() }).catch(() => {}) : copyText(Doc.text()));
  $("clear").onclick = () => { if (live || working) return toast(L("اول کار فعلی را تمام کن", "Finish the current task first")); Doc.clear(); store.set("last", ""); toast(L("پروژه بسته شد؛ در کتابخانه می‌ماند", "Closed; it stays in the library")); };

  let fs = +store.get("fs", "17");
  const font = n => { fs = clamp(n, 14, 34); $("out").style.setProperty("--fs", fs + "px"); store.set("fs", fs); };
  font(fs); $("bigger").onclick = () => font(fs + 2); $("smaller").onclick = () => font(fs - 2);
  const full = v => { $("card").classList.toggle("full", v); document.body.classList.toggle("noscroll", v); $("full").innerHTML = ic(v ? "x" : "expand"); };
  $("full").onclick = () => full(!$("card").classList.contains("full"));

  addEventListener("keydown", e => {
    if (document.querySelector(".cinema") && !document.querySelector(".sheet")) return;
    if (e.key === "Escape") { if (document.querySelector(".sheet")) closeSheet(); else full(false); return; }
    const t = document.activeElement;
    if (document.querySelector(".sheet,.lock,.cinema") || /INPUT|TEXTAREA|SELECT|BUTTON|A/.test(t.tagName) || t.isContentEditable || t.id === "wave") return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); $(e.shiftKey ? "redo" : "undo").click(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space") { e.preventDefault(); Doc.project?.media && !live ? Player.toggle() : $("mic").disabled || $("mic").click(); }
    else if (e.key === "ArrowLeft") Player.skip(-5);
    else if (e.key === "ArrowRight") Player.skip(5);
    else if (e.code === "KeyA") $("setA").click();
    else if (e.code === "KeyB") $("setB").click();
    else if (e.code === "KeyM") $("mark").click();
    else if (e.code === "KeyN") Player.sentence(1);
    else if (e.code === "KeyP") Player.sentence(-1);
    else if (e.code === "KeyR") startMic();
  });
  addEventListener("pagehide", () => Doc.project && Doc.persist());
  addEventListener("beforeunload", e => { if (live || working) e.preventDefault(); });

  /* orb waveform */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let smooth = 0;
  function draw(t) {
    requestAnimationFrame(draw);
    if (document.body.dataset.view !== "home") return;
    const c = $("viz"), g = c.getContext("2d"), R = c.width / 2, N = 72;
    smooth += (level - smooth) * 0.2; level *= 0.94;
    $("orbwrap").style.setProperty("--lvl", smooth.toFixed(3));
    g.clearRect(0, 0, c.width, c.height);
    g.save(); g.translate(R, R); g.lineCap = "round"; g.lineWidth = 5;
    for (let i = 0; i < N; i++) {
      const wave = reduce ? 0.5 : (Math.sin(i * 0.55 + t / 260) + Math.sin(i * 0.23 - t / 410) + 2) / 4;
      const len = 4 + wave * (7 + smooth * 105), r = R * 0.56;
      g.save(); g.rotate(i / N * Math.PI * 2);
      g.strokeStyle = `hsla(${358 + Math.sin(i / N * Math.PI * 2 + t / 1500) * 30}, 80%, 52%, ${(live ? .35 : .14) + wave * (live ? .6 : .3)})`;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r - len); g.stroke(); g.restore();
    }
    g.restore();
  }
  requestAnimationFrame(draw);
  const net = () => $("net").textContent = navigator.onLine ? L("روی دستگاه تو", "On your device") : L("حالت آفلاین", "Offline");
  addEventListener("online", net); addEventListener("offline", net);

  /* install */
  let prompt_ = null;
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) $("installBtn").hidden = true;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt_ = e; });
  addEventListener("appinstalled", () => { $("installBtn").hidden = true; toast(L("نصب شد", "Installed")); });
  $("installBtn").onclick = async () => {
    if (prompt_) { prompt_.prompt(); await prompt_.userChoice; prompt_ = null; return; }
    sheet(L("نصب آوانویس", "Install Avanevis"), `<p><b>${L("اندروید (کروم)", "Android (Chrome)")}:</b> ${L("منوی ⋮ و بعد «Install app»", "⋮ menu, then “Install app”")}</p><p><b>${L("آیفون (Safari)", "iPhone (Safari)")}:</b> ${L("دکمه‌ی Share و بعد «Add to Home Screen»", "Share, then “Add to Home Screen”")}</p><p><b>${L("کامپیوتر", "Computer")}:</b> ${L("آیکون نصب کنار نوار آدرس", "The install icon in the address bar")}</p>`);
  };

  setChoice(chosen); Doc.render(); $("title").hidden = true; net(); Tools.lock();

  /* service worker: offline, shared files, and the headers WebAssembly threads need */
  if (window.isSecureContext && "serviceWorker" in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) toast(L("نسخه‌ی تازه آماده است؛ صفحه را دوباره باز کن", "A new version is ready; reopen the page")); });
    navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then(() => {
      if (self.crossOriginIsolated) return;
      let tried = false;
      try { tried = sessionStorage.getItem("avanevis.coi") === "1"; sessionStorage.setItem("avanevis.coi", "1"); } catch { tried = true; }
      if (!tried) location.reload();
    }).catch(err => console.warn("sw.js:", err));
    navigator.storage?.persist?.().catch(() => {});
  }

  async function restoreLast() {
    // history kept by the first version becomes library projects
    for (const [i, h] of store.json("history", []).entries()) {
      const d = 1;
      await idb("projects", "readwrite", s => s.put({ id: "old" + h.at + i, title: h.text.slice(0, 40), created: h.at, updated: h.at, folder: "", tags: "", lang: "fa", type: "audio", media: null, mediaName: "",
        segments: [{ id: uid(), start: 0, end: d, words: [{ t: h.text, s: 0, e: d, j: false }], text: h.text, para: false, hl: false }], peaks: [], dur: 0, pos: 0, marks: [], meta: {}, cover: null }));
    }
    store.set("history", "[]");
    const id = store.get("last");
    if (id) { const x = await idb("projects", "readonly", s => s.get(id)); if (x && !Doc.project) Doc.open(x); }
    const rec = await idb("kv", "readonly", s => s.get("recording"));
    if (rec?.pcm?.length > 16000 && confirm(L("یک ضبط نیمه‌تمام پیدا شد. بازیابی شود؟", "An unfinished recording was found. Recover it?"))) {
      await Doc.create({ words: rec.words, lang: rec.lang, media: wav(rec.pcm), pcm: rec.pcm, title: L("ضبط بازیابی‌شده", "Recovered recording") });
    }
    if (rec) await idb("kv", "readwrite", s => s.delete("recording"));
  }
  // files sent to the installed app with the system's "Share"
  async function takeShared() {
    if (!window.caches) return;
    const c = await caches.open("avanevis-share"), keys = await c.keys();
    const files = [];
    for (const k of keys) { const r = await c.match(k), b = await r.blob(); files.push(new File([b], decodeURIComponent(r.headers.get("x-name") || "shared"), { type: b.type })); await c.delete(k); }
    if (location.search) history.replaceState(null, "", location.pathname);
    if (files.length) addFiles(files);
  }
  restoreLast().catch(console.warn).finally(() => window.appReady = true);
  boot().then(takeShared).catch(err => status(L("راه‌اندازی نشد: ", "Could not start: ") + err.message));
})();
