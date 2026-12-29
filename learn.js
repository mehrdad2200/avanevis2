/* English learning: pronunciation practice, listening gaps, word notebook with flashcards. GPL-3.0-or-later. */
"use strict";
const Learn = (() => {
  const vocab = () => store.json("vocab", []);
  const clean = w => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  function addWord(word, sentence) {
    const w = clean(word); if (!w) return;
    const v = vocab();
    if (v.some(x => x.w === w)) return toast(L("قبلاً اضافه شده: ", "Already saved: ") + w);
    const m = prompt(L(`معنی «${w}» (اختیاری)`, `Meaning of “${w}” (optional)`), ""); if (m === null) return;
    v.unshift({ w, s: sentence, m, box: 1, due: 0 }); store.put("vocab", v); toast(L("اضافه شد: ", "Added: ") + w);
  }
  // which words of the target were heard, in order (longest common subsequence)
  function compare(target, heard) {
    const a = target.split(/\s+/).filter(clean), b = heard.split(/\s+/).map(clean).filter(Boolean);
    const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) d[i][j] = clean(a[i]) === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
    const ok = a.map(() => false);
    for (let i = 0, j = 0; i < a.length && j < b.length;) { if (clean(a[i]) === b[j]) { ok[i] = true; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
    return { words: a.map((w, i) => ({ w, ok: ok[i] })), score: a.length ? Math.round(100 * ok.filter(Boolean).length / a.length) : 0 };
  }
  function pronounce() {
    const english = Doc.segments.map(s => s.text).filter(t => /[a-z]/i.test(t));
    const samples = english.length ? english : ["The weather is very nice today.", "Could you please help me with this?", "I would like a cup of coffee.", "She has been learning English for two years.", "What time does the next train leave?"];
    let i = 0, mic = null, parts = [];
    const b = sheet(L("تمرین تلفظ", "Pronunciation practice"), `<textarea id="pt" rows="3" dir="ltr"></textarea><div class="row"><button class="act" id="phear">${ic("volume")}${L("گوش بده", "Listen")}</button><button class="act primary" id="prec">${ic("mic")}${L("بخوان", "Read it")}</button><button class="act" id="pnext">${L("جمله‌ی بعد", "Next")}</button></div><div id="pres" class="box" dir="ltr"></div><p class="hint">${L("کلمه‌ی قرمز یعنی موتور آن را نشنیده؛ امتیاز تقریبی است.", "Red words were not recognized; the score is approximate.")}</p>`, { onClose: () => { mic?.close(); mic = null; } });
    const show = () => { $("pt").value = samples[i % samples.length]; $("pres").innerHTML = ""; };
    show();
    $("pnext").onclick = () => { i++; show(); };
    $("phear").onclick = () => Doc.say($("pt").value, "en");
    $("prec").onclick = async () => {
      if (!mic) {
        if (live || working || !ready) return toast(L("موتور مشغول است", "The engine is busy"));
        speechSynthesis?.cancel(); Player.stop(); parts = [];
        try { mic = await openMic(x => parts.push(x)); } catch (e) { return toast(micError(e)); }
        $("prec").innerHTML = ic("stop") + L("تمام شد", "Done");
      } else {
        mic.close(); mic = null; $("prec").disabled = true; $("pres").textContent = "…"; setBusy(true);
        try {
          const r = compare($("pt").value, Doc.textOf((await transcribePcm(concat(parts), "en", "English")).words.filter(w => !/^\n+$/.test(w.text)).map(w => ({ t: w.text, j: w.join }))));
          $("pres").innerHTML = `<b class="score">${r.score}%</b> ` + r.words.map(x => `<span class="${x.ok ? "good" : "bad"}">${esc(x.w)}</span>`).join(" ");
          if (r.score >= 90) celebrate();
        } catch (e) { $("pres").textContent = e.message; }
        setBusy(false); $("dl").hidden = true;
        if ($("prec")) { $("prec").disabled = false; $("prec").innerHTML = ic("mic") + L("دوباره بخوان", "Try again"); }
      }
    };
  }
  function cloze() {
    const pool = Doc.segments.filter(s => s.words.filter(w => clean(w.t).length > 2).length && s.words.length > 3);
    if (!pool.length) return toast(L("اول یک فایل صوتی با چند جمله باز کن", "Open audio with a few sentences first"));
    let i = 0, right = 0, total = 0, answer = "";
    const b = sheet(L("تمرین شنیداری", "Listening practice"), `<p id="cq" class="box" dir="auto"></p><div class="row"><button class="act" id="cplay">${ic("volume")}${L("پخش جمله", "Play")}</button><input id="ca" dir="auto" autocomplete="off" autocapitalize="off" placeholder="${L("کلمه‌ی جا افتاده", "Missing word")}"><button class="act primary" id="cok">${L("بررسی", "Check")}</button></div><p id="cr"></p>`, { onClose: () => { Player.stop(); $("out").classList.remove("blur"); } });
    $("out").classList.add("blur");
    let seg, stopAt;
    const next = () => {
      seg = pool[i++ % pool.length];
      const c = seg.words.map((w, k) => [clean(w.t), k]).filter(x => x[0].length > 2), [w, k] = c[Math.floor(Math.random() * c.length)];
      answer = w; $("cq").textContent = seg.words.map((x, n) => n === k ? "_____" : x.t).join(" "); $("ca").value = "";
    };
    next();
    b.querySelector("#cplay").onclick = () => { if (!Doc.project.media) return Doc.say(seg.text); clearInterval(stopAt); Player.playFrom(seg.start); stopAt = setInterval(() => { if (Player.el.currentTime >= seg.end || Player.el.paused) { Player.stop(); clearInterval(stopAt); } }, 80); };
    const check = () => { if (!$("ca").value.trim()) return; total++; const ok = clean($("ca").value.trim()) === answer; right += ok; $("cr").innerHTML = (ok ? ic("check") : ic("x") + esc(answer) + " · ") + `${num(right)} / ${num(total)}`; next(); };
    b.querySelector("#cok").onclick = check;
    $("ca").onkeydown = e => { if (e.key === "Enter") check(); };
  }
  function notebook() {
    const b = sheet(L("دفترچه‌ی لغت", "Word notebook"), `<div class="row"><button class="act primary" id="fc">${ic("cards")}${L("مرور فلش‌کارت", "Flashcards")}</button></div><div id="fcard"></div><div class="list" id="vl"></div><p class="hint">${L("برای اضافه کردن: دکمه‌ی «افزودن لغت» بالای متن را روشن کن و روی کلمه بزن.", "To add words: turn on “Add words” above the text and tap a word.")}</p>`);
    const list = () => $("vl").innerHTML = vocab().map((x, i) => `<div class="item"><span class="grow" dir="auto"><b>${esc(x.w)}</b> ${esc(x.m)}<small class="clip">${esc(x.s)}</small></span><button class="ic sm" data-say="${i}">${ic("volume")}</button><a class="ic sm" target="_blank" rel="noopener" href="https://translate.google.com/?sl=auto&tl=fa&text=${encodeURIComponent(x.w)}">${ic("globe")}</a><button class="ic sm" data-del="${i}">${ic("trash")}</button></div>`).join("") || `<p class="hint">${L("هنوز لغتی نیست.", "No words yet.")}</p>`;
    let cur = null;
    // Leitner boxes: a known word comes back after 1, 3, 7, 14, 30 days
    const card = () => {
      const due = vocab().filter(x => x.due <= Date.now());
      cur = due[0];
      $("fcard").innerHTML = cur ? `<div class="flash-card" data-flip><b>${esc(cur.w)}</b><div hidden><p>${esc(cur.m) || "—"}</p><small dir="auto">${esc(cur.s)}</small></div></div><div class="row"><button class="act" data-know="0">${L("بلد نبودم", "Again")}</button><button class="act primary" data-know="1">${L("بلد بودم", "I knew it")}</button></div>` : `<p class="box">${L("برای امروز تمام شد", "All done for today")}</p>`;
    };
    b.onclick = e => {
      const t = e.target.closest("[data-flip],[data-know],[data-say],[data-del]"); if (e.target.closest("#fc")) return card();
      if (!t) return;
      const v = vocab();
      if (t.hasAttribute("data-flip")) t.querySelector("div").hidden = false;
      else if (t.dataset.say) Doc.say(v[+t.dataset.say].w);
      else if (t.dataset.del) { v.splice(+t.dataset.del, 1); store.put("vocab", v); list(); }
      else { const x = v.find(y => y.w === cur.w); x.box = t.dataset.know === "1" ? Math.min(6, x.box + 1) : 1; x.due = t.dataset.know === "1" ? Date.now() + [0, 0, 1, 3, 7, 14, 30][x.box] * 864e5 : Date.now() + 1000; v.splice(v.indexOf(x), 1); v.push(x); store.put("vocab", v); card(); list(); }
    };
    list();
  }
  function menu() {
    const b = sheet(L("یادگیری انگلیسی", "Learn English"), `<div class="tiles"><button class="act" data-k="p">${ic("mic")}${L("تمرین تلفظ", "Pronunciation")}</button><button class="act" data-k="c">${ic("ear")}${L("تمرین شنیداری", "Listening gaps")}</button><button class="act" data-k="n">${ic("book")}${L("دفترچه‌ی لغت", "Word notebook")}</button></div>`);
    b.onclick = e => ({ p: pronounce, c: cloze, n: notebook })[e.target.closest("[data-k]")?.dataset.k]?.();
  }
  return { menu, addWord, compare, pronounce, cloze, notebook };
})();
