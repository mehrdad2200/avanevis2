/* The open project: sentences with word timings, the editor, undo, text tools, autosave. GPL-3.0-or-later. */
"use strict";
const Doc = (() => {
  let p = null, undo = [], redo = [], saveT = 0, editing = false, vocabMode = false, now = null;
  const isBreak = t => /^\n+$/.test(t);
  const textOf = ws => ws.map((w, i) => (i && !w.j ? " " : "") + w.t).join("");

  // recognized words -> sentences (a new one at . ? !, a pause, a paragraph break, or 16 words)
  function segment(words) {
    const out = [];
    let cur = [], para = false;
    const push = () => { if (cur.length) out.push({ id: uid(), start: cur[0].s, end: cur[cur.length - 1].e, words: cur, text: textOf(cur), para, hl: false }), para = false; cur = []; };
    for (const w of words) {
      if (isBreak(w.text)) { push(); para = out.length > 0; continue; }
      const x = { t: w.text, s: +w.start || 0, e: +w.end || +w.start || 0, j: !!w.join };
      if (cur.length && !x.j && (x.s - cur[cur.length - 1].e > 1 || cur.length >= 16)) push();
      cur.push(x);
      if (/[.!?؟۔।。？！]$/.test(x.t)) push();
    }
    push();
    return out;
  }
  // new text for a sentence: word times follow if the count is the same, else they are spread by length
  function setText(s, text) {
    text = text.trim();
    const parts = text.split(/\s+/).filter(Boolean);
    const old = textOf(s.words).split(/\s+/);
    if (parts.length === old.length && s.words.every(w => !w.j)) parts.forEach((t, i) => s.words[i].t = t);
    else {
      const total = parts.join("").length || 1; let at = s.start;
      s.words = parts.map(t => { const d = (s.end - s.start) * t.length / total, w = { t, s: at, e: at + d, j: false }; at += d; return w; });
    }
    s.text = text;
  }
  const voice = [[/\s*(?:نقطه|\bperiod\b|\bfull stop\b)(?=$|\s|[.،,])[.]?/gi, "."], [/\s*(?:ویرگول|\bcomma\b)(?=$|\s|[.،,])[,،]?/gi, "،"], [/\s*(?:علامت سوال|علامت سؤال|\bquestion mark\b)[.?؟]?/gi, "؟"],
    [/\s*(?:علامت تعجب|\bexclamation mark\b)[.!]?/gi, "!"], [/\s*(?:خط بعد|پاراگراف بعد|\bnew line\b|\bnew paragraph\b)[.،,]?\s*/gi, "\n"]];
  function voiceCommands(s, latin) {
    let t = s;
    for (const [re, to] of voice) t = t.replace(re, latin ? { "،": ",", "؟": "?" }[to] || to : to);
    return t.trim();
  }
  function persianFix(t) {
    return t.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/(^|\s)(ن?می) (?=[\u0600-\u06ff])/g, "$1$2\u200c")
      .replace(/([\u0600-\u06ff]) (ها|های|هایی|هایم|هایت|هایش|تر|ترین|ام|ای|اند)(?=$|[\s.،,؟!])/g, "$1\u200c$2")
      .replace(/ +([.،؛:؟!])/g, "$1").replace(/([\u0600-\u06ff])\s*,/g, "$1،").replace(/([\u0600-\u06ff])\s*\?/g, "$1؟").replace(/ {2,}/g, " ");
  }
  const glossary = () => store.json("glossary", []);
  const applyGlossary = t => glossary().reduce((s, [a, b]) => a ? s.split(a).join(b) : s, t);

  async function create({ words, lang, media, pcm, peaks, dur, title, tags = {} }) {
    const segs = segment(words);
    for (const s of segs) {
      let t = s.text;
      if (store.get("voice") === "1") t = voiceCommands(t, !/[\u0600-\u06ff]/.test(t));
      t = applyGlossary(t);
      if (t !== s.text) setText(s, t);
    }
    const type = media.type.startsWith("video") || /\.(mp4|mov|mkv)$/i.test(media.name || "") ? "video" : "audio";
    const { cover, ...meta } = tags;
    const project = { id: uid(), title, created: Date.now(), updated: Date.now(), folder: "", tags: "", lang, type, media, mediaName: media.name || "recording.wav",
      segments: segs.filter(s => s.text), peaks: peaks || Player.peaksOf(pcm), dur: dur || pcm.length / 16000, pos: 0, marks: [], meta, cover: cover || null };
    open(project);
    await persist();
    return project;
  }
  async function persist() {
    if (!p) return;
    p.updated = Date.now();
    try { await idb("projects", "readwrite", s => s.put(p)); store.set("last", p.id); }
    catch {
      // a very large film may not fit: keep at least the text
      try { await idb("projects", "readwrite", s => s.put({ ...p, media: null })); store.set("last", p.id); toast(L("متن ذخیره شد؛ خود فیلم برای ذخیره بزرگ است", "Text saved; the film is too large to keep")); }
      catch { toast(L("ذخیره نشد؛ حافظه‌ی دستگاه پر است", "Could not save; storage is full")); }
    }
  }
  const save = () => { clearTimeout(saveT); saveT = setTimeout(persist, 700); };
  function open(project) {
    if (p && saveT) { clearTimeout(saveT); persist(); }
    p = project; undo = []; redo = []; now = null;
    Player.load(p); render(); document.body.classList.toggle("has-doc", !!p); if (p && window.appReady && !stayView) go("text"); $$("[data-cur]").forEach(e => e.textContent = p?.title || L("هنوز فایلی باز نیست", "No file open yet")); endSelect(); $("title").value = p?.title || ""; $("title").hidden = !p;
    $("meta").innerHTML = p && (p.meta?.title || p.cover) ? `${p.cover ? `<img alt="" src="${URL.createObjectURL(p.cover)}">` : `<span class=disc>${ic("music")}</span>`}<div><b>${esc(p.meta.title || p.title)}</b><small>${esc([p.meta.artist, p.meta.album, p.meta.year].filter(Boolean).join(" · "))}</small>${p.meta.lyrics ? `<button class="act" id="useLyrics">${L("استفاده از متن ترانه‌ی داخل فایل", "Use the lyrics stored in the file")}</button>` : ""}</div>` : "";
    if ($("useLyrics")) $("useLyrics").onclick = () => {
      const lines = p.meta.lyrics.split(/[\r\n]+/).map(x => x.trim()).filter(Boolean), step = p.dur / (lines.length || 1);
      change(() => p.segments = lines.map((t, i) => { const s = { id: uid(), start: i * step, end: (i + 1) * step, words: [{ t, s: i * step, e: (i + 1) * step }], text: "", para: false, hl: false }; setText(s, t); return s; }));
      toast(L("زمان‌بندی خط‌ها تقریبی است؛ در ویرایشگر زیرنویس تنظیمش کن", "Line timings are approximate; adjust them in the subtitle editor"));
    };
  }
  const snapshot = () => JSON.stringify(p.segments);
  function change(fn) {
    if (!p) return;
    endSelect();
    undo.push(snapshot()); if (undo.length > 100) undo.shift(); redo = [];
    fn(); render(); save();
  }
  function step(from, to) {
    if (!p || !from.length) return toast(L("چیزی برای برگرداندن نیست", "Nothing to undo"));
    to.push(snapshot()); p.segments = JSON.parse(from.pop()); render(); save();
  }
  function render() {
    const out = $("out"), segs = p?.segments || [];
    $("count").textContent = num(segs.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0)) + L(" کلمه", " words");
    if (!segs.length) { out.innerHTML = `<span class="empty">${L("متن اینجا ظاهر می‌شود.<br>میکروفون را بزن یا فایل صوتی و ویدیو اضافه کن.", "Your text appears here.<br>Tap the microphone or add audio or video.")}</span>`; return; }
    const stamps = store.get("stamps", "1") === "1";
    out.innerHTML = segs.map((s, i) => `<div class="seg${s.hl ? " hl" : ""}${s.para ? " para" : ""}" data-i="${i}">
      ${stamps ? `<button class="ts" data-a="play">${mmss(s.start)}</button>` : ""}
      <p class="sx" dir="auto" ${editing ? 'contenteditable="plaintext-only"' : ""}>${editing ? esc(s.text) : s.words.map((w, k) => (k && !w.j ? " " : "") + `<span class="w" data-s="${w.s.toFixed(2)}">${esc(w.t).replace(/\n/g, "<br>")}</span>`).join("")}</p>
      <div class="segtools"><button data-a="hl" title="${L("مهم", "Highlight")}">${ic("star")}</button><button data-a="rep" title="${L("تکرار جمله", "Repeat sentence")}">${ic("repeat")}</button><button data-a="copy" title="${L("کپی", "Copy")}">${ic("copy")}</button><button data-a="story" title="${L("استوری", "Story")}">${ic("image")}</button><button data-a="say" title="${L("خواندن", "Read aloud")}">${ic("volume")}</button><button data-a="del" title="${L("حذف", "Delete")}">${ic("trash")}</button></div></div>`).join("");
    now = null;
  }
  function follow(t) {
    if (!p || editing || live) return;
    let cur = null;
    for (const w of $$("#out .w")) { if (+w.dataset.s <= t + 0.02) cur = w; else break; }
    if (cur === now) return;
    now?.classList.remove("now"); cur?.classList.add("now"); now = cur;
    if (cur && !Player.el.paused) { const o = $("out"), r = cur.getBoundingClientRect(), b = o.getBoundingClientRect(); if (r.top < b.top + 20 || r.bottom > b.bottom - 20) o.scrollBy({ top: r.top - b.top - b.height / 2, behavior: "smooth" }); }
  }
  const text = () => (p?.segments || []).map((s, i) => (i ? (s.para ? "\n\n" : " ") : "") + s.text).join("");
  const words = () => (p?.segments || []).flatMap(s => s.words);
  function say(t, lang) {
    if (!window.speechSynthesis) return toast(L("این مرورگر خواندن متن ندارد", "Speech output is not available"));
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), want = lang || (/[\u0600-\u06ff]/.test(t) ? "fa" : "en");
    u.lang = want;
    const v = speechSynthesis.getVoices();
    u.voice = v.find(x => x.lang.startsWith(want)) || null;
    if (v.length && !u.voice) toast(L("صدای این زبان روی دستگاه تو نصب نیست", "No voice for this language on your device"));
    speechSynthesis.speak(u);
  }
  /* pick a range of sentences: tap the first, then the last */
  let picking = false, range = null;
  function endSelect() { picking = false; range = null; $("selbar")?.remove(); $("rangeBtn")?.classList.remove("on"); $$("#out .seg.sel").forEach(e => e.classList.remove("sel")); }
  function mark(i) {
    range = !range || range[1] !== null ? [i, null] : [Math.min(range[0], i), Math.max(range[0], i)];
    const [a, b] = range;
    $$("#out .seg").forEach(e => { const k = +e.dataset.i; e.classList.toggle("sel", k >= a && k <= (b ?? a)); });
    bar();
  }
  const picked = () => range ? p.segments.slice(range[0], (range[1] ?? range[0]) + 1) : [];
  function bar() {
    let el = $("selbar");
    if (!el) { el = document.createElement("div"); el.id = "selbar"; el.className = "selbar"; $("card").append(el); }
    const s = picked(), a = s[0]?.start, b = s.at(-1)?.end;
    const acts = [["play", "play", L("پخش", "Play")], ["loop", "repeat", L("تکرار", "Loop")], ["copy", "copy", L("کپی", "Copy")], ["srt", "cc", "SRT"], ["audio", "download", L("برش صدا", "Cut sound")], ["story", "image", L("استوری", "Story")]];
    if (p.type === "video") acts.push(["video", "film", L("خروجی فیلم", "Export video")]);
    el.innerHTML = `<div class="sel-head"><b>${s.length ? mmss(a) + " – " + mmss(b) : L("اولین جمله را بزن", "Tap the first sentence")}</b><small>${range && range[1] === null ? L("حالا آخرین جمله را بزن", "now tap the last one") : s.length ? num(s.length) + L(" جمله", " sentences") : ""}</small><button class="ic sm" data-r="x">${ic("x")}</button></div>
      ${s.length ? `<div class="sel-acts">${acts.map(([k, i, n]) => `<button class="act" data-r="${k}">${ic(i)}${n}</button>`).join("")}</div>` : ""}`;
    el.onclick = e => {
      const k = e.target.closest("[data-r]")?.dataset.r; if (!k) return;
      if (k === "x") return endSelect();
      const text = s.map(x => x.text).join(" ");
      if (k === "play" || k === "loop") { if (!p.media) return toast(L("فایلی نیست", "No file")); Player.playRange(a, b, k === "loop"); }
      else if (k === "copy") copyText(text);
      else if (k === "srt") download(new Blob(["\ufeff" + Export.srt(s.map(x => ({ ...x, start: x.start - a, end: x.end - a })))], { type: "application/x-subrip" }), "range.srt");
      else if (k === "story") Studio.story(text, a);
      else if (k === "audio") Exporter.dialog({ file: p.media, start: a, end: b, kind: "audio" });
      else if (k === "video") Exporter.dialog({ file: p.media, start: a, end: b, cues: style => Studio.chunks(p.segments, style.words) });
    };
  }
  function init() {
    $("rangeBtn").onclick = () => {
      if (!p?.segments.length) return toast(L("هنوز متنی نیست", "No text yet"));
      if (picking) return endSelect();
      picking = true; $("rangeBtn").classList.add("on"); bar();
    };
    const out = $("out");
    out.addEventListener("click", e => {
      if (!p) return;
      const row = e.target.closest(".seg"); if (!row) return;
      const s = p.segments[+row.dataset.i], a = e.target.closest("[data-a]")?.dataset.a;
      if (picking) return mark(+row.dataset.i);
      if (a === "play") Player.playFrom(s.start);
      else if (a === "hl") change(() => s.hl = !s.hl);
      else if (a === "rep") Player.repeatSegment(s);
      else if (a === "copy") copyText(s.text);
      else if (a === "story") Studio.story(s.text, s.start);
      else if (a === "say") say(s.text);
      else if (a === "del") change(() => p.segments.splice(+row.dataset.i, 1));
      else if (e.target.classList.contains("w")) {
        if (vocabMode) Learn.addWord(e.target.textContent, s.text);
        else Player.playFrom(+e.target.dataset.s);
      }
    });
    out.addEventListener("focusout", e => {
      if (!editing || !e.target.classList.contains("sx")) return;
      const s = p.segments[+e.target.closest(".seg").dataset.i], t = e.target.innerText.trim();
      if (t === s.text) return;
      undo.push(snapshot()); redo = []; setText(s, t); save();
    });
    $("edit").onclick = () => { if (!p) return toast(L("هنوز متنی نیست", "No text yet")); document.activeElement?.blur(); editing = !editing; $("edit").classList.toggle("on", editing); $("out").classList.toggle("editing", editing); render(); toast(editing ? L("روی متن بزن و ویرایش کن", "Tap the text to edit it") : L("ذخیره شد", "Saved")); };
    $("undo").onclick = () => step(undo, redo); $("redo").onclick = () => step(redo, undo);
    $("vocabMode").onclick = () => { vocabMode = !vocabMode; $("vocabMode").classList.toggle("on", vocabMode); toast(vocabMode ? L("روی هر کلمه بزن تا به دفترچه برود", "Tap a word to add it to your notebook") : L("حالت لغت خاموش شد", "Word mode off")); };
    $("title").onchange = () => { if (p) { p.title = $("title").value; save(); } };
  }
  return { segment, init, create, open, save, persist, render, change, setText, textOf, text, words, follow, say, persianFix, applyGlossary, glossary,
    get project() { return p; }, get segments() { return p?.segments || []; }, clear() { open(null); } };
})();
