/* MP3 tags: ID3v2.2 / 2.3 / 2.4 and ID3v1. GPL-3.0-or-later. */
"use strict";
async function readTags(file) {
  const out = {};
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head[0] === 73 && head[1] === 68 && head[2] === 51) {
      const ver = head[3], syn = a => (a[0] << 21) | (a[1] << 14) | (a[2] << 7) | a[3];
      const size = syn(head.subarray(6, 10));
      let b = new Uint8Array(await file.slice(10, 10 + size).arrayBuffer());
      const unsync = a => { const r = []; for (let i = 0; i < a.length; i++) { r.push(a[i]); if (a[i] === 255 && a[i + 1] === 0) i++; } return new Uint8Array(r); };
      if (ver < 4 && head[5] & 128) b = unsync(b);
      let p = 0;
      if (head[5] & 64 && ver > 2) p = ver === 4 ? syn(b) : (((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) + 4);
      const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
      while (p + hdr <= b.length && b[p]) {
        const id = String.fromCharCode(...b.subarray(p, p + idLen));
        const n = ver === 2 ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5] : ver === 4 ? syn(b.subarray(p + 4, p + 8)) : ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0;
        if (!n || p + hdr + n > b.length) break;
        let d = b.subarray(p + hdr, p + hdr + n);
        if (ver === 4 && b[p + 9] & 2) d = unsync(d);
        if (ver === 4 && b[p + 9] & 1) d = d.subarray(4);
        frame(out, id, d);
        p += hdr + n;
      }
    }
    if (file.size > 128) {
      const t = new Uint8Array(await file.slice(file.size - 128).arrayBuffer());
      if (t[0] === 84 && t[1] === 65 && t[2] === 71) {
        const s = (a, z) => text(0, t.subarray(a, z));
        out.title ||= s(3, 33); out.artist ||= s(33, 63); out.album ||= s(63, 93); out.year ||= s(93, 97);
      }
    }
  } catch (e) { console.warn("tags:", e); }
  return out;
}
function text(enc, d) {
  let label = ["iso-8859-1", "utf-16", "utf-16be", "utf-8"][enc] || "utf-8";
  if (enc === 0 && d.some(c => c > 127)) {
    // many Persian files mark UTF-8 or Windows-1256 text as Latin-1
    try { return new TextDecoder("utf-8", { fatal: true }).decode(d).replace(/\0+/g, " ").trim(); } catch {}
    const s = new TextDecoder("windows-1256").decode(d);
    if (/[\u0600-\u06ff]{2}/.test(s)) label = "windows-1256";
  }
  return new TextDecoder(label).decode(d).replace(/\0+$/g, "").replace(/\0/g, " / ").trim();
}
function zeroEnd(d, p, wide) {
  if (!wide) { while (p < d.length && d[p]) p++; return [p, p + 1]; }
  while (p + 1 < d.length && (d[p] || d[p + 1])) p += 2;
  return [p, p + 2];
}
function frame(out, id, d) {
  const key = { TIT2: "title", TT2: "title", TPE1: "artist", TP1: "artist", TALB: "album", TAL: "album", TDRC: "year", TYER: "year", TYE: "year", TCON: "genre", TCO: "genre" }[id];
  const enc = d[0];
  if (key) out[key] = text(enc, d.subarray(1));
  else if (id === "APIC" || id === "PIC") {
    let p = 1, mime;
    if (id === "PIC") { mime = String.fromCharCode(...d.subarray(1, 4)).toLowerCase() === "png" ? "image/png" : "image/jpeg"; p = 4; }
    else { const [e, n] = zeroEnd(d, p, false); mime = String.fromCharCode(...d.subarray(p, e)) || "image/jpeg"; p = n; }
    p++;
    p = zeroEnd(d, p, enc === 1 || enc === 2)[1];
    out.cover = new Blob([d.slice(p)], { type: mime.includes("/") ? mime : "image/" + mime });
  } else if (id === "USLT" || id === "ULT") {
    const [, n] = zeroEnd(d, 4, enc === 1 || enc === 2);
    out.lyrics = text(enc, d.subarray(n));
  }
}
