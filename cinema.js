/* Built-in film player with soft subtitles (drawn over the video, never burned in).
   Two ways to get them: "ahead" decodes the whole sound track and transcribes it faster than playback;
   "live" (very large files, or sound the browser cannot decode at once) listens to the film while it plays.
   An .srt / .vtt file can be loaded instead. GPL-3.0-or-later. */
"use strict";
const Cinema = (() => {
  let box = null, v, url, file, cues = [], mode = "", token = 0, pcm = null, words = [], graph = null, shift = 0, on = true;
  const q = s => box.querySelector(s);
  const small = () => /Android|iPhone|iPad/i.test(navigator.userAgent);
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
    if (on) {
      if (mode === "live") text = liveText();
      else text = cues.find(c => t >= c.start && t < c.end + 0.2)?.text || "";
    }
    if (el.textContent !== text) el.textContent = text;
    el.hidden = !text;
    q(".cine-seek").max = v.duration || 0;
    if (document.activeElement !== q(".cine-seek")) q(".cine-seek").value = v.currentTime;
    q(".cine-time").textContent = mmss(v.currentTime) + " / " + mmss(v.duration);
  }

  /* ---------- "ahead" ---------- */
  async function ahead(my) {
    mode = "ahead"; info(L("خواندن صدای فیلم…", "Reading the sound track…"));
    pcm = await decodePcm(file);
    if (my !== token) return;
    const lang = chosen === "auto" ? await detectLang(pcm) : chosen;
    if (my !== token) return;
    info(L("آماده‌سازی زیرنویس…", "Preparing subtitles…"));
    let t0 = 0;
    const r = await transcribePcm(pcm, lang, file.name, {
      words: w => { if (my === token) { words = w; cues = toCues(w); show(); } },
      pct: p => {
        if (my !== token) return;
        t0 ||= performance.now();
        const passed = (performance.now() - t0) / 1000;
        info(L("ساخت زیرنویس ", "Making subtitles ") + num(Math.round(100 * p)) + L("٪", "%") + " · " + L("گذشته ", "elapsed ") + mmss(passed) + (p > .03 && passed > .8 ? " · " + L("مانده ", "left ") + mmss(Math.ceil(passed * (1 - p) / p)) : ""));
      },
    });
    if (my !== token) return;
    words = r.words; cues = toCues(words); show(); setBusy(false); $("dl").hidden = true;
    info(cues.length ? L("زیرنویس کامل شد", "Subtitles complete") : L("گفتاری پیدا نشد", "No speech found"));
  }

  /* ---------- "live" ---------- */
  const liveText = () => {
    if (!live?.cinema) return "";
    const all = live.words.concat(live.open, live.tail).filter(w => !/^\n+$/.test(w.text));
    const last = all.at(-1);
    if (!last || v.currentTime - (live.offset + (+last.end || 0)) > 4) return "";
    // the words of the sentence being said, at most two short lines
    let from = all.length - 1;
    while (from > 0 && all.length - from < 12 && !/[.!?؟۔]$/.test(all[from - 1].text)) from--;
    return Doc.textOf(all.slice(from).map(w => ({ t: w.text, j: w.join })));
  };
  const absolute = l => l.words.map(w => /^\n+$/.test(w.text) ? w : { ...w, start: +w.start + l.offset, end: +w.end + l.offset });
  async function listen(my) {
    mode = "live"; cues = []; info(L("زیرنویس زنده: آماده‌سازی…", "Live subtitles: preparing…"));
    const lang = chosen === "auto" ? lastLang() : chosen;
    const mi = MODEL_OF[lang] ?? modelIndexOf(lang), model = MODELS[mi].file;
    await getModel(mi);
    if (my !== token) return;
    const ctx = new AudioContext();
    await ctx.audioWorklet.addModule("mic-worklet.js");
    const src = ctx.createMediaElementSource(v), node = new AudioWorkletNode(ctx, "p");
    src.connect(ctx.destination); src.connect(node);
    graph = ctx;
    const l = { cinema: true, words: [], open: [], tail: [], offset: v.currentTime, done: [], skip: 0, stopped: false, mic: { close() {} } };
    l.restart = () => {
      l.done.push(...absolute({ ...l, words: l.words.concat(l.open, l.tail) })); l.words = []; l.open = []; l.tail = []; l.offset = v.currentTime;
      l.skip++; worker.postMessage({ type: "stop" }); worker.postMessage({ type: "start", file: model, lang: code(model, lang) });
    };
    node.port.onmessage = e => { if (!v.paused && !v.seeking && live === l) worker.postMessage({ type: "audio", x: e.data }, [e.data.buffer]); };
    live = l;
    // a second of silence at the end lets the last sentence be finalised
    v.addEventListener("ended", () => { if (live === l) worker.postMessage({ type: "audio", x: new Float32Array(24000) }); });
    worker.postMessage({ type: "start", file: model, lang: code(model, lang) });
    v.playbackRate = 1; q(".cine-rate").value = "1"; q(".cine-rate").disabled = true;
    ctx.resume(); $("dl").hidden = true;
    info(L("زیرنویس زنده روشن است", "Live subtitles are on"));
  }
  const liveWords = () => live?.cinema ? [...live.done, ...absolute({ ...live, words: live.words.concat(live.open, live.tail) })].sort((a, b) => (+a.start || 0) - (+b.start || 0)) : words;

  /* ---------- open / close ---------- */
  function stopEngine() {
    token++;
    if (live?.cinema) { words = liveWords(); live = null; worker.postMessage({ type: "stop" }); }
    graph?.close(); graph = null;
    if (job) cancelWork(); else if (ready) setBusy(false);
  }
  async function load(f) {
    if (!box) open();
    if (/\.(srt|vtt)$/i.test(f.name)) {
      const list = await readSubs(f);
      if (!list.length) return toast(L("زیرنویسی در این فایل پیدا نشد", "No subtitles found in this file"));
      if (mode) stopEngine();
      mode = "file"; cues = list; shift = 0; info(L("زیرنویس از فایل: ", "Subtitles from: ") + f.name); return show();
    }
    if (!/^(video|audio)\//.test(f.type) && !/\.(mp4|mkv|webm|mov|m4v|mp3|m4a)$/i.test(f.name)) return toast(L("فیلم یا فایل زیرنویس رها کن", "Drop a video or a subtitle file"));
    if (!ready || working || live) return toast(L("اول کار فعلی را تمام کن", "Finish the current task first"));
    token++; const my = token;
    graph?.close(); graph = null;
    file = f; cues = []; words = []; pcm = null; mode = ""; shift = 0;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    const old = q("video"); v = document.createElement("video"); v.playsInline = true; old.replaceWith(v);
    for (const e of ["timeupdate", "seeked", "loadedmetadata"]) v.addEventListener(e, show);
    v.addEventListener("seeked", () => { if (live?.cinema) live.restart(); });
    for (const e of ["play", "pause"]) v.addEventListener(e, () => { if (!box) return; q(".cine-play").innerHTML = ic(v.paused ? "play" : "pause"); if (!v.paused) graph?.resume(); });
    v.addEventListener("click", toggle);
    v.addEventListener("error", () => info(L("مرورگر این قالب فیلم را پخش نمی‌کند (MP4 را امتحان کن)", "This browser cannot play this format (try MP4)")));
    v.src = url; v.playbackRate = +q(".cine-rate").value; q(".cine-rate").disabled = false;
    q(".cine-drop").hidden = true; q(".cine-name").textContent = f.name;
    setBusy(true); Player.stop(); v.play().catch(() => {});
    try {
      if (f.size > (small() ? 200e6 : 500e6)) await listen(my);
      else {
        try { await ahead(my); }
        catch (e) { if (my !== token) return; console.warn(e); $("dl").hidden = true; await listen(my); }
      }
    } catch (e) { if (my === token) { info(e.message); setBusy(false); $("dl").hidden = true; } }
  }
  const toggle = () => v.src && (v.paused ? v.play() : v.pause());
  const skip = d => v.src && (v.currentTime = clamp(v.currentTime + d, 0, v.duration || 0));
  function look() {
    const s = store.json("cine", { size: 5, color: "#ffffff", bg: 0.45, pos: 8 });
    const el = q(".cine-sub"); el.style.setProperty("--size", s.size); el.style.color = s.color; el.style.setProperty("--bg", s.bg); el.style.bottom = s.pos + "%";
    return s;
  }
  function subtitleFile() {
    const list = mode === "live" ? toCues(liveWords()) : cues;
    if (!list.length) return toast(L("هنوز زیرنویسی نیست", "No subtitles yet"));
    // same name as the film, so desktop and TV players pick it up as a soft subtitle
    const srt = Export.srt(list.map(c => ({ ...c, start: c.start + shift, end: c.end + shift })));
    download(new Blob(["\ufeff" + srt], { type: "application/x-subrip" }), (file?.name || "subtitle").replace(/\.[^.]+$/, "") + ".srt");
  }
  async function keep() {
    if (mode !== "ahead" || working || !pcm) return toast(L("بعد از کامل شدن زیرنویس می‌شود", "Available once the subtitles are complete"));
    await Doc.create({ words, lang: chosen === "auto" ? lastLang() : chosen, media: file, pcm, title: file.name });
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
    stopEngine(); v?.pause(); if (url) URL.revokeObjectURL(url);
    if (document.fullscreenElement) document.exitFullscreen();
    box.remove(); box = null; url = null; mode = ""; cues = []; words = []; pcm = null;
    document.body.classList.remove("noscroll");
  }
  function open() {
    if (box) return;
    box = document.createElement("div"); box.className = "cinema";
    const s = store.json("cine", { size: 5, color: "#ffffff", bg: 0.45, pos: 8 });
    box.innerHTML = `<div class="cine-top"><button class="pb cine-x" aria-label="close">${ic("x")}</button><span class="cine-name" dir="auto"></span><span class="cine-info"></span></div>
      <div class="cine-stage"><video playsinline></video><div class="cine-sub"><span dir="auto" hidden></span></div>
        <label class="cine-drop"><b>${ic("film")} ${L("فیلم را اینجا رها کن", "Drop a film here")}</b><small>${L("یا بزن و انتخاب کن · فایل SRT / VTT هم قبول است", "or tap to choose · SRT / VTT files work too")}</small><input type="file" accept="video/*,audio/*,.mkv,.srt,.vtt" hidden></label></div>
      <div class="cine-bar" dir="ltr"><input type="range" class="cine-seek" min="0" step="0.1" value="0">
        <div class="row"><button class="pb" data-s="-10">−10</button><button class="pb play cine-play">${ic("play")}</button><button class="pb" data-s="10">+10</button><span class="cine-time"></span>
          <select class="cine-rate">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(r => `<option value="${r}"${r === 1 ? " selected" : ""}>${r}×</option>`).join("")}</select>
          <button class="pb on cine-cc">CC</button><button class="pb cine-full">${ic("expand")}</button></div></div>
      <details class="cine-more"><summary>${L("تنظیم زیرنویس", "Subtitle settings")}</summary><div class="row">
        <label>${L("اندازه", "Size")}<input type="range" data-k="size" min="3" max="11" step="0.5" value="${s.size}"></label>
        <label>${L("رنگ", "Colour")}<input type="color" data-k="color" value="${s.color}"></label>
        <label>${L("کادر", "Box")}<input type="range" data-k="bg" min="0" max="1" step="0.05" value="${s.bg}"></label>
        <label>${L("ارتفاع", "Height")}<input type="range" data-k="pos" min="2" max="80" value="${s.pos}"></label></div>
        <div class="row"><button class="act" data-d="-0.5">${L("زیرنویس زودتر", "Earlier")}</button><button class="act" data-d="0.5">${L("زیرنویس دیرتر", "Later")}</button>
          <label class="act">${L("باز کردن SRT", "Open SRT")}<input type="file" class="cine-srt" accept=".srt,.vtt" hidden></label>
          <label class="act">${L("فیلم دیگر", "Another film")}<input type="file" class="cine-other" accept="video/*,.mkv" hidden></label>
          <button class="act cine-dl">${L("دانلود SRT", "Download SRT")}</button><button class="act primary cine-keep">${L("ذخیره و ویرایش", "Save and edit")}</button></div></details>`;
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
    box.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { if (mode === "live") return toast(L("در حالت زنده جابه‌جایی ندارد", "Not available for live subtitles")); shift += +b.dataset.d; toast((shift > 0 ? "+" : "") + shift.toFixed(1) + " s"); show(); });
    q(".cine-dl").onclick = subtitleFile; q(".cine-keep").onclick = keep;
    box.addEventListener("dragover", e => e.preventDefault());
    box.addEventListener("drop", async e => {
      e.preventDefault(); e.stopPropagation();
      // a film and its .srt can be dropped together
      const files = [...e.dataTransfer.files], subs = files.find(f => /\.(srt|vtt)$/i.test(f.name)), film = files.find(f => f !== subs);
      if (film) { const p = load(film); if (subs) await load(subs); await p; } else if (subs) await load(subs);
    });
  }
  addEventListener("keydown", e => {
    if (!box || document.querySelector(".sheet,.lock") || /INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) return;
    if (e.code === "Space") toggle(); else if (e.key === "ArrowLeft") skip(-5); else if (e.key === "ArrowRight") skip(5);
    else if (e.code === "KeyC") q(".cine-cc").click(); else if (e.code === "KeyF") fullscreen(); else if (e.key === "Escape" && !document.fullscreenElement) close(); else return;
    e.preventDefault();
  });
  return { open, load, close, parse, get cues() { return mode === "live" ? toCues(liveWords()) : cues; }, get mode() { return mode; } };
})();
