/* Video and sound exports: rendered frame by frame (not screen-recorded), so no dropped frames; runs in the
   background with a small progress bar. GPL-3.0-or-later. */
"use strict";
const Exporter = (() => {
  let job = null;

  /* ---------- the dock at the bottom of the screen ---------- */
  function run(title, work) {
    if (job) { toast(L("یک خروجی در حال ساخت است؛ صبر کن تمام شود", "An export is already running")); return false; }
    const el = document.createElement("div"); el.className = "dock";
    el.innerHTML = `<div class="dock-bar"><button class="ring-p" data-a="open"><span></span></button><button class="grow" data-a="open"><b></b><small></small></button><button class="ic sm" data-a="open">${ic("expand")}</button><button class="ic sm" data-a="x">${ic("x")}</button></div>
      <div class="dock-more" hidden><canvas></canvas><div class="meter"></div></div>`;
    document.body.append(el);
    const abort = new AbortController(), m = meter(el.querySelector(".meter")), mini = el.querySelector("canvas");
    mini.width = mini.height = 0;
    const began = performance.now();
    let state = { k: 0 }, wake = null;
    navigator.wakeLock?.request("screen").then(w => job ? wake = w : w.release()).catch(() => {});
    const ctl = {
      signal: abort.signal,
      set(k, rows = [], label = title) {
        const passed = (performance.now() - began) / 1000, left = k > .02 && passed > 1 ? passed * (1 - k) / k : null;
        const pct = k == null ? "…" : num(Math.floor(clamp(k, 0, 1) * 100)) + L("٪", "%");
        state = { phase: "x", title: label, k, rows };
        el.querySelector("b").textContent = label;
        el.querySelector("small").textContent = L("گذشته ", "elapsed ") + mmss(passed) + (left == null ? "" : " · " + L("مانده ", "left ") + mmss(Math.ceil(left)));
        el.querySelector(".ring-p").style.setProperty("--k", clamp(k || 0, 0, 1));
        el.querySelector(".ring-p span").textContent = pct;
        if (!el.querySelector(".dock-more").hidden) m.set(state);
      },
      preview(canvas) {
        if (el.querySelector(".dock-more").hidden) return;
        mini.width = 320; mini.height = Math.round(320 * canvas.height / canvas.width); mini.getContext("2d").drawImage(canvas, 0, 0, mini.width, mini.height);
      },
    };
    const close = () => { m.stop(); el.remove(); wake?.release(); job = null; };
    el.onclick = e => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "open") { const more = el.querySelector(".dock-more"); more.hidden = !more.hidden; if (!more.hidden) m.set(state); }
      else if (a === "x" && confirm(L("ساخت خروجی لغو شود؟", "Cancel this export?"))) { abort.abort(); close(); }
    };
    job = { close };
    ctl.set(0);
    (async () => {
      try {
        const r = await work(ctl);
        if (abort.signal.aborted) return;
        close();
        result(r.file, r.file.name, { ...r.meta, took: (performance.now() - began) / 1000 });
      } catch (e) {
        if (abort.signal.aborted) return;
        console.error(e); close(); toast(L("خروجی ساخته نشد: ", "Export failed: ") + e.message);
        sheet(L("خروجی ساخته نشد", "Export failed"), `<p class="box" dir="auto">${esc(e.message)}</p><p class="hint">${L("اندازه یا قالب دیگری را امتحان کن.", "Try another size or format.")}</p>`);
      }
    })();
    return true;
  }

  // a finished file: saved or shared by a fresh tap (browsers only allow sharing from one)
  function result(file, name, meta) {
    const u = URL.createObjectURL(file), video = file.type.startsWith("video"), audio = file.type.startsWith("audio");
    const rows = [meta.len && [L("مدت", "Length"), mmss(meta.len)], [L("حجم", "Size"), size(file.size)], meta.width && [L("کیفیت", "Resolution"), meta.width + "×" + meta.height],
      [L("قالب", "Format"), name.split(".").pop().toUpperCase()], meta.took && [L("زمان ساخت", "Export time"), mmss(meta.took)]].filter(Boolean);
    const box = document.createElement("div"); box.className = "result";
    box.innerHTML = `<div class="panel"><h3>${ic("check")}${L("خروجی آماده شد", "Your file is ready")}</h3>${video && !name.endsWith(".mkv") ? `<video src="${u}" controls playsinline></video>` : audio ? `<audio src="${u}" controls></audio>` : `<p class="hint" dir="ltr">${esc(name)}</p>`}
      <div class="mt-grid">${rows.map(([a, v]) => `<div><small>${a}</small><span dir="ltr">${v}</span></div>`).join("")}</div><div class="row"><button class="act primary" data-a="save">${ic("download")}${L("ذخیره", "Save")}</button><button class="act" data-a="share">${ic("share")}${L("اشتراک‌گذاری", "Share")}</button><button class="act" data-a="x">${L("بستن", "Close")}</button></div></div>`;
    document.body.append(box); celebrate(); navigator.vibrate?.(60);
    box.onclick = e => { const a = e.target.closest("[data-a]")?.dataset.a; if (a === "save") download(file, name); else if (a === "share") shareFile(file, name); else if (a === "x") { box.remove(); URL.revokeObjectURL(u); } };
  }

  const even = n => Math.max(2, Math.round(n / 2) * 2);
  const FORMATS = {
    mp4: { video: ["avc", "vp9", "av1"], audio: ["aac", "opus"], make: M => new M.Mp4OutputFormat(), type: "video/mp4" },
    webm: { video: ["vp9", "vp8", "av1"], audio: ["opus", "vorbis"], make: M => new M.WebMOutputFormat(), type: "video/webm" },
    mkv: { video: ["avc", "vp9", "av1"], audio: ["aac", "opus"], make: M => new M.MkvOutputFormat(), type: "video/x-matroska" },
  };
  const QUALITY = { best: .22, high: .14, medium: .09, low: .055 };
  const baseName = f => (f.name || Doc.project?.title || "avanevis").replace(/\.\w+$/, "").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60);

  /* ---------- burned-in subtitles / re-size / re-format ---------- */
  async function burn(ctl, file, o) {
    const p = await Media.probe(file);
    if (!p?.v || !p.canVideo) {
      ctl.set(null, [], L("آماده‌سازی فیلم", "Preparing the film"));
      file = await Media.convert(file, k => ctl.set(k, [], L("آماده‌سازی فیلم", "Preparing the film")), ctl.signal);
      return burn(ctl, file, o);
    }
    if (p.a && !p.canAudio) { file = await Media.convert(file, k => ctl.set(k, [], L("سازگار کردن صدا", "Converting the sound")), ctl.signal); return burn(ctl, file, o); }
    const M = p.M, F = FORMATS[o.format]; await Media.needAac(M);
    let w = p.width, h = p.height;
    if (o.aspect !== "source") { const [a, b] = o.aspect.split(":").map(Number), long = Math.max(w, h); if (a >= b) { w = long; h = long * b / a; } else { h = long; w = long * a / b; } }
    const short = o.res === "source" ? Math.min(p.width, p.height) : +o.res, k = short / Math.min(w, h);
    const W = even(w * k), H = even(h * k);
    const vcodec = await M.getFirstEncodableVideoCodec(F.video, { width: W, height: H });
    if (!vcodec) throw new Error(L("این دستگاه نمی‌تواند در این اندازه ویدیو بسازد؛ اندازه‌ی کوچک‌تر را انتخاب کن", "This device cannot encode this size; choose a smaller one"));
    const acodec = await M.getFirstEncodableAudioCodec(F.audio);
    const fps = o.fps === "source" ? null : +o.fps;
    const bitrate = Math.round(clamp(W * H * (fps || 30) * QUALITY[o.quality], 5e5, 4e7));
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d", { alpha: false });
    const tiny = document.createElement("canvas"); tiny.width = 36; tiny.height = Math.max(2, Math.round(36 * H / W));
    const tg = tiny.getContext("2d");
    g.imageSmoothingQuality = "high";
    const start = o.start || 0, end = Math.min(o.end || p.duration, p.duration), len = end - start;
    const out = await Media.sink(M, `${Date.now()}.${o.format}`);
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    let frames = 0, last = 0;
    const c = await M.Conversion.init({
      input, output: new M.Output({ format: F.make(M), target: out.target }), tracks: "primary", showWarnings: false,
      trim: start > 0 || end < p.duration - .05 ? { start, end } : undefined,
      video: { codec: vcodec, bitrate, forceTranscode: true, frameRate: fps || undefined, keyFrameInterval: 2, allowRotationMetadata: false, processedWidth: W, processedHeight: H,
        process: sample => {
          const sw = sample.displayWidth, sh = sample.displayHeight;
          const contain = Math.min(W / sw, H / sh), cover = Math.max(W / sw, H / sh), s = o.fit === "crop" ? cover : contain;
          g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
          if (o.fit === "blur" && Math.abs(contain - cover) > .001) {
            const tc = Math.max(tiny.width / sw, tiny.height / sh);
            sample.draw(tg, (tiny.width - sw * tc) / 2, (tiny.height - sh * tc) / 2, sw * tc, sh * tc);
            g.drawImage(tiny, -W * .05, -H * .05, W * 1.1, H * 1.1); g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, 0, W, H);
          }
          sample.draw(g, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
          if (o.cues?.length) Studio.drawSub(g, W, H, sample.timestamp + start - (o.shift || 0), o.style, o.cues);
          frames++; last = sample.timestamp;
          if (frames % 15 === 0) ctl.preview(canvas);
          return canvas;
        } },
      audio: { codec: acodec, bitrate: 192000, forceTranscode: true, numberOfChannels: 2 },
    });
    if (!c.isValid || c.discardedTracks.some(d => d.track.type === "video")) throw new Error(c.discardedTracks[0]?.reason || "invalid");
    c.onProgress = k => ctl.set(k, [[L("ساخته شده", "Done"), mmss(k * len) + " / " + mmss(len)], [L("فریم", "Frames"), num(frames)], [L("کیفیت", "Resolution"), W + "×" + H],
      [L("قالب", "Format"), o.format.toUpperCase() + " · " + vcodec.toUpperCase()], [L("نرخ بیت", "Bitrate"), num(bitrate / 1e6) + " Mbps"], [L("حجم تقریبی", "Size (est.)"), size((bitrate + 192000) * len / 8)]], L("در حال ساخت ویدیو", "Exporting video"));
    ctl.signal.addEventListener("abort", () => c.cancel());
    await c.execute();
    const done = await out.file(F.type);
    return { file: new File([done], `${baseName(o.source || file)}-${o.cues?.length ? "sub" : "new"}.${o.format}`, { type: F.type }), meta: { len, width: W, height: H } };
  }

  /* ---------- soft subtitles: an MKV with picture and sound copied untouched ---------- */
  async function soft(ctl, file, o) {
    let p = await Media.probe(file);
    if (!p || (p.a && !p.acodec)) { file = await Media.convert(file, k => ctl.set(k, [], L("آماده‌سازی فیلم", "Preparing the film")), ctl.signal); p = await Media.probe(file); }
    const M = p.M, out = await Media.sink(M, Date.now() + ".mkv");
    const output = new M.Output({ format: new M.MkvOutputFormat(), target: out.target });
    const tracks = [];
    for (const [t, Source, add] of [[p.v, M.EncodedVideoPacketSource, "addVideoTrack"], [p.a, M.EncodedAudioPacketSource, "addAudioTrack"]]) {
      if (!t) continue;
      const source = new Source(await t.getCodec()); output[add](source);
      const it = new M.EncodedPacketSink(t).packets();
      tracks.push({ source, it, meta: { decoderConfig: await t.getDecoderConfig() }, next: (await it.next()).value });
    }
    const subs = new M.TextSubtitleSource("webvtt");
    output.addSubtitleTrack(subs, { languageCode: /[\u0600-\u06ff]/.test(o.cues[0]?.words[0]?.t || "") ? "per" : "und" });
    await output.start();
    await subs.add(Export.vtt(o.cues.map(c => ({ start: c.start + (o.shift || 0), end: c.end + (o.shift || 0), text: c.text || c.words.map(w => w.t).join(" ") }))));
    let n = 0;
    while (tracks.some(t => t.next)) {
      if (ctl.signal.aborted) { await output.cancel(); throw new Error("cancelled"); }
      const t = tracks.filter(t => t.next).reduce((a, b) => b.next.timestamp < a.next.timestamp ? b : a);
      await t.source.add(t.next, t.meta);
      if (++n % 200 === 0) { ctl.set(t.next.timestamp / p.duration, [], L("افزودن زیرنویس نرم", "Adding soft subtitles")); await new Promise(r => setTimeout(r)); }
      t.next = (await t.it.next()).value;
    }
    await output.finalize();
    const done = await out.file("video/x-matroska");
    return { file: new File([done], `${baseName(o.source || file)}-softsub.mkv`, { type: "video/x-matroska" }), meta: { len: p.duration, width: p.width, height: p.height } };
  }

  /* ---------- sound only, whole or a range ---------- */
  async function sound(ctl, file, o) {
    const p = await Media.probe(file);
    const F = { m4a: { make: M => new M.Mp4OutputFormat(), codec: ["aac", "opus"], type: "audio/mp4" }, wav: { make: M => new M.WavOutputFormat(), codec: ["pcm-s16"], type: "audio/wav" },
      ogg: { make: M => new M.OggOutputFormat(), codec: ["opus", "vorbis"], type: "audio/ogg" } }[o.format];
    if (!p?.a || !p.canAudio) {
      const reader = await Media.audioReader(file), a = o.start || 0, b = Math.min(o.end || reader.duration, reader.duration);
      const x = await reader.read(a, b); reader.close();
      return { file: new File([wav(x)], `${baseName(file)}.wav`, { type: "audio/wav" }), meta: { len: b - a } };
    }
    const M = p.M; await Media.needAac(M);
    const start = o.start || 0, end = Math.min(o.end || p.duration, p.duration);
    const out = await Media.sink(M, `${Date.now()}.${o.format}`);
    const c = await M.Conversion.init({ input: new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }), output: new M.Output({ format: F.make(M), target: out.target }), tracks: "primary", showWarnings: false,
      trim: start > 0 || end < p.duration - .05 ? { start, end } : undefined, video: { discard: true }, audio: { codec: await M.getFirstEncodableAudioCodec(F.codec), forceTranscode: true } });
    if (!c.isValid) throw new Error(L("این قالب صدا روی این دستگاه ساخته نمی‌شود", "This audio format is not available here"));
    c.onProgress = k => ctl.set(k, [], L("در حال ساخت فایل صدا", "Exporting sound"));
    ctl.signal.addEventListener("abort", () => c.cancel());
    await c.execute();
    return { file: new File([await out.file(F.type)], `${baseName(file)}.${o.format}`, { type: F.type }), meta: { len: end - start } };
  }

  /* ---------- the export panel ---------- */
  const clock = s => mmss(s);
  const seconds = t => String(t).trim().split(":").reduce((a, x) => a * 60 + (+x || 0), 0);
  // cues(style) gives the subtitle lines for a style, or is empty when there are none
  async function dialog({ file, cues, shift = 0, start = 0, end = 0, kind }) {
    if (!file) return toast(L("اول فایلی باز کن", "Open a file first"));
    if (!window.VideoEncoder) return toast(L("مرورگرت ساخت ویدیو ندارد؛ کروم تازه را امتحان کن", "This browser cannot encode video; try a recent Chrome"));
    const isVideo = file.type.startsWith("video") || /\.(mp4|mkv|webm|mov|m4v|avi|flv|wmv|ts|mpg|mpeg|3gp|vob)$/i.test(file.name || "");
    const subs = !!cues?.({ words: 8 })?.length;
    const o = { kind: kind || (isVideo ? "burn" : "audio"), format: "mp4", res: "source", aspect: "source", fit: "blur", quality: "high", fps: "source", preset: -1, ...store.json("export", {}) };
    if (kind) o.kind = kind;
    if (!isVideo) o.kind = "audio"; else if (!subs && o.kind === "soft") o.kind = "burn";
    const opt = (id, label, list) => `<div class="opt-group" data-g="${id}"><h4>${label}</h4><div class="chips">${list.map(([v, n]) => `<button class="chip" data-v="${v}">${n}</button>`).join("")}</div></div>`;
    const b = sheet(L("خروجی گرفتن", "Export"), `
      ${opt("kind", L("چه خروجی‌ای؟", "What to export"), isVideo ? [["burn", subs ? L("فیلم با زیرنویس چسبیده", "Video with burned subtitles") : L("فیلم (تغییر اندازه و قالب)", "Video (resize / convert)")], ...(subs ? [["soft", L("زیرنویس نرم · بدون افت کیفیت", "Soft subtitles · lossless")]] : []), ["audio", L("فقط صدا", "Sound only")]] : [["audio", L("فقط صدا", "Sound only")]])}
      <div data-for="burn">${opt("format", L("قالب", "Format"), [["mp4", "MP4"], ["mkv", "MKV"], ["webm", "WebM"]])}
        ${opt("res", L("کیفیت تصویر", "Resolution"), [["source", L("اصلی", "Original")], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]])}
        ${opt("quality", L("کیفیت فشرده‌سازی", "Quality"), [["best", L("عالی", "Best")], ["high", L("بالا", "High")], ["medium", L("متوسط", "Medium")], ["low", L("کم‌حجم", "Small file")]])}
        ${opt("aspect", L("نسبت تصویر", "Shape"), [["source", L("اصلی", "Original")], ["16:9", "16:9"], ["9:16", "9:16"], ["1:1", "1:1"], ["4:5", "4:5"]])}
        ${opt("fit", L("وقتی نسبت عوض شود", "When the shape changes"), [["blur", L("پس‌زمینه‌ی تار", "Blurred sides")], ["bars", L("حاشیه‌ی مشکی", "Black bars")], ["crop", L("برش", "Crop")]])}
        ${opt("fps", L("فریم در ثانیه", "Frame rate"), [["source", L("اصلی", "Original")], ["30", "30"], ["24", "24"]])}
        ${subs ? opt("preset", L("ظاهر زیرنویس", "Subtitle look"), [["-1", L("تنظیم خودم", "My settings")], ...Studio.SUBPRE.map((x, i) => [i, L(x[0], x[1])])]) : ""}</div>
      <div data-for="audio">${opt("aformat", L("قالب صدا", "Sound format"), [["m4a", "M4A"], ["wav", "WAV"], ["ogg", "OGG"]])}</div>
      <div data-for="burn audio"><h4>${L("بازه (خالی = کل فایل)", "Range (empty = whole file)")}</h4><div class="row range" dir="ltr"><input id="xfrom" placeholder="00:00" value="${start ? clock(start) : ""}"><span>→</span><input id="xto" placeholder="${L("پایان", "end")}" value="${end ? clock(end) : ""}"></div></div>
      <button class="act primary wide" id="xgo">${ic("export")}${L("شروع خروجی", "Start export")}</button>
      <p class="hint">${L("خروجی در پس‌زمینه ساخته می‌شود و درصدش پایین صفحه است؛ برنامه را نبند.", "It runs in the background with progress at the bottom; keep the app open.")}</p>`);
    o.aformat ||= "m4a";
    const sync = () => {
      $$(".opt-group", b).forEach(x => $$("[data-v]", x).forEach(c => c.classList.toggle("on", String(o[x.dataset.g]) === c.dataset.v)));
      $$("[data-for]", b).forEach(x => x.hidden = !x.dataset.for.split(" ").includes(o.kind));
      $$('[data-g="fit"]', b).forEach(x => x.hidden = o.aspect === "source");
    };
    sync();
    b.onclick = e => {
      const c = e.target.closest("[data-v]");
      if (c) { o[c.closest(".opt-group").dataset.g] = c.dataset.v; store.put("export", o); return sync(); }
      if (!e.target.closest("#xgo")) return;
      const from = seconds($("xfrom").value), to = $("xto").value.trim() ? seconds($("xto").value) : 0;
      if (to && to <= from) return toast(L("پایان باید بعد از شروع باشد", "The end must be after the start"));
      const style = { ...Studio.SUB, ...(+o.preset < 0 ? store.json("substyle", {}) : Studio.SUBPRE[+o.preset][2]) };
      const lines = cues?.(style) || [];
      const settings = { ...o, start: from, end: to, style, shift, cues: lines, source: file };
      const ok = o.kind === "audio" ? run(L("ساخت فایل صدا", "Exporting sound"), ctl => sound(ctl, file, { ...settings, format: o.aformat }))
        : o.kind === "soft" ? run(L("زیرنویس نرم", "Soft subtitles"), ctl => soft(ctl, file, settings))
        : run(L("ساخت ویدیو", "Exporting video"), ctl => burn(ctl, file, settings));
      if (ok) closeSheet();
    };
  }

  /* ---------- story videos: drawn frame by frame with the song under them ---------- */
  function story({ paint, canvas, file, start, end, name }) {
    if (!window.VideoEncoder) return toast(L("مرورگرت ساخت ویدیو ندارد؛ کروم تازه را امتحان کن", "This browser cannot encode video; try a recent Chrome"));
    return run(L("ساخت ویدیو استوری", "Exporting story"), async ctl => {
      const M = await Media.lib(); await Media.needAac(M);
      paint(start);
      const W = canvas.width, H = canvas.height, fps = 30, len = end - start;
      const vcodec = await M.getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width: W, height: H });
      const acodec = await M.getFirstEncodableAudioCodec(["aac", "opus"]);
      const out = await Media.sink(M, Date.now() + ".mp4");
      const output = new M.Output({ format: new M.Mp4OutputFormat(), target: out.target });
      const video = new M.CanvasSource(canvas, { codec: vcodec, bitrate: 8e6, keyFrameInterval: 2 });
      output.addVideoTrack(video, { frameRate: fps });
      const p = await Media.probe(file);
      let audio = null, buffers = null;
      if (p?.a && p.canAudio) { audio = new M.AudioBufferSource({ codec: acodec, bitrate: 192000 }); output.addAudioTrack(audio); buffers = new M.AudioBufferSink(p.a).buffers(start, end)[Symbol.asyncIterator](); }
      await output.start();
      let heard = 0;
      const feed = async until => {
        while (buffers && heard < until) {
          const { value, done } = await buffers.next();
          if (done) { buffers = null; break; }
          const { buffer, timestamp } = value, rate = buffer.sampleRate;
          const a = Math.max(0, Math.round((start - timestamp) * rate)), z = Math.min(buffer.length, Math.round((end - timestamp) * rate));
          if (z <= a) continue;
          const cut = new AudioBuffer({ length: z - a, numberOfChannels: buffer.numberOfChannels, sampleRate: rate });
          for (let c = 0; c < buffer.numberOfChannels; c++) cut.copyToChannel(buffer.getChannelData(c).subarray(a, z), c);
          await audio.add(cut); heard += cut.duration;
        }
      };
      const total = Math.ceil(len * fps);
      for (let i = 0; i < total; i++) {
        if (ctl.signal.aborted) { await output.cancel(); throw new Error("cancelled"); }
        paint(start + i / fps);
        await video.add(i / fps, 1 / fps);
        await feed(i / fps + .5);
        if (i % 10 === 0) {
          ctl.preview(canvas);
          ctl.set(i / total, [[L("ساخته شده", "Done"), mmss(i / fps) + " / " + mmss(len)], [L("فریم", "Frames"), num(i) + " / " + num(total)], [L("کیفیت", "Resolution"), W + "×" + H], [L("قالب", "Format"), "MP4"]]);
          await new Promise(r => setTimeout(r));
        }
      }
      await feed(len);
      await output.finalize();
      return { file: new File([await out.file("video/mp4")], name, { type: "video/mp4" }), meta: { len, width: W, height: H } };
    });
  }

  addEventListener("beforeunload", e => { if (job) e.preventDefault(); });
  return { dialog, story, run, result, get busy() { return !!job; } };
})();
