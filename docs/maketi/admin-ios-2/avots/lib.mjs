/* Komponentes HTML maketiem. Viena komponente = viena funkcija = viena klase sistēmā. */
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/(\d) (?=(\d{3}(?!\d)|€|\$|%|km\b|h\b|min\b|cm3|kW|kg|dien|zīm))/g, "$1\u00a0");
const P = {
  atpakal: "M15 5l-7 7 7 7", majas: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  rezgis: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", meklet: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L20 20",
  plus: "M12 5v14M5 12h14", vairak: "M5 12h.01M12 12h.01M19 12h.01", kartot: "M8 5v14M8 5L5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3",
  filtrs: "M4 7h16M7 12h10M10 17h4", auto: "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2", kopet: "M9 9h10v11H9zM5 15V4h10",
  skenet: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16", pdf: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6", sutit: "M20 4L10 14M20 4l-6 16-4-6-6-4z",
  kamera: "M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", saruna: "M4 5h16v11H10l-4 4v-4H4z", kaste: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  talrunis: "M6 4h3l2 5-2 1.5a11 11 0 0 0 4.500 4.500L15 13l5 2v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z", zvans: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4", saite: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1", labot: "M4 20h4L19 9l-4-4L4 16z",
  karte: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", attels: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4", drukat: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",
};
export const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"${n === "vairak" ? ' stroke-width="3" style="stroke-width:3"' : ""}><path d="${P[n] ?? (() => { throw Error("nav ikonas " + n); })()}"/></svg>`;
export const dot = (c) => `<span class="d ${c === "off" ? "" : c}" aria-hidden="true"></span>`;

