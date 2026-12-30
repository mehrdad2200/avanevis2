/* Reading any film or song: mediabunny (MP4, MKV, WebM, MOV, AC-3 sound, hardware codecs) with ffmpeg.wasm
   as the fallback for what browsers cannot decode (DTS, AVI, FLV, WMV…). Large files are read piece by piece.
   GPL-3.0-or-later. */
"use strict";
const Media = (() => {
  const abs = p => new URL(p, location.href).href;
  const scripts = {};
  const script = src => scripts[src] ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res;
    s.onerror = () => { delete scripts[src]; rej(new Error(L("بارگذاری نشد: ", "Could not load: ") + src)); };
    document.head.append(s);
  });
  let libP;
  const lib = () => libP ||= (async () => {
    await script("vendor/mediabunny.js"); await script("vendor/mediabunny-ac3.js");
    MediabunnyAc3.registerAc3Decoder();
    return window.Mediabunny;
  })().catch(e => { libP = null; throw e; });
  async function needAac(M) {
    if (window.MediabunnyAacEncoder || await M.canEncodeAudio("aac")) return;
    await script("vendor/mediabunny-aac.js"); MediabunnyAacEncoder.registerAacEncoder();
  }

  const probes = new WeakMap();
  async function probe(file) {
    if (probes.has(file)) return probes.get(file);
    const M = await lib();
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    let out;
    try {
      const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
      out = { M, input, v, a, duration: await input.computeDuration(), width: v ? await v.getDisplayWidth() : 0, height: v ? await v.getDisplayHeight() : 0,
        vcodec: v ? await v.getCodec() : null, acodec: a ? await a.getCodec() : null, canAudio: a ? await a.canDecode() : false, canVideo: v ? await v.canDecode() : false };
    } catch (e) { console.warn("probe", e); out = null; }
    probes.set(file, out);
    return out;
  }

  /* ---------- ffmpeg.wasm, only when needed (12 MB, then kept offline) ---------- */
  let ffP, mounts = 0;
  const ffmpeg = () => ffP ||= (async () => {
    toast(L("برای این قالب، مبدل کمکی بارگذاری می‌شود…", "Loading the extra converter for this format…"));
    await script("vendor/ffmpeg.js");
    const r = await fetch("vendor/ffmpeg-core.wasm.gz"); if (!r.ok) throw new Error("ffmpeg: " + r.status);
    const wasm = await gunzip(await r.arrayBuffer());
    const f = new FFmpegWASM.FFmpeg();
    await f.load({ coreURL: abs("vendor/ffmpeg-core.js"), wasmURL: URL.createObjectURL(new Blob([wasm], { type: "application/wasm" })) });
    return f;
  })().catch(e => { ffP = null; throw e; });
  // the file is mounted, not copied, so its size does not matter
  async function mount(file) {
    const f = await ffmpeg(), dir = "/in" + ++mounts, name = "input" + (file.name?.match(/\.\w+$/)?.[0] || "");
    await f.createDir(dir);
    await f.mount("WORKERFS", { files: [new File([file], name)] }, dir);
    return { f, path: dir + "/" + name, async close() { try { await f.unmount(dir); await f.deleteDir(dir); } catch {} } };
  }
  async function ffDuration(m) {
    let found = 0;
    const log = ({ message }) => { const x = message.match(/Duration: (\d+):(\d+):([\d.]+)/); if (x) found = x[1] * 3600 + x[2] * 60 + +x[3]; };
    m.f.on("log", log); await m.f.exec(["-hide_banner", "-i", m.path]); m.f.off("log", log);
    return found;
  }

  /* ---------- sound as 16 kHz mono, any range ---------- */
  async function resample(data, rate) {
    if (rate === 16000) return data;
    const off = new OfflineAudioContext(1, Math.max(1, Math.round(data.length * 16000 / rate)), 16000);
    const buf = off.createBuffer(1, data.length, rate); buf.copyToChannel(data, 0);
    const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
    return (await off.startRendering()).getChannelData(0).slice();
  }
  // speech of films is mostly in the centre channel of surround sound
  function mono(buffer) {
    const n = buffer.numberOfChannels, ch = Array.from({ length: n }, (_, i) => buffer.getChannelData(i));
    if (n === 1) return ch[0];
    const out = new Float32Array(buffer.length);
    if (n >= 6) for (let i = 0; i < out.length; i++) out[i] = (ch[2][i] + (ch[0][i] + ch[1][i]) * .5) / 2;
    else for (let i = 0; i < out.length; i++) out[i] = (ch[0][i] + ch[1][i]) / 2;
    return out;
  }
  async function audioReader(file) {
    const p = await probe(file);
    if (p?.a && p.canAudio) {
      const sink = new p.M.AudioBufferSink(p.a);
      return {
        duration: p.duration,
        async read(a, b) {
          let out = null, rate = 0;
          for await (const { buffer, timestamp } of sink.buffers(a, b)) {
            if (!out) { rate = buffer.sampleRate; out = new Float32Array(Math.ceil((b - a) * rate)); }
            const data = mono(buffer), at = Math.round((timestamp - a) * rate);
            const from = Math.max(0, -at), to = Math.min(data.length, out.length - at);
            if (to > from) out.set(data.subarray(from, to), at + from);
          }
          return out ? resample(out, rate) : new Float32Array(Math.ceil((b - a) * 16000));
        },
        close() {},
      };
    }
    if (p && !p.a) throw new Error(L("این فایل صدا ندارد", "This file has no sound"));
    const m = await mount(file), duration = p?.duration || await ffDuration(m);
    if (!duration) { await m.close(); throw new Error(L("این فایل خوانده نشد", "Could not read this file")); }
    return {
      duration,
      async read(a, b) {
        await m.f.exec(["-hide_banner", "-ss", String(a), "-t", String(b - a), "-i", m.path, "-vn", "-sn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-y", "/out.raw"]);
        const d = await m.f.readFile("/out.raw"); await m.f.deleteFile("/out.raw");
        return new Float32Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
      },
      close: m.close,
    };
  }

  /* ---------- big outputs are written to the browser's private disk, not to memory ---------- */
  async function sink(M, name) {
    try {
      const root = await navigator.storage.getDirectory(), dir = await root.getDirectoryHandle("out", { create: true });
      const handle = await dir.getFileHandle(name, { create: true }), writable = await handle.createWritable();
      return { target: new M.StreamTarget(writable, { chunked: true }), file: async type => new File([await handle.getFile()], name, { type }) };
    } catch {
      const target = new M.BufferTarget();
      return { target, file: async type => new File([target.buffer], name, { type }) };
    }
  }
  // a saved project may still point at a converted copy (its stamp is kept in lastModified): leave those
  async function clean() {
    try {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("out");
      const used = new Set((await idb("projects", "readonly", s => s.getAll())).map(p => "play-" + p.media?.lastModified + ".mp4"));
      const names = []; for await (const n of dir.keys()) names.push(n);
      for (const n of names) if (!used.has(n)) await dir.removeEntry(n).catch(() => {});
    } catch {}
  }

  /* ---------- make a film the <video> tag can play (picture copied, sound re-encoded) ---------- */
  async function needsConvert(file) {
    const p = await probe(file);
    const ext = /\.(avi|flv|wmv|ts|mpg|mpeg|3gp|vob)$/i.test(file.name || "");
    if (!p) return ext || /\.mkv$/i.test(file.name || "");
    if (!p.v) return false;
    if (ext) return true;
    const test = document.createElement("video"), matroska = /\.mkv$/i.test(file.name || "") || /matroska/.test(file.type);
    if (matroska && !test.canPlayType('video/x-matroska; codecs="avc1.640028"') && !test.canPlayType("video/x-matroska")) return true;
    if (p.a && (p.acodec === null || /dts/.test(p.acodec) || /ac3|eac3/.test(p.acodec) && !test.canPlayType(`audio/mp4; codecs="${p.acodec === "ac3" ? "ac-3" : "ec-3"}"`))) return true;
    return false;
  }
  async function convert(file, onPct, signal) {
    const p = await probe(file), name = (file.name || "video").replace(/\.\w+$/, "") + " (mp4).mp4";
    if (p?.v && (!p.a || p.canAudio)) {
      const M = p.M; await needAac(M);
      const stamp_ = Date.now(), out = await sink(M, `play-${stamp_}.mp4`);
      const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
      const acodec = await M.getFirstEncodableAudioCodec(["aac", "opus"]);
      const c = await M.Conversion.init({ input, output: new M.Output({ format: new M.Mp4OutputFormat(), target: out.target }), tracks: "primary",
        audio: { codec: acodec, forceTranscode: true, numberOfChannels: 2 }, showWarnings: false });
      if (!c.isValid || c.discardedTracks.some(d => d.track.type === "video")) throw new Error(L("تصویر این فیلم روی این دستگاه باز نمی‌شود", "This device cannot handle the picture of this film"));
      c.onProgress = k => onPct?.(k);
      signal?.addEventListener("abort", () => c.cancel());
      await c.execute();
      return new File([await out.file("video/mp4")], name, { type: "video/mp4", lastModified: stamp_ });
    }
    if (file.size > 900e6) throw new Error(L("این قالب برای فیلم بزرگ‌تر از ۹۰۰ مگابایت ممکن نیست", "This format is limited to 900 MB files"));
    const m = await mount(file);
    const prog = ({ progress }) => onPct?.(clamp(progress, 0, 1));
    m.f.on("progress", prog);
    const stop = () => { m.f.terminate(); ffP = null; };
    signal?.addEventListener("abort", stop);
    try {
      const copy = p?.vcodec === "avc" || p?.vcodec === "hevc";
      const code = await m.f.exec(["-i", m.path, "-map", "0:v:0?", "-map", "0:a:0?", ...(copy ? ["-c:v", "copy"] : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]), "-c:a", "aac", "-b:a", "192k", "-sn", "-y", "/play.mp4"]);
      if (code) throw new Error(L("تبدیل این فایل ممکن نشد", "Could not convert this file"));
      const d = await m.f.readFile("/play.mp4"); await m.f.deleteFile("/play.mp4");
      return new File([d], name, { type: "video/mp4" });
    } finally { m.f.off("progress", prog); signal?.removeEventListener("abort", stop); await m.close().catch(() => {}); }
  }

  /* ---------- transcribing a long sound piece by piece ---------- */
  // the quietest moment near the end of a piece, so words are not cut in half
  function quiet(x) {
    const win = 1600, from = Math.max(win, x.length - 16000 * 6);
    let best = x.length, low = Infinity;
    for (let i = from; i + win <= x.length; i += win) { let e = 0; for (let j = i; j < i + win; j += 4) e += x[j] * x[j]; if (e < low) { low = e; best = i + win / 2; } }
    return best;
  }
  // head(): where the viewer is; pieces around it are done first. onPiece(words so far)
  async function transcribeLong(reader, { language, head = () => 0, alive = () => true, onPiece }) {
    const dur = reader.duration, done = [], peaks = new Array(600).fill(0);
    let lang = language === "auto" ? null : language, processed = 0;
    const words = () => done.slice().sort((a, b) => a.from - b.from).flatMap(d => d.words);
    for (;;) {
      if (!alive()) return null;
      const sorted = done.slice().sort((a, b) => a.from - b.from);
      const after = t => { let at = t; for (const d of sorted) if (at >= d.from - .05 && at < d.to - .05) at = d.to; return at; };
      let from = after(Math.max(0, Math.floor(head()) - 1));
      if (from >= dur - .2) from = after(0);
      if (from >= dur - .2) break;
      const next = sorted.find(d => d.from > from)?.from ?? dur;
      const limit = Math.min(from + 30, next, dur);
      let x = await reader.read(from, limit), to = limit;
      if (limit < next && x.length > 16000 * 8) { const cut = quiet(x); to = from + cut / 16000; x = x.subarray(0, cut); }
      let loud = 0;
      for (let i = 0; i < x.length; i += 8) { const v = Math.abs(x[i]); if (v > loud) loud = v; const b = Math.min(599, Math.floor((from + i / 16000) / dur * 600)); if (v > peaks[b]) peaks[b] = v; }
      let found = [];
      if (loud > .004 && x.length > 4000) {
        if (!lang) lang = await detectLang(x);
        if (!alive()) return null;
        found = (await transcribePcm(x, lang, "", {}, true)).words.map(w => ({ ...w, start: (+w.start || 0) + from, end: (+w.end || +w.start || 0) + from }));
      }
      done.push({ from, to: Math.max(to, from + .5), words: found });
      processed += to - from;
      onPiece?.(words(), Math.min(1, processed / dur), processed, lang);
    }
    const top = Math.max(.01, ...peaks);
    return { words: words(), lang: lang || lastLang(), dur, peaks: peaks.map(v => Math.round(v / top * 100) / 100) };
  }

  const isLong = f => f.size > 60e6 || /\.(mkv|avi|flv|wmv|ts|mpg|mpeg|3gp|vob|m4v|mov)$/i.test(f.name || "");
  const accepts = f => /^(audio|video)\//.test(f.type) || /\.(mp3|m4a|wav|ogg|opus|oga|flac|aac|mp4|webm|mkv|mov|m4v|avi|flv|wmv|ts|mpg|mpeg|3gp|vob|ac3|dts|mka|amr|wma)$/i.test(f.name);
  const ACCEPT = "audio/*,video/*,.mkv,.avi,.mov,.m4v,.flv,.wmv,.ts,.mpg,.mpeg,.3gp,.vob,.mka,.ac3,.dts,.amr,.wma,.opus,.flac";
  return { lib, needAac, probe, audioReader, transcribeLong, needsConvert, convert, sink, clean, isLong, accepts, ACCEPT };
})();
