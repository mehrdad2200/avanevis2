/* Exports: txt, SRT, VTT, Word, PDF, Telegram, backup. GPL-3.0-or-later. */
"use strict";
const Export = (() => {
  const need = () => { if (!Doc.segments.length) { toast(L("هنوز متنی نیست", "No text yet")); return false; } return true; };
  const fname = ext => `${(Doc.project?.title || "avanevis").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60)}.${ext}`;
  const time = (s, sep) => new Date(Math.round(Math.max(0, s) * 1000)).toISOString().slice(11, 23).replace(".", sep);
  const srt = segs => segs.map((s, i) => `${i + 1}\n${time(s.start, ",")} --> ${time(s.end, ",")}\n${s.text}\n`).join("\n");
  const vtt = segs => "WEBVTT\n\n" + segs.map(s => `${time(s.start, ".")} --> ${time(s.end, ".")}\n${s.text}\n`).join("\n");
  const plain = () => (Doc.text());

  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    const le = (...v) => { const out = []; for (const [n, x] of v) for (let i = 0; i < n; i++) out.push((x >>> (8 * i)) & 255); return new Uint8Array(out); };
    for (const [name, content] of files) {
      const n = enc.encode(name), d = enc.encode(content), c = crc(d);
      const head = le([4, 0x04034b50], [2, 20], [2, 0x800], [2, 0], [4, 0], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]);
      parts.push(head, n, d);
      dir.push(le([4, 0x02014b50], [2, 20], [2, 20], [2, 0x800], [2, 0], [4, 0], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, off]), n);
      off += head.length + n.length + d.length;
    }
    const size = dir.reduce((a, b) => a + b.length, 0);
    return new Blob([...parts, ...dir, le([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, off], [2, 0])], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }
  function docx() {
    const x = s => esc(s).replace(/[\x00-\x08\x0b-\x1f]/g, "");
    const par = (t, big) => { const rtl = /[\u0590-\u08ff]/.test(t); return `<w:p><w:pPr>${rtl ? "<w:bidi/>" : ""}<w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Vazirmatn" w:hAnsi="Vazirmatn" w:cs="Vazirmatn"/>${big ? '<w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/>' : '<w:sz w:val="24"/><w:szCs w:val="24"/>'}${rtl ? "<w:rtl/>" : ""}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`; };
    const body = par(Doc.project.title, true) + plain().split(/\n+/).map(t => par(t)).join("");
    return zip([
      ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ["word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`],
    ]);
  }
  // PDF pages are drawn on a canvas, so Persian is shaped by the browser and uses Vazirmatn
  async function pdf() {
    await document.fonts.load("400 26px Vazirmatn");
    const W = 1240, H = 1754, M = 110, pages = [];
    let c, g, y;
    const page = () => { c = document.createElement("canvas"); c.width = W; c.height = H; g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#16132b"; pages.push(c); y = M; };
    page();
    const write = (t, size, weight) => {
      const rtl = /[\u0590-\u08ff]/.test(t);
      g.font = `${weight} ${size}px Vazirmatn`; g.direction = rtl ? "rtl" : "ltr"; g.textAlign = rtl ? "right" : "left";
      for (const line of Studio.wrap(g, t, W - 2 * M)) {
        if (y + size * 1.9 > H - M) { const s = [g.font, g.direction, g.textAlign]; page(); [g.font, g.direction, g.textAlign] = s; }
        y += size * 1.9; g.fillText(line, rtl ? W - M : M, y);
      }
      y += size * 0.6;
    };
    write(Doc.project.title, 38, 800);
    plain().split(/\n+/).forEach(t => write(t, 26, 400));
    const imgs = await Promise.all(pages.map(async c => new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", 0.92))).arrayBuffer())));
    const enc = new TextEncoder(), out = [], offs = []; let len = 0;
    const add = d => { const b = typeof d === "string" ? enc.encode(d) : d; out.push(b); len += b.length; };
    const obj = (id, dict, stream) => { offs[id] = len; add(`${id} 0 obj\n${dict}\n`); if (stream) { add("stream\n"); add(stream); add("\nendstream\n"); } add("endobj\n"); };
    add("%PDF-1.4\n");
    obj(1, "<</Type/Catalog/Pages 2 0 R>>");
    obj(2, `<</Type/Pages/Count ${imgs.length}/Kids[${imgs.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`);
    imgs.forEach((img, i) => {
      const n = 3 + i * 3, draw = "q 595 0 0 842 0 0 cm /I Do Q";
      obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
      obj(n + 1, `<</Length ${draw.length}>>`, draw);
      obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>`, img);
    });
    const count = 3 + imgs.length * 3, start = len;
    add(`xref\n0 ${count}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
    return new Blob(out, { type: "application/pdf" });
  }
  function telegramPost() {
    const sig = store.get("signature", "🆔 @favme");
    const { words: kw } = Tools.keywords();
    const tags = kw.slice(0, 4).map(w => "#" + w.replace(/[\s\u200c]+/g, "_")).join(" ");
    const b = sheet(L("پست تلگرامی", "Telegram post"), `<textarea id="post" rows="10" dir="auto"></textarea>
      <label>${L("امضای کانال", "Channel signature")}<input id="sig" dir="auto"></label>
      <div class="row"><button class="act primary" id="pc">${L("کپی پست", "Copy post")}</button><button class="act" id="ps">${L("ارسال در تلگرام", "Send to Telegram")}</button></div>`);
    const meta = Doc.project.meta || {};
    const build = s => `${meta.title ? `🎵 ${meta.title}${meta.artist ? " — " + meta.artist : ""}` : "🎙 " + Doc.project.title}\n\n${plain()}\n\n${tags}\n${s}`;
    $("sig").value = sig; $("post").value = build(sig);
    $("sig").onchange = () => { store.set("signature", $("sig").value); $("post").value = build($("sig").value); };
    b.querySelector("#pc").onclick = () => copyText($("post").value);
    b.querySelector("#ps").onclick = () => send($("post").value);
  }
  function send(t) {
    if (t.length > 3500) { copyText(t); toast(L("متن بلند است؛ کپی شد، در تلگرام بچسبان", "Long text: copied, paste it in Telegram")); window.open("https://t.me/", "_blank", "noopener"); return; }
    window.open("https://t.me/share/url?url=" + encodeURIComponent("https://t.me/favme") + "&text=" + encodeURIComponent(t), "_blank", "noopener");
  }
  const KEYS = ["choice", "theme", "accent", "ui", "fs", "stamps", "voice", "glossary", "vocab", "signature", "substyle", "story", "rate"];
  async function backup() {
    const all = await idb("projects", "readonly", s => s.getAll());
    const data = { app: "avanevis", version: 2, at: Date.now(), settings: Object.fromEntries(KEYS.map(k => [k, store.get(k)]).filter(x => x[1] !== null)),
      projects: all.map(({ media, cover, ...x }) => x) };
    download(new Blob([JSON.stringify(data)], { type: "application/json" }), `avanevis-backup-${stamp()}.json`);
  }
  async function restore(file) {
    try {
      const d = JSON.parse(await file.text());
      if (d.app !== "avanevis") throw new Error();
      for (const [k, v] of Object.entries(d.settings || {})) if (KEYS.includes(k)) store.set(k, v);
      for (const x of d.projects || []) {
        const old = await idb("projects", "readonly", s => s.get(x.id));
        await idb("projects", "readwrite", s => s.put({ ...x, media: old?.media || null, cover: old?.cover || null }));
      }
      toast(L("بازیابی شد", "Restored")); setTimeout(() => location.reload(), 900);
    } catch { toast(L("این فایل پشتیبان معتبر نیست", "Not a valid backup file")); }
  }
  function menu() {
    const items = [["txt", L("فایل متنی", "Text file")], ["docx", "Word"], ["pdf", "PDF"], ["srt", "SRT"], ["vtt", "VTT"], ["post", L("پست تلگرامی", "Telegram post")], ["tg", L("ارسال به تلگرام", "Send to Telegram")],
      ["quote", L("تصویر نقل‌قول", "Quote image")], ["audio", L("ذخیره‌ی فایل صدا / ویدیو", "Save audio / video file")]];
    const b = sheet(L("خروجی گرفتن", "Export"), `<div class="tiles">${items.map(([k, n]) => `<button class="act" data-k="${k}">${ic({ txt: "text", docx: "text", pdf: "book", srt: "cc", vtt: "cc", post: "tg", tg: "tg", quote: "image", audio: "download" }[k])}<span>${n}</span></button>`).join("")}</div>`);
    b.onclick = async e => {
      const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return;
      if (k === "audio") return Doc.project?.media ? download(Doc.project.media, Doc.project.mediaName) : toast(L("فایلی نیست", "No file"));
      if (!need()) return;
      if (k === "txt") download(new Blob(["\ufeff" + plain()], { type: "text/plain;charset=utf-8" }), fname("txt"));
      else if (k === "docx") download(docx(), fname("docx"));
      else if (k === "pdf") { toast(L("در حال ساخت PDF…", "Building the PDF…")); download(await pdf(), fname("pdf")); }
      else if (k === "srt") download(new Blob(["\ufeff" + srt(Doc.segments)], { type: "application/x-subrip" }), fname("srt"));
      else if (k === "vtt") download(new Blob([vtt(Doc.segments)], { type: "text/vtt" }), fname("vtt"));
      else if (k === "post") telegramPost();
      else if (k === "tg") send(plain());
      else if (k === "quote") Studio.story((Doc.segments.find(s => s.hl) || Doc.segments[0]).text, 0, "square");
    };
  }
  return { menu, srt, vtt, backup, restore, need, docx, pdf };
})();