/* Rinda: R("Nosaukums", {s:"apakšteksts", v:"vērtība", d:"ok", to:"lapa", sh:"lapa-no-apakšas", say:"paziņojums"}) */
export function R(t, o = {}) {
  if (/^(Dzēst|Nodzēst) /.test(t) && o.say) o = { ...o, say: "Vispirms jautā, tad dzēš" };
  const vin = /^[A-Z0-9]{17}$/.test(o.v ?? ""), nw = String(o.v ?? "").length <= 16;
  const inner = (o.d && !o.th ? dot(o.d) : "") + (o.ic ? `<span class="ic">${ic(o.ic)}</span>` : "") + (o.th ? `<span class="th">${ic(o.th)}</span>` : "") +
    `<span class="m">${o.b ? `<b>${esc(t)}</b>` : esc(t)}${o.s ? `<i>${o.d && o.th ? dot(o.d) : ""}${esc(o.s)}</i>` : ""}</span>` +
    (o.v != null ? `<span class="v num${o.k ? " k" : ""}${vin ? " vin" : nw ? " nw" : ""}">${o.vd ? dot(o.vd) : ""}${esc(o.v)}</span>` : "") +
    (o.sw != null ? `<span class="sw"><input type="checkbox" role="switch" aria-label="${esc(t)}"${o.sw ? " checked" : ""}><span></span></span>` : "") +
    (o.ck ? `<span class="ck"></span>` : "") + ((o.to || o.sh || o.ext) && !o.nochv ? `<span class="chv"></span>` : "");
  const c = `r${o.act ? " act" : ""}`;
  if (o.to) return `<a class="${c}" href="${o.to.includes(".html") ? o.to : "#" + o.to}">${inner}</a>`;
  if (o.sh) return `<button type="button" class="${c}" data-open="${o.sh}">${inner}</button>`;
  if (o.say || o.ext) return `<button type="button" class="${c}" data-toast="${esc(o.say ?? "Atver jaunā cilnē")}">${inner}</button>`;
  if (o.pick) return `<button type="button" class="${c}" data-pick>${inner}</button>`;
  if (o.dis) return `<div class="r dis">${inner}</div>`;
  return `<div class="${c}">${inner}</div>`;
}
/* Formas lauks */
export function F(l, v = "", o = {}) {
  const inp = o.sel ? `<select aria-label="${esc(l)}">${o.sel.map((x) => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`
    : `<input aria-label="${esc(l)}" type="${o.type ?? "text"}" value="${esc(v)}" placeholder="${esc(o.ph ?? "Nav")}"${o.mode ? ` inputmode="${o.mode}"` : ""} autocomplete="off">`;
  return `<label class="r"><span class="fl">${esc(l)}</span>${inp}</label>`;
}
export const TA = (l, v = "", ph = "Raksti šeit") => `<label class="r tx"><span class="fl">${esc(l)}</span><textarea class="ta" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`;
/* Grupa: G("Virsraksts", [rindas], "piezīme", "skaits") */
export const G = (h, rows, foot, right) => (h || right ? `<h3 class="gh"><span>${esc(h ?? "")}</span>${right ? `<span class="num">${esc(right)}</span>` : ""}</h3>` : "") + `<div class="g">${rows.flat().filter(Boolean).join("")}</div>` + (foot ? `<p class="fn">${esc(foot)}</p>` : "");
/* Segmenti: ["Dati","dati"] ar paneļiem vai saitēm */
export const Seg = (items, on = 0, group) => `<div class="seg" role="tablist"${group ? "" : ""} data-aria-tabs>${items.map((x, i) => `<button type="button" role="tab" aria-selected="${i === on}"${group ? ` data-pane="${group}:${i}"` : ""}>${esc(x)}</button>`).join("")}</div>`;
export const SegL = (items) => `<nav class="seg" aria-label="Darba zona">${items.map(([l, h, on]) => `<a href="${h}"${on ? ' aria-current="page"' : ""}>${esc(l)}</a>`).join("")}</nav>`;
export const Panes = (group, list, on = 0) => list.map((h, i) => `<div data-panes="${group}" data-id="${i}"${i === on ? "" : " hidden"}>${h}</div>`).join("");
export const Srch = (ph) => `<label class="srch">${ic("meklet")}<input type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off"></label>`;
export const Chips = (l, on = 0) => `<div class="chips" role="group" aria-label="Filtrs">${l.map((x, i) => `<button type="button" aria-pressed="${i === on}">${esc(x)}</button>`).join("")}</div>`;
export const Btn = (t, o = {}) => {
  const c = `btn${o.sec ? " sec" : ""}`;
  return o.to ? `<a class="${c}" href="${o.to.includes(".html") ? o.to : "#" + o.to}">${esc(t)}</a>` : `<button type="button" class="${c}"${o.sh ? ` data-open="${o.sh}"` : o.dis ? " disabled" : ` data-toast="${esc(o.say ?? "Gatavs")}"`}>${esc(t)}</button>`;
};
export const BW = (...b) => `<div class="bw">${b.join("")}</div>`;
export const Note = (t) => `<p class="nt" role="status">${esc(t)}</p>`;
export const Empty = (icon, t, p, btn) => `<div class="em">${ic(icon)}<b>${esc(t)}</b><p>${esc(p)}</p>${btn ?? ""}</div>`;
export const Load = (n = 3) => `<div class="g" aria-busy="true" aria-label="Ielādē">${Array.from({ length: n }, (_, i) => `<div class="r"><span class="m"><span class="ske" style="width:${[62, 48, 70][i % 3]}%"></span><span class="ske s"></span></span></div>`).join("")}</div>`;
export const Err = (t, s) => `<div class="g" role="alert">${R(t, { b: 1, s, d: "bad" })}${R("Mēģināt vēlreiz", { act: 1, say: "Mēģina vēlreiz" })}</div>`;
export const Big = (l) => `<div class="big">${l.map(([v, t]) => `<div><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join("")}</div>`;
export const Pics = (n, more) => `<div class="pics">${Array.from({ length: n }, (_, i) => `<button type="button" aria-label="Foto ${i + 1}" data-toast="Atver foto pilnā izmērā">${ic("attels")}</button>`).join("")}${more ? `<button type="button" aria-label="Pievienot foto" data-toast="Atver kameru vai galeriju">${ic("plus")}</button>` : ""}</div>`;
export const IB = (i, l, o = {}) => (o.to ? `<a class="ib" href="${o.to.includes(".html") ? o.to : "#" + o.to}" aria-label="${esc(l)}">${ic(i)}</a>` : `<button type="button" class="ib" aria-label="${esc(l)}" ${o.sh ? `data-open="${o.sh}"` : `data-toast="${esc(o.say ?? l)}"`}>${ic(i)}</button>`);
/* Viena sērija, viena krāsa; vērtības virs stabiņiem */
export function Bars(cap, data, unit = "") {
  const W = 326, H = 130, mx = Math.max(...data.map((d) => d[1])), w = W / data.length;
  return `<div class="ch"><p class="ls" style="margin-bottom:10px">${esc(cap)}</p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cap + ": " + data.map((d) => d[0] + " " + d[1] + unit).join(", "))}"><path d="M0 ${H - 18.5}H${W}" stroke="var(--sep)"/>${data.map(([l, v], i) => { const h = Math.max(3, (v / mx) * (H - 44)), x = i * w + w * 0.22; return `<path d="M${x} ${H - 19}v${-(h - 3)}q0-3 3-3h${w * 0.56 - 6}q3 0 3 3v${h - 3}z" fill="var(--${i === data.length - 1 ? "tx" : "off"})"/><text x="${i * w + w / 2}" y="${H - 25 - h}" text-anchor="middle">${v}</text><text x="${i * w + w / 2}" y="${H - 4}" text-anchor="middle">${esc(l)}</text>`; }).join("")}</svg></div>`;
}
/* Lapa no apakšas */
export const Sh = (id, t, body, o = {}) => `<div class="lay" id="${id}" hidden><div class="sh${o.full ? " full" : ""}" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="nav"><button type="button" data-close>${esc(o.left ?? (o.btn ? "Atcelt" : "Aizvērt"))}</button><h2>${esc(t)}</h2><span></span></div><div class="sb">${body}</div>${o.btn ? `<div class="ft">${Btn(o.btn, { say: o.say ?? "Saglabāts" })}</div>` : ""}</div></div>`;
/* Apstiprinājums */
export const Ask = (id, t, p, yes, say) => `<div class="lay mid" id="${id}" hidden><div class="sh" role="alertdialog" aria-modal="true" aria-label="${esc(t)}"><h2>${esc(t)}</h2><p>${esc(p)}</p>${Btn(yes, { say: say ?? "Gatavs" })}<button type="button" class="btn sec" data-close>Atcelt</button></div></div>`;
export const Dock = (l) => `<div class="dock">${l.map(([i, t, o = {}]) => `<button type="button"${o.p ? ' class="p"' : ""} ${o.sh ? `data-open="${o.sh}"` : `data-toast="${esc(o.say ?? t)}"`}>${ic(i)}${esc(t)}</button>`).join("")}</div>`;
const Cap = (app, cur) => `<nav class="cap" aria-label="Galvenā izvēlne"><a href="#${app}-sakums" aria-label="Sākums"${cur === `${app}-sakums` ? ' aria-current="page"' : ""}>${ic("majas")}</a><a href="#${app}-vairak" aria-label="Vairāk"${cur === `${app}-vairak` ? ' aria-current="page"' : ""}>${ic("rezgis")}</a><a href="#${app}-meklet" aria-label="Meklēt"${cur === `${app}-meklet` ? ' aria-current="page"' : ""}>${ic("meklet")}</a></nav>`;

