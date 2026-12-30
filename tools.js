/* Text tools, library, language list, models, settings, lock, effects. GPL-3.0-or-later. */
"use strict";
const STOP = new Set("و در به از که این آن را با است برای تا هم یک ما من تو او شما آنها ها می نمی شود شد کرد کند های ای بود باشد هست نیست خیلی هر چه یا اما ولی اگر پس روی زیر بعد قبل خود دیگر همه چند باید وقتی مثل الان اینجا the a an and or but of to in on at is are was were be been i you he she it we they this that these those with for from as so if not do does did have has had my your our their there here what which who will would can could just very".split(" "));
const Tools = (() => {
  const tokens = t => (t.toLowerCase().match(/[\p{L}\p{M}\u200c']+/gu) || []);
  function keywords() {
    const f = new Map();
    for (const w of tokens(Doc.text())) if (w.length > 2 && !STOP.has(w)) f.set(w, (f.get(w) || 0) + 1);
    const top = [...f].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 15);
    return { f, top, words: top.map(x => x[0]) };
  }
  // the sentences whose words are most used in the whole text, in their order
  function summary() {
    const { f } = keywords(), s = Doc.segments;
    const n = clamp(Math.round(s.length * 0.25), 1, 10);
    return s.map((x, i) => ({ i, t: x.text, score: tokens(x.text).reduce((a, w) => a + (f.get(w) || 0), 0) / Math.sqrt(tokens(x.text).length + 3) + (x.hl ? 100 : 0) }))
      .sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map(x => x.t).join(" ");
  }
  function stats() {
    const w = Doc.words(), d = Doc.project.dur;
    let speak = 0, pauses = 0, longest = 0;
    w.forEach((x, i) => { speak += x.e - x.s; const gap = i ? x.s - w[i - 1].e : 0; if (gap > 0.6) pauses++; longest = Math.max(longest, gap); });
    return [[L("مدت", "Length"), mmss(d)], [L("تعداد کلمه", "Words"), num(w.length)], [L("سرعت (کلمه در دقیقه)", "Words per minute"), num(Math.round(w.length / Math.max(d, 1) * 60))],
      [L("زمان حرف زدن", "Speaking time"), mmss(speak)], [L("تعداد مکث", "Pauses"), num(pauses)], [L("طولانی‌ترین مکث (ثانیه)", "Longest pause (s)"), num(longest)]];
  }
  function smart() {
    if (!Export.need()) return;
    const k = keywords(), sum = summary();
    const b = sheet(L("ابزارهای هوشمند", "Smart tools"), `<h4>${L("کلمات کلیدی", "Keywords")}</h4><div class="chips">${k.top.map(([w, n]) => `<button class="chip" data-w="${esc(w)}">${esc(w)} <small>${num(n)}</small></button>`).join("") || "—"}</div>
      <h4>${L("خلاصه (جمله‌های مهم)", "Summary (key sentences)")}</h4><p class="box" dir="auto">${esc(sum)}</p><button class="act" id="cs">${L("کپی خلاصه", "Copy summary")}</button>
      <h4>${L("آمار گفتار", "Speech statistics")}</h4><div class="stats">${stats().map(([a, v]) => `<div><b>${v}</b><small>${a}</small></div>`).join("")}</div>`);
    b.querySelector("#cs").onclick = () => copyText(sum);
    $$("[data-w]", b).forEach(x => x.onclick = () => find(x.dataset.w));
  }
  function find(q = "") {
    if (!Export.need()) return;
    const b = sheet(L("جستجو و جایگزینی", "Find and replace"), `<input type="search" id="fq" placeholder="${L("جستجو…", "Find…")}" dir="auto"><div class="row"><input id="fr" placeholder="${L("جایگزین با…", "Replace with…")}" dir="auto"><button class="act" id="fall">${L("جایگزینی همه", "Replace all")}</button></div><div class="list" id="fl"></div>`);
    const run = () => {
      const q = $("fq").value.toLowerCase();
      $("fl").innerHTML = !q ? "" : Doc.segments.map((s, i) => s.text.toLowerCase().includes(q) ? `<button class="item" data-i="${i}"><span class="clip" dir="auto">${esc(s.text)}</span><small>${mmss(s.start)}</small></button>` : "").join("") || `<p class="hint">${L("پیدا نشد", "Not found")}</p>`;
    };
    $("fq").value = q; $("fq").oninput = run; run();
    $("fl").onclick = e => {
      const i = e.target.closest("[data-i]")?.dataset.i; if (i === undefined) return;
      closeSheet(); Player.playFrom(Doc.segments[i].start);
      const row = $$("#out .seg")[i]; row?.scrollIntoView({ block: "center", behavior: "smooth" }); row?.classList.add("flash");
    };
    b.querySelector("#fall").onclick = () => {
      const from = $("fq").value, to = $("fr").value; if (!from) return;
      let n = 0;
      Doc.change(() => Doc.segments.forEach(s => { const parts = s.text.split(from); if (parts.length > 1) { n += parts.length - 1; Doc.setText(s, parts.join(to)); } }));
      toast(num(n) + L(" مورد جایگزین شد", " replaced")); run();
    };
  }
  function fixPersian() {
    if (!Export.need()) return;
    Doc.change(() => Doc.segments.forEach(s => { const t = Doc.applyGlossary(Doc.persianFix(s.text)); if (t !== s.text) Doc.setText(s, t); }));
    toast(L("اصلاح شد (دکمه‌ی برگشت آن را برمی‌گرداند)", "Fixed (use undo to revert)"));
  }
  function glossary() {
    const b = sheet(L("واژه‌نامه‌ی شخصی", "Personal glossary"), `<p class="hint">${L("کلمه‌ای که همیشه اشتباه نوشته می‌شود و شکل درستش را بده.", "Words that are often written wrong, and their correct form.")}</p>
      <div class="row"><input id="ga" placeholder="${L("اشتباه", "Wrong")}" dir="auto"><input id="gb" placeholder="${L("درست", "Right")}" dir="auto"><button class="act primary" id="gadd">+</button></div><div class="list" id="gl"></div>`);
    const show = () => $("gl").innerHTML = Doc.glossary().map(([a, c], i) => `<div class="item"><span dir="auto">${esc(a)} ← ${esc(c)}</span><button class="ic sm" data-i="${i}">${ic("trash")}</button></div>`).join("");
    b.querySelector("#gadd").onclick = () => { const a = $("ga").value.trim(); if (!a) return; store.put("glossary", [...Doc.glossary(), [a, $("gb").value.trim()]]); $("ga").value = $("gb").value = ""; show(); };
    b.querySelector("#gl").onclick = e => { const i = e.target.closest("[data-i]")?.dataset.i; if (i === undefined) return; const g = Doc.glossary(); g.splice(+i, 1); store.put("glossary", g); show(); };
    show();
  }
  async function library() {
    const b = sheet(L("کتابخانه‌ی پروژه‌ها", "Project library"), `<input type="search" id="lq" placeholder="${L("جستجو در عنوان، متن یا برچسب…", "Search title, text or tag…")}" dir="auto"><div class="chips" id="folders"></div><div class="list" id="ll"></div>`, { wide: true });
    let all = (await idb("projects", "readonly", s => s.getAll())).sort((a, c) => c.updated - a.updated), folder = "";
    const show = () => {
      const q = $("lq").value.toLowerCase();
      const fs = [...new Set(all.map(x => x.folder).filter(Boolean))];
      $("folders").innerHTML = fs.length ? [["", L("همه", "All")], ...fs.map(f => [f, f])].map(([v, n]) => `<button class="chip${folder === v ? " on" : ""}" data-f="${esc(v)}">${esc(n)}</button>`).join("") : "";
      $("ll").innerHTML = all.filter(x => (!folder || x.folder === folder) && (!q || (x.title + " " + x.tags + " " + x.folder + " " + x.segments.map(s => s.text).join(" ")).toLowerCase().includes(q))).map(x => `<div class="item" data-id="${x.id}">
        <span class="lead">${ic(x.type === "video" ? "film" : "music")}</span><button class="grow" data-a="open"><span class="clip" dir="auto">${esc(x.title)}</span><small>${new Date(x.updated).toLocaleDateString(UI === "en" ? "en" : "fa-IR")} · ${mmss(x.dur)}${x.folder ? " · " + esc(x.folder) : ""}${x.tags ? " · #" + esc(x.tags) : ""}</small></button>
        <button class="ic sm" data-a="dir" title="${L("پوشه و برچسب", "Folder and tag")}">${ic("folder")}</button><button class="ic sm" data-a="del" title="${L("حذف", "Delete")}">${ic("trash")}</button></div>`).join("") || `<p class="hint">${L("هنوز پروژه‌ای نیست.", "No projects yet.")}</p>`;
    };
    $("lq").oninput = show;
    b.onclick = async e => {
      if (e.target.dataset.f !== undefined) { folder = e.target.dataset.f; return show(); }
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      const x = all.find(v => v.id === e.target.closest("[data-id]").dataset.id);
      if (a === "open") { if (live || working) return toast(L("اول کار فعلی را تمام کن", "Finish the current task first")); Doc.open(x); store.set("last", x.id); closeSheet(); }
      else if (a === "dir") {
        const f = prompt(L("نام پوشه", "Folder name"), x.folder); if (f === null) return;
        const t = prompt(L("برچسب", "Tag"), x.tags); if (t === null) return;
        x.folder = f.trim(); x.tags = t.trim(); if (Doc.project?.id === x.id) Object.assign(Doc.project, { folder: x.folder, tags: x.tags });
        await idb("projects", "readwrite", s => s.put(x)); show();
      } else if (confirm(L("این پروژه حذف شود؟", "Delete this project?"))) {
        await idb("projects", "readwrite", s => s.delete(x.id)); all = all.filter(v => v !== x); if (Doc.project?.id === x.id) Doc.open(null); show();
      }
    };
    show();
  }
  const busyModels = new Map();
  function languages() {
    const b = sheet(L("زبان گفتار", "Speech language"), `<input type="search" id="ls" placeholder="${L("جستجوی زبان…", "Search languages…")}"><p class="hint">${L("روی زبان بزن تا انتخاب شود؛ با دکمه‌ی دانلود، مدلش را برای استفاده‌ی آفلاین نگه دار.", "Tap a language to use it; download its model to keep it offline.")}</p><div class="list" id="ll"></div>`);
    const all = MODELS.flatMap(m => m.langs.map(l => ({ l, m, name: langName(l), own: nativeName(l) }))).sort((a, c) => (c.l === "fa") - (a.l === "fa") || a.name.localeCompare(c.name, UI));
    let have = new Set();
    const show = async () => {
      const cache = await openCache();
      have = new Set(cache ? (await cache.keys()).map(r => decodeURIComponent(r.url.split("/model-cache/")[1])) : []);
      if (!b.isConnected) return;
      const q = $("ls").value.trim().toLowerCase();
      $("ll").innerHTML = all.filter(x => !q || (x.name + " " + x.own + " " + x.l).toLowerCase().includes(q)).map(x => {
        const k = x.m.file, pct = busyModels.get(k);
        return `<div class="item${x.l === chosen ? " on" : ""}"><button class="grow" data-l="${esc(x.l)}"><b>${esc(x.name)}</b><small>${esc(x.own)} · ${num(x.m.mb)} MB${have.has(k) ? " · " + L("دانلود شده", "downloaded") : ""}</small></button>
          ${pct != null ? `<span class="pct">${num(Math.round(pct * 100))}${L("٪", "%")}</span>` : have.has(k) ? `<button class="ic sm ok" data-del="${esc(k)}" title="${L("حذف مدل", "Delete model")}">${ic("trash")}</button>` : `<button class="ic sm" data-get="${esc(k)}" title="${L("دانلود", "Download")}">${ic("download")}</button>`}</div>`;
      }).join("");
    };
    $("ls").oninput = show; show();
    b.onclick = async e => {
      const l = e.target.closest("[data-l]")?.dataset.l, get = e.target.closest("[data-get]")?.dataset.get, del = e.target.closest("[data-del]")?.dataset.del;
      if (l) { setChoice(l); closeSheet(); }
      else if (del) { await (await openCache())?.delete(cacheKey(del)); show(); }
      else if (get) {
        busyModels.set(get, 0); show();
        let last = 0;
        try { await fetchModel(get, MODELS.find(m => m.file === get).mb, (a, t) => { busyModels.set(get, a / t); if (performance.now() - last > 300) { last = performance.now(); show(); } }); toast(L("مدل دانلود شد", "Model downloaded")); }
        catch (err) { toast(err.message); }
        busyModels.delete(get); if (b.isConnected) show();
      }
    };
  }
  async function models() {
    const b = sheet(L("مدل‌های ذخیره‌شده", "Saved models"), `<p class="hint">${L("هر مدل یک بار دانلود می‌شود و بعد آفلاین کار می‌کند.", "Each model downloads once, then works offline.")}</p><div class="list" id="ml"></div><label class="act wide">${L("وارد کردن فایل مدل (tzf.gz)", "Import a model file (tzf.gz)")}<input type="file" id="im" hidden></label>`);
    const show = async () => {
      const cache = await openCache(), keys = cache ? (await cache.keys()).map(r => decodeURIComponent(r.url.split("/model-cache/")[1])) : [];
      $("ml").innerHTML = keys.map(k => { const m = MODELS.find(x => x.file === k); return `<div class="item"><span><b>${esc(m ? m.langs.slice(0, 3).map(langName).join("، ") : k)}</b></span><button class="ic sm" data-del="${esc(k)}">${ic("trash")}</button></div>`; }).join("") || `<p class="hint">${L("هنوز مدلی ذخیره نشده.", "No models saved yet.")}</p>`;
    };
    b.onclick = async e => { const k = e.target.closest("[data-del]")?.dataset.del; if (k) { await (await openCache())?.delete(cacheKey(k)); show(); } };
    $("im").onchange = async () => {
      const f = $("im").files[0]; if (!f) return;
      const M = MODELS.find(m => f.name.startsWith(m.file));
      if (!M) return toast(L("نام فایل باید مثل fa.tzf.gz باشد", "The file name should look like fa.tzf.gz"));
      try { await gunzip(await f.arrayBuffer()); await (await openCache()).put(cacheKey(M.file), new Response(f)); toast(L("مدل اضافه شد", "Model added")); show(); }
      catch { toast(L("فایل خراب است یا ذخیره نشد", "Bad file, or it could not be saved")); }
    };
    show();
  }
  const hash = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("avanevis:" + s)))].map(x => x.toString(16).padStart(2, "0")).join("");
  function lock() {
    const want = store.get("pin"); if (!want) return;
    const el = document.createElement("div"); el.className = "lock";
    el.innerHTML = `<form><div class="logo">${ic("mic")}</div><h3>${L("رمز را وارد کن", "Enter your passcode")}</h3><input type="password" inputmode="numeric" autocomplete="off"><button class="act primary">${L("ورود", "Unlock")}</button></form>`;
    document.body.append(el); $("app").inert = true;
    el.querySelector("form").onsubmit = async e => { e.preventDefault(); const i = el.querySelector("input"); if (await hash(i.value) === want) { el.remove(); $("app").inert = false; } else { i.value = ""; toast(L("رمز درست نیست", "Wrong passcode")); } };
    el.querySelector("input").focus();
  }
  function theme() {
    const r = document.documentElement;
    r.dataset.theme = store.get("theme", "light");
    r.dataset.accent = store.get("accent", "rose");
    document.querySelector('meta[name="theme-color"]').content = r.dataset.theme === "light" ? "#f4f5f8" : "#0a0c11";
    Player.el && Player.draw();
  }
  function settings() {
    const chk = (id, key, def, label) => `<label class="opt"><input type="checkbox" id="${id}" ${store.get(key, def) === "1" ? "checked" : ""}>${label}</label>`;
    const b = sheet(L("تنظیمات", "Settings"), `<h4>${L("پوسته‌ی رنگی", "Colour theme")}</h4><div class="chips">${[["rose", L("زرشکی", "Crimson")], ["violet", L("بنفش", "Violet")], ["neon", L("زمردی", "Emerald")], ["gold", L("طلایی", "Gold")], ["ocean", L("آبی", "Ocean")]].map(([k, n]) => `<button class="chip${store.get("accent", "rose") === k ? " on" : ""}" data-ac="${k}">${n}</button>`).join("")}</div>
      <h4>${L("زبان برنامه", "App language")}</h4><div class="chips"><button class="chip${UI === "fa" ? " on" : ""}" data-ui="fa">فارسی</button><button class="chip${UI === "en" ? " on" : ""}" data-ui="en">English</button></div>
      ${chk("o1", "stamps", "1", L("نمایش زمان کنار جمله‌ها", "Show time beside sentences"))}${chk("o2", "voice", "0", L("فرمان صوتی: «نقطه»، «ویرگول»، «علامت سوال»، «خط بعد»", "Voice commands: period, comma, question mark, new line"))}${chk("o3", "fx", "1", L("جشن پایان کار", "Confetti when done"))}
      <h4>${L("قفل برنامه", "App lock")}</h4><div class="row"><input id="pin" type="password" inputmode="numeric" placeholder="${L("رمز جدید (حداقل ۴ رقم)", "New passcode (4+ digits)")}"><button class="act" id="pset">${L("ثبت", "Set")}</button><button class="act danger" id="poff">${L("برداشتن", "Remove")}</button></div>
      <p class="hint">${L("این قفل فقط صفحه را می‌پوشاند و اطلاعات را رمزنگاری نمی‌کند.", "The lock only hides the screen; it does not encrypt your data.")}</p>
      <h4>${L("پشتیبان‌گیری", "Backup")}</h4><div class="row"><button class="act" id="bk">${L("دریافت پشتیبان", "Download backup")}</button><label class="act">${L("بازیابی", "Restore")}<input type="file" id="rs" accept=".json" hidden></label></div>
      <p class="hint">${L("متن‌ها و تنظیمات ذخیره می‌شوند؛ فایل‌های صدا و ویدیو داخل پشتیبان نیستند.", "Texts and settings are included; audio and video files are not.")}</p>`);
    b.onclick = e => {
      if (e.target.dataset.ac) { store.set("accent", e.target.dataset.ac); theme(); $$("[data-ac]", b).forEach(x => x.classList.toggle("on", x === e.target)); }
      if (e.target.dataset.ui) { store.set("ui", e.target.dataset.ui); location.reload(); }
    };
    for (const [id, key] of [["o1", "stamps"], ["o2", "voice"], ["o3", "fx"]]) $(id).onchange = () => { store.set(key, $(id).checked ? "1" : "0"); Doc.render(); };
    $("pset").onclick = async () => { if ($("pin").value.length < 4) return toast(L("حداقل ۴ رقم", "At least 4 digits")); store.set("pin", await hash($("pin").value)); $("pin").value = ""; toast(L("قفل فعال شد", "Lock enabled")); };
    $("poff").onclick = () => { store.set("pin", ""); toast(L("قفل برداشته شد", "Lock removed")); };
    $("bk").onclick = Export.backup;
    $("rs").onchange = () => $("rs").files[0] && Export.restore($("rs").files[0]);
  }
  return { keywords, summary, smart, find, fixPersian, glossary, library, languages, models, settings, lock, theme };
})();
function celebrate() {
  if (store.get("fx", "1") !== "1" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 70; i++) {
    const s = document.createElement("i"); s.className = "confetti";
    s.style.cssText = `left:${Math.random() * 100}vw;background:hsl(${Math.random() * 360},90%,65%);animation-delay:${Math.random() * .5}s;--dx:${(Math.random() - .5) * 200}px`;
    document.body.append(s); setTimeout(() => s.remove(), 3500);
  }
}
