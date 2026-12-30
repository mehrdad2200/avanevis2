/* Built-in film player with soft subtitles (drawn over the video, never burned in).
   The sound is read and transcribed piece by piece, starting where you are watching, so films of any size work.
   An .srt / .vtt file can be loaded instead. GPL-3.0-or-later. */
"use strict";
const Cinema = (() => {
  let box = null, v, url, file, playable = null, cues = [], mode = "", token = 0, result = null, words = [], running = false, abort = null, shift = 0, on = true;
  const q = s => box.querySelector(s);
  const info = s => { if (box) q(".cine-info").textContent = s; };

  function toCues(w) {
    const out = [];
    for (const s of Doc.segment(w)) for (let i = 0; i < s.words.length; i += 12) {
      const part = s.words.slice(i, i + 12);
      out.push({ start: i ? part[0].s : s.start, end: i + 12 >= s.words.length ? s.end : s.words[i + 12].s, text: Doc.textOf(part) });
    }
    return out;
  }
  function parse(text) {
    const sec = t => t.replace(",", ".").split(":").reduce((a, x) => a * 60 + +x, 0);
    return text.replace(/\r/g, "").split(/\n\n+/).map(block => {
      const lines = block.split("\n"), i = lines.findIndex(l => l.includes("-->"));
      if (i < 0) return null;
      const [a, b] = lines[i].split("-->").map(x => x.trim().split(/\s+/)[0]);
      return { start: sec(a), end: sec(b), text: lines.slice(i + 1).join("\n").replace(/<[^>]+>|\{[^}]*\}/g, "").trim() };
    }).filter(c => c && c.text && isFinite(c.start) && isFinite(c.end));
  }
  // .srt files in Persian are often Windows-1256, not UTF-8
  async function readSubs(f) {
    const data = await f.arrayBuffer();
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(data); } catch { text = new TextDecoder("windows-1256").decode(data); }
    return parse(text.replace(/^\ufeff/, ""));
  }
  function show() {
    if (!box || !v) return;
    const t = v.currentTime - shift, el = q(".cine-sub span");
    let text = "";
    if (on) text = cues.find(c => t >= c.start && t < c.end + 0.2)?.text || "";
    if (el.textContent !== text) el.textContent = text;
    el.hidden = !text;
    q(".cine-seek").max = v.duration || 0;
    if (document.activeElement !== q(".cine-seek")) q(".cine-seek").value = v.currentTime;
    q(".cine-time").textContent = mmss(v.currentTime) + " / " + mmss(v.duration);
  }

  /* ---------- transcription, piece by piece ---------- */
  async function listen(my, ready_) {
    mode = "auto"; running = true; info(L("خواندن صدای فیلم…", "Reading the sound track…"));
    await ready_;
    if (my !== token) return;
    const reader = await Media.audioReader(file);
    let t0 = 0;
    try {
      const r = await Media.transcribeLong(reader, {
        language: chosen, head: () => v?.currentTime || 0, alive: () => my === token,
        onPiece: (w, k, at) => {
          if (my !== token) return;
          words = w; cues = toCues(w); show();
          t0 ||= performance.now() - 1000;
          const passed = (performance.now() - t0) / 1000;
          info(L("ساخت زیرنویس ", "Making subtitles ") + num(Math.floor(100 * k)) + L("٪", "%") + " · " + mmss(at) + " / " + mmss(reader.duration) + (k > .03 && k < 1 ? " · " + L("مانده ", "left ") + mmss(Math.ceil(passed * (1 - k) / k)) : ""));
        },
      });
      if (my !== token || !r) return;
      result = r; words = r.words; cues = toCues(words); running = false; show(); setBusy(false); $("dl").hidden = true;
      info(cues.length ? L("زیرنویس کامل شد ✓", "Subtitles complete ✓") : L("گفتاری پیدا نشد", "No speech found"));
    } finally { reader.close(); }
  }

  /* ---------- open / close ---------- */
  function stopEngine() {
    token++; running = false;
    if (job) cancelWork(); else if (ready) setBusy(false);
  }
  function play(src) {
    playable = src;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(src);
    const at = v.currentTime || 0;
    v.src = url; v.playbackRate = +q(".cine-rate").value;
    if (at) v.currentTime = at;
    v.play().catch(() => {});
  }
  // a copy the browser can play: picture kept as it is, sound made compatible
  async function prepare(my) {
    const signal = abort.signal;
    const msg = L("آماده‌سازی فیلم برای پخش", "Preparing the film for playback");
    info(msg);
    try {
      const out = await Media.convert(file, k => { if (my === token && !words.length) info(msg + " · " + num(Math.round(k * 100)) + L("٪", "%")); }, signal);
      if (my === token && box) play(out);
    } catch (e) { if (!signal.aborted && my === token) { console.warn(e); toast(e.message); play(file); } }
  }
  async function load(f, subs) {
    if (!box) open();
    if (/\.(srt|vtt)$/i.test(f.name)) {
      const list = await readSubs(f);
      if (!list.length) return toast(L("زیرنویسی در این فایل پیدا نشد", "No subtitles found in this file"));
      if (running) stopEngine();
      mode = "file"; cues = list; shift = 0; info(L("زیرنویس از فایل: ", "Subtitles from: ") + f.name); return show();
    }
    if (!Media.accepts(f)) return toast(L("فیلم یا فایل زیرنویس رها کن", "Drop a video or a subtitle file"));
    if (!subs && (!ready || live || working && !running)) return toast(L("اول کار فعلی را تمام کن", "Finish the current task first"));
    if (running) stopEngine();
    abort?.abort(); abort = new AbortController();
    const my = ++token;
    file = f; playable = null; cues = []; words = []; result = null; mode = ""; shift = 0;
    const old = q("video"); v = document.createElement("video"); v.playsInline = true; old.replaceWith(v);
    for (const e of ["timeupdate", "seeked", "loadedmetadata"]) v.addEventListener(e, show);
    for (const e of ["play", "pause"]) v.addEventListener(e, () => { if (box) q(".cine-play").innerHTML = ic(v.paused ? "play" : "pause"); });
    v.addEventListener("click", toggle);
    let retried = false;
    v.addEventListener("error", () => {
      if (my !== token || !v.src) return;
      if (playable === file && !retried) { retried = true; prepare(my); }
      else info(L("مرورگر تصویر این فیلم را پخش نمی‌کند؛ زیرنویس و خروجی همچنان کار می‌کند", "This browser cannot show this picture; subtitles and export still work"));
    });
    q(".cine-drop").hidden = true; q(".cine-name").textContent = f.name;
    Player.stop();
    try {
      const needs = await Media.needsConvert(f), p = await Media.probe(f);
      if (my !== token) return;
      let ready_ = null;
      if (needs) { retried = true; const made = prepare(my); if (!p?.canAudio) ready_ = made; } else play(f);
      if (subs) return load(subs);
      setBusy(true);
      await listen(my, ready_);
    } catch (e) { if (my === token) { running = false; info(e.message); setBusy(false); $("dl").hidden = true; } }
  }
  const toggle = () => v.src && (v.paused ? v.play() : v.pause());
  const skip = d => v.src && (v.currentTime = clamp(v.currentTime + d, 0, v.duration || 0));
  function look() {
    const s = store.json("cine", { size: 5, color: "#ffffff", bg: 0.45, pos: 8 });
    const el = q(".cine-sub"); el.style.setProperty("--size", s.size); el.style.color = s.color; el.style.setProperty("--bg", s.bg); el.style.bottom = s.pos + "%";
    return s;
  }
  const baseName = () => (file?.name || "subtitle").replace(/\.[^.]+$/, "");
  function subtitleFile() {
    if (!cues.length) return toast(L("هنوز زیرنویسی نیست", "No subtitles yet"));
    // same name as the film, so desktop and TV players pick it up as a soft subtitle
    const srt = Export.srt(cues.map(c => ({ ...c, start: c.start + shift, end: c.end + shift })));
    download(new Blob(["\ufeff" + srt], { type: "application/x-subrip" }), baseName() + ".srt");
  }
  function exportFilm() {
    if (!file) return toast(L("اول فیلم را باز کن", "Open a film first"));
    if (running && !confirm(L("زیرنویس هنوز کامل نشده. با همین مقدار خروجی بگیرم؟", "The subtitles are not finished. Export what there is?"))) return;
    const lines = cues.slice(), raw = words.slice(), from = mode;
    v.pause();
    Exporter.dialog({ file, shift, cues: style => from === "file" ? lines.map(c => ({ start: c.start, end: c.end, words: [{ t: c.text, s: c.start, e: c.end }] })) : Studio.chunks(Doc.segment(raw), style.words) });
  }
  async function keep() {
    if (running || !cues.length) return toast(L("بعد از کامل شدن زیرنویس می‌شود", "Available once the subtitles are complete"));
    const media = playable || file;
    if (mode === "file") {
      const list = cues;
      await Doc.create({ words: [], lang: lastLang(), media, peaks: new Array(600).fill(.2), dur: v.duration || list.at(-1).end, title: file.name });
      Doc.change(() => Doc.project.segments = list.map(c => { const s = { id: uid(), start: c.start, end: c.end, words: [], text: "", para: false, hl: false }; Doc.setText(s, c.text.replace(/\n/g, " ")); return s; }));
    } else await Doc.create({ words, lang: result.lang, media, peaks: result.peaks, dur: result.dur, title: file.name });
    toast(L("در کتابخانه ذخیره شد؛ می‌توانی ویرایشش کنی", "Saved to the library; you can edit it"));
    close();
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    else v.webkitEnterFullscreen?.();
  }
  function close() {
    if (!box) return;
    abort?.abort(); stopEngine(); v?.pause(); if (url) URL.revokeObjectURL(url);
    if (document.fullscreenElement) document.exitFullscreen();
    box.remove(); box = null; url = null; mode = ""; cues = []; words = []; result = null; file = playable = null;
    document.body.classList.remove("noscroll");
  }
  function open() {
    if (box) return;
    box = document.createElement("div"); box.className = "cinema";
    const s = store.json("cine", { size: 5, color: "#ffffff", bg: 0.45, pos: 8 });
    box.innerHTML = `<div class="cine-top"><button class="pb cine-x" aria-label="close">${ic("x")}</button><span class="cine-name" dir="auto"></span><span class="cine-info"></span></div>
      <div class="cine-stage"><video playsinline></video><div class="cine-sub"><span dir="auto" hidden></span></div>
        <label class="cine-drop"><b>${ic("film")} ${L("فیلم را اینجا رها کن", "Drop a film here")}</b><small>${L("یا بزن و انتخاب کن · فایل SRT / VTT هم قبول است", "or tap to choose · SRT / VTT files work too")}</small><input type="file" accept="${Media.ACCEPT},.srt,.vtt" hidden></label></div>
      <div class="cine-bar" dir="ltr"><input type="range" class="cine-seek" min="0" step="0.1" value="0">
        <div class="row"><button class="pb" data-s="-10">−10</button><button class="pb play cine-play">${ic("play")}</button><button class="pb" data-s="10">+10</button><span class="cine-time"></span>
          <select class="cine-rate">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(r => `<option value="${r}"${r === 1 ? " selected" : ""}>${r}×</option>`).join("")}</select>
          <button class="pb on cine-cc">CC</button><button class="pb cine-full">${ic("expand")}</button></div></div>
      <button class="act primary cine-export">${ic("export")}${L("خروجی گرفتن از فیلم", "Export the film")}</button>
      <details class="cine-more"><summary>${L("تنظیم زیرنویس", "Subtitle settings")}</summary><div class="row">
        <label>${L("اندازه", "Size")}<input type="range" data-k="size" min="3" max="11" step="0.5" value="${s.size}"></label>
        <label>${L("رنگ", "Colour")}<input type="color" data-k="color" value="${s.color}"></label>
        <label>${L("کادر", "Box")}<input type="range" data-k="bg" min="0" max="1" step="0.05" value="${s.bg}"></label>
        <label>${L("ارتفاع", "Height")}<input type="range" data-k="pos" min="2" max="80" value="${s.pos}"></label></div>
        <div class="row"><button class="act" data-d="-0.5">${L("زیرنویس زودتر", "Earlier")}</button><button class="act" data-d="0.5">${L("زیرنویس دیرتر", "Later")}</button>
          <label class="act">${L("باز کردن SRT", "Open SRT")}<input type="file" class="cine-srt" accept=".srt,.vtt" hidden></label>
          <label class="act">${L("فیلم دیگر", "Another film")}<input type="file" class="cine-other" accept="${Media.ACCEPT}" hidden></label>
          <button class="act cine-dl">${L("دانلود SRT", "Download SRT")}</button><button class="act cine-keep">${L("ذخیره و ویرایش", "Save and edit")}</button></div></details>`;
    document.body.append(box); document.body.classList.add("noscroll");
    v = q("video"); look();
    q(".cine-x").onclick = close;
    for (const i of box.querySelectorAll('input[type="file"]')) i.onchange = () => { const f = i.files[0]; i.value = ""; if (f) load(f); };
    q(".cine-play").onclick = toggle;
    box.querySelectorAll("[data-s]").forEach(b => b.onclick = () => skip(+b.dataset.s));
    q(".cine-seek").oninput = () => { if (v.src) v.currentTime = +q(".cine-seek").value; };
    q(".cine-seek").onchange = () => q(".cine-seek").blur();
    q(".cine-rate").onchange = () => v.playbackRate = +q(".cine-rate").value;
    q(".cine-cc").onclick = () => { on = !on; q(".cine-cc").classList.toggle("on", on); show(); };
    q(".cine-full").onclick = fullscreen;
    box.querySelectorAll("[data-k]").forEach(i => i.oninput = () => { const x = look(); x[i.dataset.k] = i.type === "color" ? i.value : +i.value; store.put("cine", x); look(); });
    box.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { shift += +b.dataset.d; toast((shift > 0 ? "+" : "") + shift.toFixed(1) + " s"); show(); });
    q(".cine-export").onclick = exportFilm; q(".cine-dl").onclick = subtitleFile; q(".cine-keep").onclick = keep;
    box.addEventListener("dragover", e => e.preventDefault());
    box.addEventListener("drop", async e => {
      e.preventDefault(); e.stopPropagation();
      // a film and its .srt can be dropped together
      const files = [...e.dataTransfer.files], subs = files.find(f => /\.(srt|vtt)$/i.test(f.name)), film = files.find(f => f !== subs);
      if (film) await load(film, subs); else if (subs) await load(subs);
    });
  }
  addEventListener("keydown", e => {
    if (!box || document.querySelector(".sheet,.lock") || /INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) return;
    if (e.code === "Space") toggle(); else if (e.key === "ArrowLeft") skip(-5); else if (e.key === "ArrowRight") skip(5);
    else if (e.code === "KeyC") q(".cine-cc").click(); else if (e.code === "KeyF") fullscreen(); else if (e.key === "Escape" && !document.fullscreenElement) close(); else return;
    e.preventDefault();
  });
  return { open, load, close, parse, readSubs, get cues() { return cues; }, get mode() { return mode; }, get running() { return running; } };
})();
