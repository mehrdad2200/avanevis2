/* Story studio and video subtitle studio: everything is drawn on a canvas, so the preview is what gets exported.
   GPL-3.0-or-later. */
"use strict";
const Studio = (() => {
  const FONT = "Vazirmatn, sans-serif";
  const rtl = t => /[\u0590-\u08ff]/.test(t);
  function wrap(g, text, max) {
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + " " + w : w;
        if (line && g.measureText(t).width > max) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out.filter(Boolean);
  }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function rand(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

  /* ---------- backgrounds ---------- */
  const lin = (g, W, H, cols, a = 1) => { const gr = g.createLinearGradient(0, 0, W * a, H); cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const glow = (g, x, y, r, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  const dots = (g, W, H, n, r0, r1, color, t, speed = 0, seed = 7) => { const R = rand(seed); for (let i = 0; i < n; i++) { const x = R() * W, y = ((R() * H - t * speed * (0.4 + R())) % H + H) % H; g.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.3 + i)); g.fillStyle = color; g.beginPath(); g.arc(x, y, r0 + R() * (r1 - r0), 0, 7); g.fill(); } g.globalAlpha = 1; };
  const waves = (g, W, H, cols, t) => cols.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, H * (0.68 + i * 0.08) + Math.sin(x / 130 + t * (1 + i * 0.4) + i * 2) * 38); g.lineTo(W, H); g.fill(); });
  const BG = [
    ["کهکشان", "Galaxy", (g, W, H, t) => { lin(g, W, H, ["#0b0524", "#1b0b45", "#07030f"]); glow(g, W * .8, H * .2, W * .8, "#7c3aed88"); glow(g, W * .1, H * .75, W * .9, "#db277766"); dots(g, W, H, 220, 1, 3, "#fff", t); }],
    ["شفق", "Aurora", (g, W, H, t) => { lin(g, W, H, ["#021c1e", "#05102b"]); for (let i = 0; i < 4; i++) glow(g, W * (.2 + i * .22) + Math.sin(t / 2 + i) * 90, H * (.25 + i * .1), W * .65, ["#10b98177", "#22d3ee66", "#8b5cf666", "#34d39955"][i]); dots(g, W, H, 80, 1, 2, "#fff", t); }],
    ["غروب", "Sunset", (g, W, H) => { lin(g, W, H, ["#2b1055", "#d53369", "#f8a35c"], 0); glow(g, W / 2, H * .62, W * .6, "#ffd86f"); g.fillStyle = "#1b0a2e"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .82); for (let x = 0; x <= W; x += W / 6) g.lineTo(x, H * (.74 + ((x / W * 6) % 2) * .09)); g.lineTo(W, H); g.fill(); }],
    ["سینث‌ویو", "Synthwave", (g, W, H, t) => { lin(g, W, H, ["#12002b", "#3a0668", "#12002b"], 0); const y = H * .64; const s = g.createLinearGradient(0, y - W * .35, 0, y); s.addColorStop(0, "#ffe259"); s.addColorStop(1, "#ff2e93"); g.fillStyle = s; g.beginPath(); g.arc(W / 2, y, W * .32, Math.PI, 0); g.fill(); g.fillStyle = "#12002b"; g.fillRect(0, y, W, H - y); g.strokeStyle = "#ff2e93"; g.lineWidth = 3; for (let i = -10; i <= 10; i++) { g.beginPath(); g.moveTo(W / 2 + i * 30, y); g.lineTo(W / 2 + i * 260, H); g.stroke(); } for (let i = 0; i < 9; i++) { const k = ((i + t * .8) % 9) / 9; g.beginPath(); g.moveTo(0, y + k * k * (H - y)); g.lineTo(W, y + k * k * (H - y)); g.stroke(); } }],
    ["اقیانوس", "Ocean", (g, W, H, t) => { lin(g, W, H, ["#0f2b5b", "#0e7490", "#042f3d"]); glow(g, W * .75, H * .15, W * .5, "#bae6fd88"); waves(g, W, H, ["#0ea5e955", "#0284c777", "#03253fcc"], t); }],
    ["جنگل", "Forest", (g, W, H, t) => { lin(g, W, H, ["#052e16", "#14532d", "#021a0c"]); glow(g, W * .5, H * .1, W * .8, "#bef26455"); dots(g, W, H, 90, 2, 5, "#d9f99d", t, 18); }],
    ["طلایی", "Gold", (g, W, H, t) => { lin(g, W, H, ["#0d0a05", "#2a1d07", "#050402"]); glow(g, W / 2, H * .35, W * .8, "#f5b30144"); dots(g, W, H, 150, 1, 5, "#fcd34d", t, 25); g.strokeStyle = "#d4a63a"; g.lineWidth = 4; rr(g, 40, 40, W - 80, H - 80, 36); g.stroke(); g.lineWidth = 1; rr(g, 58, 58, W - 116, H - 116, 26); g.stroke(); }],
    ["بوکه", "Bokeh", (g, W, H, t) => { lin(g, W, H, ["#1f1147", "#3b0a45"]); const R = rand(11); for (let i = 0; i < 34; i++) { const x = R() * W, y = ((R() * H - t * (8 + R() * 22)) % H + H) % H, r = 30 + R() * 120; glow(g, x, y, r, `hsla(${260 + R() * 120},90%,68%,.4)`); } }],
    ["نئون", "Neon", (g, W, H, t) => { g.fillStyle = "#05040d"; g.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { g.strokeStyle = `hsl(${(i * 55 + t * 30) % 360},95%,62%)`; g.shadowColor = g.strokeStyle; g.shadowBlur = 40; g.lineWidth = 5; g.beginPath(); g.arc(W / 2, H * .42, 130 + i * 90 + Math.sin(t * 2 + i) * 12, i + t * .3, i + t * .3 + 4.2); g.stroke(); } g.shadowBlur = 0; }],
    ["ابر صورتی", "Pastel", (g, W, H) => { lin(g, W, H, ["#fbc2eb", "#a6c1ee"]); glow(g, W * .2, H * .2, W * .6, "#ffffffcc"); glow(g, W * .85, H * .7, W * .7, "#fde68aaa"); }],
    ["کاغذ", "Paper", (g, W, H) => { g.fillStyle = "#f3ead7"; g.fillRect(0, 0, W, H); const R = rand(3); g.fillStyle = "#8a6d3b22"; for (let i = 0; i < 5000; i++) g.fillRect(R() * W, R() * H, 2, 2); g.strokeStyle = "#8a6d3b66"; g.lineWidth = 3; g.strokeRect(50, 50, W - 100, H - 100); }],
    ["شب پرستاره", "Night", (g, W, H, t) => { lin(g, W, H, ["#020617", "#0f172a", "#1e3a5f"], 0); dots(g, W, H * .7, 250, 1, 2.6, "#fff", t); g.fillStyle = "#fef9c3"; g.shadowColor = "#fef9c3"; g.shadowBlur = 60; g.beginPath(); g.arc(W * .76, H * .14, 70, 0, 7); g.fill(); g.shadowBlur = 0; waves(g, W, H, ["#0b1220"], t / 6); }],
    ["آتش", "Fire", (g, W, H, t) => { lin(g, W, H, ["#0c0000", "#450a0a", "#b91c1c"], 0); glow(g, W / 2, H, W, "#f97316aa"); dots(g, W, H, 130, 1, 5, "#fdba74", t, 110); }],
    ["موج رنگ", "Liquid", (g, W, H, t) => { lin(g, W, H, ["#4f46e5", "#db2777", "#f59e0b"]); waves(g, W, H, ["#ffffff22", "#7c3aed88", "#1e1b4bcc"], t); }],
    ["مشکی ساده", "Black", (g, W, H) => { lin(g, W, H, ["#18181b", "#000"]); }],
    ["کاور آهنگ", "Cover blur", (g, W, H, t, o) => { if (!o.cover && !o.photo) return BG[0][2](g, W, H, t); image(g, o.photo || o.cover, W, H, 50); g.fillStyle = "#0008"; g.fillRect(0, 0, W, H); }],
    ["عکس خودم", "My photo", (g, W, H, t, o) => { if (!o.photo) return BG[9][2](g, W, H, t); image(g, o.photo, W, H, 0); g.fillStyle = "#0005"; g.fillRect(0, 0, W, H); }],
  ];
  function image(g, img, W, H, blur) {
    const k = Math.max(W / img.width, H / img.height) * (blur ? 1.15 : 1);
    g.filter = blur ? `blur(${blur}px)` : "none";
    g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    g.filter = "none";
  }
  const bitmap = blob => blob ? createImageBitmap(blob).catch(() => null) : null;

  /* ---------- recording a canvas (with the player's sound) into a video ---------- */
  const mime = () => ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(m => window.MediaRecorder?.isTypeSupported(m));
  let recorder = null;
  async function record(canvas, start, end, draw, onDone) {
    const type = mime();
    if (!type || !canvas.captureStream) return toast(L("این مرورگر ساخت ویدیو ندارد؛ کروم را امتحان کن", "This browser cannot make videos; try Chrome"));
    const el = Player.el, graph = Player.audioGraph();
    el.pause(); el.playbackRate = 1;
    if (Math.abs(el.currentTime - start) > 0.05) { el.currentTime = start; await new Promise(r => el.addEventListener("seeked", r, { once: true })); }
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...graph.tap.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 }), parts = [], ext = type.startsWith("video/mp4") ? "mp4" : "webm";
    let raf = 0, stopped = false, bytes = 0;
    const len = end - start, began = performance.now();
    const box = document.createElement("div"); box.className = "result";
    box.innerHTML = `<div class="panel"><canvas class="mini"></canvas><div class="meter"></div><p class="hint">${L("خروجی هم‌زمان با پخش ساخته می‌شود؛ صفحه را باز و روشن نگه دار.", "The video is recorded as it plays; keep this page open.")}</p><button class="act danger">${ic("x")}${L("لغو ساخت", "Cancel")}</button></div>`;
    document.body.append(box);
    const mini = box.querySelector(".mini"), mg = mini.getContext("2d"), m = meter(box.querySelector(".meter"));
    mini.width = 360; mini.height = Math.round(360 * canvas.height / canvas.width);
    let wake = null;
    navigator.wakeLock?.request("screen").then(w => stopped ? w.release() : wake = w).catch(() => {});
    const finish = cancel => {
      if (stopped) return;
      stopped = true; cancelAnimationFrame(raf); el.pause(); recorder = null; m.stop(); box.remove(); wake?.release();
      rec.onstop = () => { if (!cancel) onDone(new Blob(parts, { type: type.split(";")[0] }), ext, { len, width: canvas.width, height: canvas.height, took: (performance.now() - began) / 1000 }); else onDone(null); };
      rec.stop();
    };
    box.querySelector("button").onclick = () => finish(true);
    const loop = () => {
      draw(el.currentTime);
      const done = clamp(el.currentTime - start, 0, len);
      mg.drawImage(canvas, 0, 0, mini.width, mini.height);
      m.set({ phase: "export", title: L("در حال ساخت ویدیو", "Exporting video"), k: done / len, left: len - done,
        rows: [[L("ساخته شده", "Done"), mmss(done) + " / " + mmss(len)],
          ...(bytes ? [[L("حجم فعلی", "Size so far"), size(bytes)], [L("حجم تقریبی نهایی", "Final size (est.)"), done > 2 ? size(bytes / done * len) : "…"]] : []), [L("کیفیت", "Resolution"), canvas.width + "×" + canvas.height],
          [L("قالب", "Format"), ext.toUpperCase()], [L("فریم", "Frame rate"), "30 fps"]] });
      if (el.currentTime >= end || el.ended) finish(false); else raf = requestAnimationFrame(loop);
    };
    rec.ondataavailable = e => { if (e.data.size) { parts.push(e.data); bytes += e.data.size; } };
    recorder = finish;
    draw(start); rec.start(500);
    await el.play().catch(() => finish(true));
    if (!stopped) loop();
  }
  const cancelRecord = () => recorder?.(true);
  document.addEventListener("visibilitychange", () => { if (document.hidden && recorder) { cancelRecord(); toast(L("ساخت ویدیو متوقف شد؛ صفحه باید باز بماند", "Video export stopped: keep this page open")); } });

  /* ---------- story studio ---------- */
  const SIZES = { story: [1080, 1920], square: [1080, 1080], post: [1080, 1350], wide: [1920, 1080] };
  const PRESETS = [
    ["موزیک", "Music", { bg: 15, layout: "music", color: "#ffffff", accent: "#f472b6", size: 58 }],
    ["لیریک نئون", "Neon lyrics", { bg: 8, layout: "lyrics", color: "#ffffff", accent: "#22d3ee", size: 72 }],
    ["نقل‌قول طلایی", "Gold quote", { bg: 6, layout: "quote", color: "#fff7e0", accent: "#fcd34d", size: 64 }],
    ["شاعرانه", "Poetry", { bg: 10, layout: "quote", color: "#3b2a14", accent: "#9a3412", size: 60 }],
    ["غروب", "Sunset", { bg: 2, layout: "music", color: "#ffffff", accent: "#fde047", size: 56 }],
    ["ریترو", "Retro", { bg: 3, layout: "lyrics", color: "#ffffff", accent: "#ffe259", size: 66 }],
  ];
  async function story(initial, startAt = 0, ratio) {
    await document.fonts.load("800 60px Vazirmatn");
    const p = Doc.project;
    const o = { bg: 0, layout: "music", color: "#ffffff", accent: "#f472b6", size: 58, ratio: "story", title: p?.meta?.title || p?.title || L("عنوان", "Title"), artist: p?.meta?.artist || "",
      sign: "@favme", ...store.json("story", {}) };
    if (ratio) { o.ratio = ratio; o.layout = "quote"; }
    o.title = p?.meta?.title || p?.title || ""; o.artist = p?.meta?.artist || "";
    o.text = initial || Doc.segments.find(s => s.hl)?.text || Doc.segments[0]?.text || L("متن دلخواه", "Your text");
    o.cover = await bitmap(p?.cover); o.photo = null;
    const sel = (id, label, opts) => `<label>${label}<select id="${id}">${opts.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></label>`;
    const b = sheet(L("استودیوی استوری", "Story studio"), `<div class="studio"><div class="preview"><canvas id="sc"></canvas></div><div class="controls">
      <h4>${L("قالب آماده", "Presets")}</h4><div class="chips">${PRESETS.map((x, i) => `<button class="chip" data-pre="${i}">${L(x[0], x[1])}</button>`).join("")}</div>
      <h4>${L("پس‌زمینه", "Background")}</h4><div class="thumbs">${BG.map((x, i) => `<button data-bg="${i}" title="${L(x[0], x[1])}"><canvas width="54" height="96"></canvas><small>${L(x[0], x[1])}</small></button>`).join("")}</div>
      <label class="act">${L("انتخاب عکس / کاور", "Choose a photo / cover")}<input type="file" id="sphoto" accept="image/*" hidden></label>
      <div class="grid2">${sel("sratio", L("اندازه", "Size"), [["story", L("استوری ۹:۱۶", "Story 9:16")], ["square", L("مربع", "Square")], ["post", L("پست ۴:۵", "Post 4:5")], ["wide", L("افقی ۱۶:۹", "Wide 16:9")]])}
      ${sel("slayout", L("چیدمان", "Layout"), [["music", L("کارت موزیک", "Music card")], ["quote", L("نقل‌قول", "Quote")], ["lyrics", L("متن همگام با صدا", "Synced lyrics")]])}
      <label>${L("رنگ متن", "Text colour")}<input type="color" id="scolor"></label><label>${L("رنگ تأکید", "Accent")}<input type="color" id="saccent"></label></div>
      <label>${L("اندازه‌ی قلم", "Font size")}<input type="range" id="ssize" min="34" max="110"></label>
      <label>${L("عنوان", "Title")}<input id="stitle" dir="auto"></label><label>${L("خواننده", "Artist")}<input id="sartist" dir="auto"></label>
      <label>${L("متن", "Text")}<textarea id="stext" rows="3" dir="auto"></textarea></label><label>${L("امضا", "Signature")}<input id="ssign" dir="ltr"></label>
      <div class="row"><button class="act primary" id="simg">${L("ذخیره / اشتراک تصویر", "Save / share image")}</button></div>
      <div class="row vid"><label>${L("از ثانیه", "From (s)")}<input type="number" id="sfrom" min="0" step="1"></label><label>${L("مدت", "Length (s)")}<input type="number" id="slen" min="3" max="90" value="15"></label><button class="act primary" id="svid">${L("ساخت ویدیو استوری", "Make story video")}</button></div>
      </div></div>`, { wide: true, onClose: () => { alive = false; cancelRecord(); Player.stop(); } });
    let alive = true, busy = false;
    const c = $("sc");
    const save = () => { const { text, cover, photo, title, artist, ratio: r, ...keep } = o; store.put("story", { ...keep, ratio: r }); };
    function paint(t, time) {
      const [W, H] = SIZES[o.ratio];
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const g = c.getContext("2d"); g.save();
      BG[o.bg][2](g, W, H, t, o);
      const S = Math.min(W, H) / 1080, center = W / 2;
      const text = (str, x, y, size, weight, color) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.direction = rtl(str) ? "rtl" : "ltr"; g.textAlign = "center"; g.fillText(str, x, y, W - 120 * S); };
      const block = (str, y, size, weight, maxLines) => {
        g.font = `${weight} ${size}px ${FONT}`;
        let lines = wrap(g, str, W - 180 * S);
        while (lines.length > maxLines && size > 22) { size -= 3; g.font = `${weight} ${size}px ${FONT}`; lines = wrap(g, str, W - 180 * S); }
        lines.forEach((l, i) => text(l, center, y + (i - (lines.length - 1) / 2) * size * 1.7, size, weight, o.color));
      };
      g.shadowColor = o.color === "#3b2a14" ? "transparent" : "#0009"; g.shadowBlur = 18; g.textBaseline = "middle";
      const tall = H / W > 1.5, size = o.size * S;
      const bars = (y, w, h) => { const n = 48, el = Player.el, at = time === null ? 0 : time / (Player.duration || 1); const peaks = p?.peaks || []; for (let i = 0; i < n; i++) { const v = peaks.length ? peaks[Math.floor((time === null ? i / n : clamp(at + (i - n / 2) / 900, 0, .999)) * peaks.length)] : .4; const bh = 8 + v * h * (el.paused ? 1 : .7 + .3 * Math.sin(t * 9 + i)); g.fillStyle = o.accent; rr(g, center - w / 2 + i * w / n, y - bh / 2, w / n * .55, bh, 6); g.fill(); } };
      if (o.layout === "music") {
        const cs = Math.min(W * (tall ? .66 : .42), H * .36), cy = H * (tall ? .14 : .07);
        g.save(); g.shadowColor = o.accent; g.shadowBlur = 80; g.fillStyle = "#1b1830"; rr(g, center - cs / 2, cy, cs, cs, 48 * S); g.fill(); g.restore();
        g.save(); rr(g, center - cs / 2, cy, cs, cs, 48 * S); g.clip();
        const art = o.photo || o.cover;
        if (art) { const k = Math.max(cs / art.width, cs / art.height); g.drawImage(art, center - art.width * k / 2, cy + cs / 2 - art.height * k / 2, art.width * k, art.height * k); }
        else { lin(g, W, H, [o.accent, "#312e81"]); text("♫", center, cy + cs / 2, cs * .45, 700, "#fff"); }
        g.restore();
        let y = cy + cs + 80 * S;
        text(o.title, center, y, 56 * S, 800, o.color); if (o.artist) text(o.artist, center, y += 74 * S, 38 * S, 400, o.accent);
        bars(y + 100 * S, W * .72, 100 * S);
        block(current(time), (y + 190 * S + H - 110 * S) / 2, size * .85, 600, tall ? 5 : 2);
      } else if (o.layout === "quote") {
        text("❝", center, H * .2, 240 * S, 900, o.accent);
        block(current(time), H * .48, size, 700, tall ? 11 : 7);
        g.fillStyle = o.accent; rr(g, center - 70 * S, H * .76, 140 * S, 8 * S, 4); g.fill();
        text([o.title, o.artist].filter(Boolean).join(" — "), center, H * .81, 34 * S, 500, o.color);
      } else {
        text(o.title, center, H * .09, 46 * S, 800, o.accent);
        const segs = Doc.segments, at = time ?? (+$("sfrom").value || 0);
        let i = segs.findIndex(s => at < s.end); if (i < 0) i = segs.length - 1;
        if (!segs.length) block(o.text, H / 2, size, 800, 9);
        else {
          g.globalAlpha = .35; if (segs[i - 1]) block(segs[i - 1].text, H * .27, size * .6, 500, 3); if (segs[i + 1]) block(segs[i + 1].text, H * .73, size * .6, 500, 3); g.globalAlpha = 1;
          g.shadowColor = o.accent; g.shadowBlur = 30; block(segs[i].text, H * .5, size, 800, 5);
        }
        bars(H * .85, W * .7, 90 * S);
      }
      g.shadowBlur = 10; text(o.sign, center, H - 66 * S, 32 * S, 600, o.color);
      g.restore();
    }
    // while a video plays, the card shows the sentence being said
    const current = time => time === null ? o.text : Doc.segments.find(s => time >= s.start - .1 && time < s.end + .4)?.text || "";
    const frame = ms => { if (!alive) return; if (!busy) paint(ms / 1000, null); requestAnimationFrame(frame); };
    const sync = () => { $("sratio").value = o.ratio; $("slayout").value = o.layout; $("scolor").value = o.color; $("saccent").value = o.accent; $("ssize").value = o.size; $("stitle").value = o.title; $("sartist").value = o.artist; $("stext").value = o.text; $("ssign").value = o.sign; $$("[data-bg]", b).forEach(x => x.classList.toggle("on", +x.dataset.bg === o.bg)); };
    $$("[data-bg] canvas", b).forEach((cv, i) => { const g = cv.getContext("2d"); g.scale(.05, .05); BG[i][2](g, 1080, 1920, 1, o); });
    $("sfrom").value = Math.floor(startAt);
    sync();
    for (const [id, key] of [["sratio", "ratio"], ["slayout", "layout"], ["scolor", "color"], ["saccent", "accent"], ["ssize", "size"], ["stitle", "title"], ["sartist", "artist"], ["stext", "text"], ["ssign", "sign"]])
      $(id).oninput = () => { o[key] = key === "size" ? +$(id).value : $(id).value; save(); };
    b.addEventListener("click", e => {
      const bg = e.target.closest("[data-bg]"), pre = e.target.closest("[data-pre]");
      if (bg) { o.bg = +bg.dataset.bg; if (o.bg === 16 && !o.photo) $("sphoto").click(); save(); sync(); }
      if (pre) { Object.assign(o, PRESETS[+pre.dataset.pre][2]); save(); sync(); }
    });
    $("sphoto").onchange = async () => { o.photo = await bitmap($("sphoto").files[0]); if (o.bg !== 15) o.bg = 16; sync(); };
    $("simg").onclick = () => { paint(performance.now() / 1000, null); c.toBlob(x => shareFile(x, `avanevis-story-${stamp()}.png`), "image/png"); };
    $("svid").onclick = async () => {
      if (!p?.media) return toast(L("برای ویدیو اول یک فایل صدا باز کن", "Open an audio file first"));
      const start = clamp(+$("sfrom").value || 0, 0, Math.max(0, p.dur - 1)), end = Math.min(p.dur, start + clamp(+$("slen").value || 15, 3, 90));
      busy = true; $("svid").disabled = true;
      const done = () => { busy = false; if (alive) $("svid").disabled = false; };
      await record(c, start, end, time => paint(performance.now() / 1000, time), (blob, ext, meta) => { done(); if (blob) result(blob, `avanevis-story-${stamp()}.${ext}`, meta); });
    };
    requestAnimationFrame(frame);
  }
  // a finished video: saved or shared by a fresh tap (browsers only allow sharing from one)
  function result(blob, name, meta) {
    const u = URL.createObjectURL(blob);
    const box = document.createElement("div"); box.className = "result";
    box.innerHTML = `<div class="panel"><h3>${ic("check")}${L("ویدیو آماده شد", "Your video is ready")}</h3><video src="${u}" controls playsinline></video><div class="mt-grid">${[[L("مدت", "Length"), mmss(meta.len)], [L("حجم", "Size"), size(blob.size)], [L("کیفیت", "Resolution"), meta.width + "×" + meta.height], [L("قالب", "Format"), name.split(".").pop().toUpperCase()], [L("زمان ساخت", "Export time"), mmss(meta.took)]].map(([a, v]) => `<div><small>${a}</small><span dir="ltr">${v}</span></div>`).join("")}</div><div class="row"><button class="act primary" data-a="save">${L("ذخیره", "Save")}</button><button class="act" data-a="share">${L("اشتراک‌گذاری", "Share")}</button><button class="act" data-a="x">${L("بستن", "Close")}</button></div></div>`;
    document.body.append(box); celebrate();
    box.onclick = e => { const a = e.target.closest("[data-a]")?.dataset.a; if (a === "save") download(blob, name); else if (a === "share") shareFile(blob, name); else if (a === "x") { box.remove(); URL.revokeObjectURL(u); } };
  }

  /* ---------- video subtitle studio ---------- */
  const SUB = { color: "#ffffff", hi: "#facc15", outline: "#000000", ow: 6, box: "#000000", boxA: 0, size: 5.5, weight: 800, pos: 86, anim: "fade", karaoke: false, words: 8, shadow: true };
  const SUBPRE = [
    ["کلاسیک", "Classic", {}], ["یوتیوب", "YouTube", { ow: 0, boxA: .7, weight: 500, shadow: false, size: 4.8 }], ["سینمایی", "Cinema", { color: "#f8f5e6", ow: 2, weight: 500, pos: 92, size: 4.5 }],
    ["زرد فیلم", "Film yellow", { color: "#ffe100", ow: 5 }], ["تیک‌تاک", "TikTok", { size: 8, weight: 900, words: 3, karaoke: true, anim: "pop", pos: 68, ow: 10 }],
    ["کارائوکه", "Karaoke", { karaoke: true, hi: "#22d3ee", ow: 7, anim: "none" }], ["نئون", "Neon", { color: "#ffffff", outline: "#d946ef", ow: 7, hi: "#22d3ee", anim: "pop" }],
    ["باکس رنگی", "Colour box", { box: "#7c3aed", boxA: .92, ow: 0, shadow: false, anim: "slide" }], ["مینیمال", "Minimal", { ow: 0, weight: 400, size: 4.2, shadow: true, pos: 90 }],
    ["طلایی", "Gold", { color: "#fde68a", hi: "#ffffff", outline: "#713f12", ow: 7, karaoke: true }], ["سفید برعکس", "Inverted", { color: "#111111", box: "#ffffff", boxA: .95, ow: 0, shadow: false }],
  ];
  function chunks(n) {
    const out = [];
    for (const s of Doc.segments) for (let i = 0; i < s.words.length; i += n) { const w = s.words.slice(i, i + n); out.push({ start: i ? w[0].s : s.start, end: i + n >= s.words.length ? s.end : s.words[i + n].s, words: w }); }
    return out;
  }
  function drawSub(g, W, H, t, o, list) {
    const c = list.find(x => t >= x.start && t < x.end + .15);
    if (!c) return;
    const size = Math.min(W, H) * o.size / 100, lh = size * 1.6, age = clamp((t - c.start) / .22, 0, 1);
    g.save();
    g.font = `${o.weight} ${size}px ${FONT}`; g.textBaseline = "middle"; g.lineJoin = "round";
    const dir = c.words.some(w => rtl(w.t)), space = g.measureText(" ").width, lines = [[]];
    let width = 0;
    for (const w of c.words) {
      const ww = g.measureText(w.t).width;
      if (width + ww > W * .9 && lines.at(-1).length) { lines.push([]); width = 0; }
      lines.at(-1).push({ ...w, width: ww }); width += ww + space;
    }
    const total = lines.length * lh, y0 = clamp(H * o.pos / 100 - total / 2, size * .2, H - total - size * .2);
    if (o.anim !== "none") g.globalAlpha = age;
    if (o.anim === "slide") g.translate(0, (1 - age) * size);
    if (o.anim === "pop") { const k = .8 + .2 * age; g.translate(W / 2, y0 + total / 2); g.scale(k, k); g.translate(-W / 2, -y0 - total / 2); }
    lines.forEach((line, i) => {
      const lw = line.reduce((a, w) => a + w.width, 0) + space * (line.length - 1), y = y0 + i * lh + lh / 2;
      if (o.boxA > 0) { g.save(); g.globalAlpha *= o.boxA; g.fillStyle = o.box; rr(g, (W - lw) / 2 - size * .35, y - lh * .48, lw + size * .7, lh * .96, size * .25); g.fill(); g.restore(); }
      let x = dir ? (W + lw) / 2 : (W - lw) / 2;
      for (const w of line) {
        const said = o.karaoke && t >= w.s && t < w.e + .08;
        g.direction = rtl(w.t) ? "rtl" : "ltr"; g.textAlign = "center";
        const cx = dir ? x - w.width / 2 : x + w.width / 2;
        g.shadowColor = o.shadow ? "#000c" : "transparent"; g.shadowBlur = size * .18; g.shadowOffsetY = o.shadow ? size * .06 : 0;
        if (o.ow > 0) { g.strokeStyle = o.outline; g.lineWidth = o.ow * size / 50; g.strokeText(w.t, cx, y); g.shadowColor = "transparent"; }
        g.fillStyle = said ? o.hi : o.color; g.fillText(w.t, cx, y);
        x += dir ? -(w.width + space) : w.width + space;
      }
    });
    g.restore();
  }
  async function subtitles() {
    const p = Doc.project;
    if (!p?.media || p.type !== "video") return toast(L("اول یک فیلم اضافه کن تا متنش ساخته شود", "Add a video first"));
    await document.fonts.load("800 40px Vazirmatn");
    const o = { ...SUB, ...store.json("substyle", {}) };
    const range = (id, label, min, max, step = 1) => `<label>${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></label>`;
    const color = (id, label) => `<label>${label}<input type="color" id="${id}"></label>`;
    const b = sheet(L("زیرنویس فیلم", "Video subtitles"), `<div class="studio"><div class="preview"><canvas id="vc"></canvas><div class="row"><button class="pb" id="vplay">${ic("play")}</button><input type="range" id="vseek" dir="ltr" min="0" step="0.05"><span id="vtime" dir="ltr"></span></div></div><div class="controls">
      <h4>${L("قالب‌های آماده", "Presets")}</h4><div class="chips">${SUBPRE.map((x, i) => `<button class="chip" data-pre="${i}">${L(x[0], x[1])}</button>`).join("")}</div>
      <div class="grid2">${color("v_color", L("رنگ متن", "Text"))}${color("v_hi", L("رنگ کلمه‌ی جاری", "Current word"))}${color("v_outline", L("رنگ دور متن", "Outline"))}${color("v_box", L("رنگ کادر", "Box"))}</div>
      ${range("v_size", L("اندازه", "Size"), 2.5, 12, .1)}${range("v_ow", L("ضخامت دور متن", "Outline width"), 0, 14)}${range("v_boxA", L("تیرگی کادر", "Box opacity"), 0, 1, .05)}${range("v_pos", L("جای زیرنویس (بالا ← پایین)", "Position (top → bottom)"), 6, 96)}${range("v_words", L("کلمه در هر نما", "Words at a time"), 1, 16)}
      <div class="grid2"><label>${L("ضخامت قلم", "Weight")}<select id="v_weight"><option value="400">${L("معمولی", "Regular")}</option><option value="500">${L("متوسط", "Medium")}</option><option value="800">${L("ضخیم", "Bold")}</option><option value="900">${L("خیلی ضخیم", "Black")}</option></select></label>
      <label>${L("انیمیشن", "Animation")}<select id="v_anim"><option value="none">${L("بدون", "None")}</option><option value="fade">${L("محو", "Fade")}</option><option value="pop">${L("پرشی", "Pop")}</option><option value="slide">${L("از پایین", "Slide")}</option></select></label></div>
      <label class="opt"><input type="checkbox" id="v_karaoke">${L("رنگی شدن کلمه‌ی جاری", "Highlight the spoken word")}</label><label class="opt"><input type="checkbox" id="v_shadow">${L("سایه", "Shadow")}</label>
      <div class="row"><button class="act" id="vlines">${ic("edit")}${L("ویرایش خط‌ها و زمان‌ها", "Edit lines and timing")}</button><button class="act" id="vsrt">SRT</button><button class="act" id="vvtt">VTT</button></div>
      <button class="act primary wide" id="vburn">${L("ساخت فیلم با زیرنویس", "Export video with subtitles")}</button>
      <p class="hint">${L("طول فیلم", "Length")}: <span dir="ltr">${mmss(p.dur)}</span> · ${L("زمان ساخت تقریباً همین‌قدر است", "export takes about as long")}</p>
      </div></div>`, { wide: true, onClose: () => { alive = false; cancelRecord(); Player.stop(); } });
    let alive = true, busy = false, list = chunks(o.words);
    const el = Player.el, c = $("vc");
    function paint(t) {
      const vw = el.videoWidth || 1280, vh = el.videoHeight || 720, k = Math.min(1, 1920 / Math.max(vw, vh)), W = Math.round(vw * k / 2) * 2, H = Math.round(vh * k / 2) * 2;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const g = c.getContext("2d");
      g.drawImage(el, 0, 0, W, H); drawSub(g, W, H, t, o, list);
    }
    const frame = () => { if (!alive) return; if (!busy) { paint(el.currentTime); $("vseek").max = Player.duration; if (document.activeElement !== $("vseek")) $("vseek").value = el.currentTime; $("vtime").textContent = mmss(el.currentTime) + " / " + mmss(Player.duration); } requestAnimationFrame(frame); };
    const keys = ["color", "hi", "outline", "box", "size", "ow", "boxA", "pos", "words", "weight", "anim", "karaoke", "shadow"];
    const sync = () => keys.forEach(k => { const i = $("v_" + k); if (i.type === "checkbox") i.checked = o[k]; else i.value = o[k]; });
    const update = () => { store.put("substyle", o); list = chunks(o.words); };
    sync();
    keys.forEach(k => $("v_" + k).oninput = () => { const i = $("v_" + k); o[k] = i.type === "checkbox" ? i.checked : ["range"].includes(i.type) || k === "weight" ? +i.value : i.value; update(); });
    b.addEventListener("click", e => { const x = e.target.closest("[data-pre]"); if (x) { Object.assign(o, SUB, SUBPRE[+x.dataset.pre][2]); sync(); update(); } });
    $("vplay").onclick = () => Player.toggle();
    $("vseek").oninput = () => Player.seek(+$("vseek").value);
    $("vlines").onclick = () => lines(el.currentTime);
    $("vsrt").onclick = () => download(new Blob(["\ufeff" + Export.srt(Doc.segments)], { type: "application/x-subrip" }), "subtitle.srt");
    $("vvtt").onclick = () => download(new Blob([Export.vtt(Doc.segments)], { type: "text/vtt" }), "subtitle.vtt");
    $("vburn").onclick = async () => {
      if (!el.videoWidth) return toast(L("تصویر این فیلم در مرورگر تو باز نمی‌شود", "This browser cannot show this video"));
      busy = true; $("vburn").disabled = true;
      const done = () => { busy = false; if (alive) $("vburn").disabled = false; };
      await record(c, 0, Player.duration, paint, (blob, ext, meta) => { done(); if (blob) result(blob, `avanevis-subtitled-${stamp()}.${ext}`, meta); });
    };
    requestAnimationFrame(frame);
  }
  /* ---------- subtitle lines and timing ---------- */
  function lines(at = 0) {
    if (!Export.need()) return;
    const b = sheet(L("ویرایشگر زیرنویس", "Subtitle editor"), `<div class="row"><button class="act" data-shift="-0.2">${L("همه ۰٫۲ ثانیه زودتر", "All 0.2 s earlier")}</button><button class="act" data-shift="0.2">${L("همه ۰٫۲ ثانیه دیرتر", "All 0.2 s later")}</button>${Doc.project.type === "video" ? `<button class="act primary" id="lback">${ic("film")}${L("برگشت به فیلم", "Back to video")}</button>` : ""}</div><div class="list" id="sl"></div>`, { wide: true });
    const show = () => $("sl").innerHTML = Doc.segments.map((s, i) => `<div class="line" data-i="${i}"><div class="row"><button class="ic sm" data-a="play">${ic("play")}</button><input type="number" step="0.1" min="0" data-k="start" value="${s.start.toFixed(2)}"><input type="number" step="0.1" min="0" data-k="end" value="${s.end.toFixed(2)}">
      <button class="ic sm" data-a="split" title="${L("دو نیم کردن", "Split")}">${ic("cut")}</button><button class="ic sm" data-a="merge" title="${L("چسباندن به بعدی", "Merge with next")}">${ic("merge")}</button><button class="ic sm" data-a="add" title="${L("خط جدید بعد از این", "Add a line after")}">${ic("plus")}</button><button class="ic sm" data-a="del">${ic("trash")}</button></div><textarea rows="2" dir="auto" data-k="text">${esc(s.text)}</textarea></div>`).join("");
    const retime = (s, start, end) => { const k = (end - start) / Math.max(.01, s.end - s.start); s.words.forEach(w => { w.s = start + (w.s - s.start) * k; w.e = start + (w.e - s.start) * k; }); s.start = start; s.end = end; };
    const make = (text, start, end) => { const s = { id: uid(), start, end, words: [], text: "", para: false, hl: false }; Doc.setText(s, text); return s; };
    b.onchange = e => {
      const k = e.target.dataset.k; if (!k) return;
      const s = Doc.segments[+e.target.closest(".line").dataset.i];
      Doc.change(() => { if (k === "text") Doc.setText(s, e.target.value); else { const v = Math.max(0, +e.target.value || 0); retime(s, k === "start" ? v : Math.min(s.start, v), k === "end" ? v : Math.max(s.end, v)); } });
    };
    b.onclick = e => {
      if (e.target.closest("#lback")) { closeSheet(); return subtitles(); }
      const sh = +e.target.closest("[data-shift]")?.dataset.shift;
      if (sh) { Doc.change(() => Doc.segments.forEach(s => retime(s, Math.max(0, s.start + sh), Math.max(.1, s.end + sh)))); return show(); }
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      const i = +e.target.closest(".line").dataset.i, segs = Doc.segments, s = segs[i];
      if (a === "play") return Player.repeatSegment(s);
      Doc.change(() => {
        if (a === "del") segs.splice(i, 1);
        if (a === "add") segs.splice(i + 1, 0, make("…", s.end, s.end + 1.5));
        if (a === "merge" && segs[i + 1]) { const n = segs[i + 1]; s.words = s.words.concat(n.words); s.end = n.end; s.text = s.text + " " + n.text; segs.splice(i + 1, 1); }
        if (a === "split" && s.words.length > 1) {
          const m = Math.ceil(s.words.length / 2), left = s.words.slice(0, m), right = s.words.slice(m);
          segs.splice(i, 1, { ...s, words: left, end: right[0].s, text: Doc.textOf(left) }, { ...s, id: uid(), words: right, start: right[0].s, text: Doc.textOf(right), para: false });
        }
      });
      show();
    };
    show();
    $$("#sl .line")[Math.max(0, Doc.segments.findIndex(s => s.end > at))]?.scrollIntoView({ block: "center" });
  }
  return { story, subtitles, lines, wrap };
})();
