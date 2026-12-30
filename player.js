/* The player: waveform seek bar, skip, speed, boost, noise filter, A-B and sentence repeat, silence skipping,
   resume, lock-screen controls, clip export. GPL-3.0-or-later. */
"use strict";
const Player = (() => {
  let el, url = null, peaks = [], A = null, B = null, loopSent = false, loopSeg = null, once = null, skipSil = false, graph = null, dragging = false;
  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];
  const opt = { boost: +store.get("boost", "1"), clean: store.get("clean") === "1", rate: +store.get("rate", "1") };
  const dur = () => isFinite(el.duration) && el.duration ? el.duration : Doc.project?.dur || 0;

  function peaksOf(pcm, n = 600) {
    const out = [], step = Math.max(1, Math.floor(pcm.length / n));
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < Math.min(pcm.length, (i + 1) * step); j += 4) m = Math.max(m, Math.abs(pcm[j])); out.push(m); }
    const top = Math.max(0.01, ...out);
    return out.map(v => Math.round(v / top * 100) / 100);
  }
  // Web Audio is only put in the path when boost, the filter or a video export need it
  function audioGraph() {
    if (graph) { graph.ctx.resume(); return graph; }
    const ctx = new AudioContext(), src = ctx.createMediaElementSource(el);
    const hi = ctx.createBiquadFilter(), lo = ctx.createBiquadFilter(), gain = ctx.createGain(), comp = ctx.createDynamicsCompressor(), tap = ctx.createMediaStreamDestination();
    hi.type = "highpass"; lo.type = "lowpass";
    src.connect(hi); hi.connect(lo); lo.connect(gain); gain.connect(comp); comp.connect(ctx.destination); comp.connect(tap);
    graph = { ctx, hi, lo, gain, comp, tap };
    apply(); ctx.resume();
    return graph;
  }
  function apply() {
    if (!graph) return;
    graph.hi.frequency.value = opt.clean ? 110 : 10; graph.lo.frequency.value = opt.clean ? 6800 : 22000;
    graph.gain.gain.value = opt.boost;
    graph.comp.threshold.value = opt.boost > 1 ? -12 : 0; graph.comp.ratio.value = opt.boost > 1 ? 8 : 1;
  }
  function load(p) {
    stop();
    if (url) URL.revokeObjectURL(url);
    url = null; stopLoop();
    const box = $("player");
    if (!p?.media) { box.hidden = true; el.removeAttribute("src"); return; }
    box.hidden = false; peaks = p.peaks || [];
    url = URL.createObjectURL(p.media); el.src = url; el.playbackRate = opt.rate;
    el.classList.toggle("video", p.type === "video");
    el.addEventListener("loadedmetadata", () => { if (p.pos > 2 && p.pos < dur() - 3) el.currentTime = p.pos; draw(); }, { once: true });
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: p.meta?.title || p.title, artist: p.meta?.artist || "آوانویس", album: p.meta?.album || "",
        artwork: [{ src: "icon-512.png", sizes: "512x512", type: "image/png" }] });
    }
    marks(); draw();
  }
  const play = () => { if (graph) graph.ctx.resume(); return el.play().catch(() => {}); };
  const stop = () => el?.pause();
  const toggle = () => el.paused ? play() : el.pause();
  const seek = t => { if (!url) return; loopSeg = null; once = null; if (A !== null && B !== null && (t < A - 1 || t > B + 1)) { A = B = null; banner(); } el.currentTime = clamp(t, 0, dur()); draw(); };
  const playFrom = t => { seek(t); play(); };
  const skip = d => seek(el.currentTime + d);
  function sentence(dir) {
    const s = Doc.segments;
    if (!s.length) return skip(dir * 5);
    const t = el.currentTime;
    const next = dir > 0 ? s.find(x => x.start > t + 0.1) : [...s].reverse().find(x => x.start < t - 1.2) || s[0];
    if (next) { playFrom(next.start); if (loopSent) loopSeg = next; }
  }
  // a visible bar says what is repeating, with a button that stops it
  function banner() {
    let el_ = $("loopbar");
    const on = loopSent || A !== null && B !== null;
    $("loopS")?.classList.toggle("on", loopSent);
    if (!on) return el_?.remove();
    if (!el_) { el_ = document.createElement("div"); el_.id = "loopbar"; el_.className = "loopbar"; document.body.append(el_); }
    const what = loopSent ? (loopSeg ? mmss(loopSeg.start) + " – " + mmss(loopSeg.end) : L("جمله‌به‌جمله", "each sentence")) : mmss(A) + " – " + mmss(B);
    el_.innerHTML = `${ic("repeat")}<span>${L("در حال تکرار", "Repeating")} <b dir="ltr">${what}</b></span><button class="act">${ic("x")}${L("لغو تکرار", "Stop")}</button>`;
    el_.querySelector("button").onclick = () => { stopLoop(); stop(); draw(); };
  }
  function stopLoop() { A = B = loopSeg = once = null; loopSent = false; banner(); }
  function repeatSegment(seg) {
    if (loopSent && loopSeg && loopSeg.id === seg.id) { stopLoop(); return stop(); }
    A = B = null; loopSent = true; playFrom(seg.start); loopSeg = seg; banner();
  }
  function playRange(a, b, loop) {
    stopLoop(); playFrom(a);
    if (loop) { A = a; B = b; banner(); } else once = b;
    draw();
  }
  function draw() {
    const c = $("wave"); if (!c || !el) return;
    const w = c.width = Math.max(100, c.clientWidth * devicePixelRatio), h = c.height = c.clientHeight * devicePixelRatio, g = c.getContext("2d");
    const d = dur(), at = d ? el.currentTime / d : 0, n = Math.max(20, Math.floor(w / (4 * devicePixelRatio))), st = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, w, h);
    if (A !== null && d) { g.fillStyle = "rgba(34,211,238,.22)"; g.fillRect(A / d * w, 0, ((B ?? A + d / 200) - A) / d * w, h); }
    const grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, st.getPropertyValue("--c")); grad.addColorStop(0.5, st.getPropertyValue("--a")); grad.addColorStop(1, st.getPropertyValue("--b"));
    for (let i = 0; i < n; i++) {
      const v = peaks.length ? peaks[Math.floor(i / n * peaks.length)] : 0.25, bh = Math.max(2 * devicePixelRatio, v * h * 0.85);
      g.fillStyle = i / n <= at ? grad : "rgba(140,135,175,.35)";
      g.fillRect(i * w / n, (h - bh) / 2, w / n * 0.6, bh);
    }
    for (const m of Doc.project?.marks || []) if (d) { g.fillStyle = "#facc15"; g.fillRect(m.t / d * w - 1, 0, 3, h); }
    g.fillStyle = "#fff"; g.fillRect(at * w - 1.5, 0, 3, h);
    $("tNow").textContent = mmss(el.currentTime); $("tAll").textContent = mmss(d);
  }
  function marks() {
    const box = $("marks"); if (!box) return;
    box.innerHTML = (Doc.project?.marks || []).map((m, i) => `<span class="mark"><button data-t="${m.t}">${ic("bookmark")} ${mmss(m.t)} ${esc(m.note)}</button><button data-del="${i}" aria-label="delete">×</button></span>`).join("");
  }
  function addMark() {
    if (!Doc.project || !url) return toast(L("اول فایلی باز کن", "Open a file first"));
    const note = prompt(L("یادداشت نشانک (اختیاری)", "Bookmark note (optional)"), "");
    if (note === null) return;
    Doc.project.marks.push({ t: el.currentTime, note }); Doc.project.marks.sort((a, b) => a.t - b.t); Doc.save(); marks(); draw();
  }
  function cut() {
    if (A === null || B === null) return toast(L("اول ابتدا (A) و انتها (B) را مشخص کن", "Set A and B first"));
    Exporter.dialog({ file: Doc.project.media, start: A, end: B, kind: "audio" });
  }
  function tick() {
    const t = el.currentTime;
    if (once !== null && t >= once) { once = null; el.pause(); }
    else if (A !== null && B !== null && t >= B) el.currentTime = A;
    else if (loopSent) {
      loopSeg ||= Doc.segments.find(s => t >= s.start && t < s.end + 0.2) || null;
      if (loopSeg && (t >= loopSeg.end + 0.15 || el.ended)) { el.currentTime = loopSeg.start; play(); }
    } else if (skipSil && !el.paused) {
      const ws = Doc.words();
      const nx = ws.find(w => w.e > t);
      if (nx && nx.s - t > 0.9) el.currentTime = nx.s - 0.15;
    }
    draw(); Doc.follow(t);
    if (Doc.project && !el.paused && Math.abs((Doc.project.pos || 0) - t) > 4) { Doc.project.pos = t; Doc.save(); }
  }
  function init() {
    el = $("media");
    const c = $("wave");
    const at = e => { const r = c.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * dur(); };
    c.addEventListener("pointerdown", e => { dragging = true; c.setPointerCapture(e.pointerId); loopSeg = null; seek(at(e)); });
    c.addEventListener("pointermove", e => { if (dragging) seek(at(e)); });
    c.addEventListener("pointerup", () => dragging = false); c.addEventListener("pointercancel", () => dragging = false);
    c.addEventListener("keydown", e => { if (e.key === "ArrowRight") skip(5); else if (e.key === "ArrowLeft") skip(-5); else return; e.preventDefault(); });
    el.addEventListener("timeupdate", tick);
    for (const ev of ["play", "pause", "ended"]) el.addEventListener(ev, () => { $("play").innerHTML = ic(el.paused ? "play" : "pause"); if (ev === "pause" && Doc.project) { Doc.project.pos = el.currentTime; Doc.save(); } });
    el.addEventListener("seeked", draw);
    addEventListener("resize", draw);
    $("play").onclick = toggle;
    $$("[data-skip]").forEach(b => b.onclick = () => { loopSeg = null; skip(+b.dataset.skip); });
    $("prevS").onclick = () => sentence(-1); $("nextS").onclick = () => sentence(1);
    $("rate").innerHTML = speeds.map(s => `<option value="${s}">${s}×</option>`).join(""); $("rate").value = opt.rate;
    $("rate").onchange = () => { opt.rate = +$("rate").value; el.playbackRate = opt.rate; store.set("rate", opt.rate); };
    $("vol").oninput = () => el.volume = +$("vol").value;
    $("boost").value = opt.boost;
    $("boost").onchange = () => { opt.boost = +$("boost").value; store.set("boost", opt.boost); audioGraph(); apply(); };
    $("clean").classList.toggle("on", opt.clean);
    $("clean").onclick = () => { opt.clean = !opt.clean; store.set("clean", opt.clean ? "1" : "0"); $("clean").classList.toggle("on", opt.clean); audioGraph(); apply(); };
    el.addEventListener("play", () => { if (opt.boost > 1 || opt.clean) audioGraph(); });
    $("setA").onclick = () => { stopLoop(); A = el.currentTime; draw(); toast("A = " + mmss(A)); };
    $("setB").onclick = () => { if (A === null || el.currentTime <= A + 0.2) return toast(L("اول A را جلوتر از B بگذار", "Set A before B")); B = el.currentTime; el.currentTime = A; banner(); play(); };
    $("noAB").onclick = () => { stopLoop(); draw(); };
    $("loopS").onclick = () => { const on = !loopSent; stopLoop(); loopSent = on; banner(); };
    $("skipSil").onclick = () => { skipSil = !skipSil; $("skipSil").classList.toggle("on", skipSil); };
    $("mark").onclick = addMark;
    $("cut").onclick = cut;
    $("marks").onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.del) { Doc.project.marks.splice(+b.dataset.del, 1); Doc.save(); marks(); draw(); } else playFrom(+b.dataset.t);
    };
    if ("mediaSession" in navigator) {
      const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
      set("play", play); set("pause", stop); set("seekbackward", () => skip(-10)); set("seekforward", () => skip(10));
      set("previoustrack", () => sentence(-1)); set("nexttrack", () => sentence(1)); set("seekto", d => seek(d.seekTime));
    }
  }
  return { init, load, play, stop, toggle, seek, playFrom, skip, sentence, repeatSegment, playRange, stopLoop, draw, marks, peaksOf, audioGraph, get el() { return el; }, get duration() { return dur(); } };
})();