const list = (h, l) => (l?.length ? `<h3>${h}</h3><ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
export const infoHtml = (s) => `<h2>${esc(s.t)}</h2>${(s.routes ?? []).map((r) => `<code>${esc(r)}</code>`).join("<br>")}${list("Tagad", s.now)}${list("Kas mainās", s.ch)}${list("Kur pārcelts", s.mv)}${s.size ? `<h3>Darbs</h3><p>${s.size}, ${s.pack}. paka</p>` : ""}`;

/* Ekrāns */
export function screen(s, app) {
  const hd = s.back || s.btns ? `<div class="hd">${s.back ? `<a class="back" href="#${s.back[0]}">${ic("atpakal")}${esc(s.back[1])}</a>` : `<h1 class="lt">${esc(s.h ?? s.t)}</h1>`}<span class="ibs">${(s.btns ?? []).map((b) => IB(...b)).join("")}</span></div>` : "";
  const t1 = `<h1 class="lt${s.md ? " md" : ""}">${esc(s.h ?? s.t)}</h1>`, inl = !s.back && s.btns;
  const bar = s.bar === "none" ? "" : s.bar ?? Cap(app, s.id);
  return `<section class="scr${s.bar === "none" ? " nob" : ""}" id="${s.id}" data-t="${esc(s.t)}" hidden><div class="bd">${s.raw ? "" : `<header class="hdr">${hd}${inl ? "" : t1}${s.sub ? `<p class="ls num">${esc(s.sub)}</p>` : ""}</header>`}${s.body}</div>${bar}${(s.sheets ?? []).join("")}<div class="lay" id="info-${s.id}" hidden><div class="sh" role="dialog" aria-modal="true" aria-label="Par lapu"><div class="nav"><button type="button" data-close>Aizvērt</button><h2>Par lapu</h2><span></span></div><div class="sb info">${infoHtml(s)}</div></div></div></section>`;
}
