import { eanValid, eanSVG, barcodeDefault, periodeDari, geserPeriode, tambahHari, pad, tebakKategori, bacaStruk, bacaPesananOnline, UNIT, unitKategori, unitBarang } from "./shared.js";

/* ================= util ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rp = n => (n < 0 ? "-Rp" : "Rp") + Math.abs(Math.round(n || 0)).toLocaleString("id-ID");
const num = v => { if (typeof v === "number") return v; const s = String(v ?? "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."); const n = parseFloat(s); return isNaN(n) ? 0 : n; };
const fq = n => (Math.round((n || 0) * 100) / 100).toLocaleString("id-ID");
const angka = n => (n < 0 ? "-" : "") + Math.abs(Math.round(n)).toLocaleString("id-ID");
const BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const tglID = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${+d} ${BULAN[+m - 1]} ${y}`; };
const tglPendek = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y.slice(2)}`; };
const toTitle = s => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const bulanAkhir = ym => { const [y, m] = ym.split("-").map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };

/* ================= state ================= */
let B = null;              // data dari /api/bootstrap
let versiLayar = "";       // versi data yang sedang tampil (lihat "data selalu terbaru")
const isAdmin = () => B?.me.peran === "admin";
const today = () => B?.hariIni || new Date().toISOString().slice(0, 10);
const prodBy = id => B.produk.find(p => p.id === id);
const bahanBy = id => B.bahan.find(p => p.id === id);
function statusStok(s, min){ if (s <= 0) return ["HABIS", "bad"]; if (s <= (min || 0)) return ["SEDIKIT", "warn"]; return ["AMAN", "ok"]; }

/* Pengaturan per perangkat (printer, tema) — disimpan di browser ini saja */
const DKEY = "rg_perangkat";
let D = { kertas: 58, modeCetak: "chrome", tema: "" };
try { D = { ...D, ...JSON.parse(localStorage.getItem(DKEY) || "{}") }; } catch {}
const simpanD = () => { try { localStorage.setItem(DKEY, JSON.stringify(D)); } catch {} };
/* Bunyi "klik" pendek + getar setiap tombol diketuk (bisa dimatikan: Pengaturan → Perangkat ini). iPhone: getar lewat sakelar tersembunyi (iOS 18+). */
let ketukAudio = null, ketukSakelar = null, ketukTerakhir = 0;
function umpanKetuk(){
  if (D.ketuk === false) return;
  const t = performance.now(); if (t - ketukTerakhir < 60) return; ketukTerakhir = t;
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (A) {
      if (!ketukAudio) ketukAudio = new A();
      if (ketukAudio.state === "suspended") ketukAudio.resume();
      const c = ketukAudio, o = c.createOscillator(), g = c.createGain(), n = c.currentTime;
      o.type = "sine"; o.frequency.setValueAtTime(1500, n); o.frequency.exponentialRampToValueAtTime(700, n + 0.04);
      g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.08, n + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.05);
      o.connect(g); g.connect(c.destination); o.start(n); o.stop(n + 0.06);
    }
  } catch { /* tanpa bunyi */ }
  try {
    if (NATIVE && NATIVE.getar) NATIVE.getar(15);
    else if (navigator.vibrate) navigator.vibrate(12);
    else if (/iPhone|iPad/.test(navigator.userAgent)) {
      if (!ketukSakelar) { ketukSakelar = document.createElement("label"); ketukSakelar.setAttribute("aria-hidden", "true"); ketukSakelar.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
        ketukSakelar.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(ketukSakelar); }
      ketukSakelar.click();
    }
  } catch { /* tanpa getar */ }
}
document.addEventListener("click", e => {
  if (!e.isTrusted) return;
  const el = e.target.closest && e.target.closest('button, a.btn, a[role="button"], .li.click, .chip, label.btn, [data-g], [data-v], .lipat-judul, select');
  if (el && !el.disabled && !(ketukSakelar && ketukSakelar.contains(e.target))) umpanKetuk();
}, true);
function terapkanTema(){ if (D.tema) document.documentElement.setAttribute("data-theme", D.tema); else document.documentElement.removeAttribute("data-theme"); }
terapkanTema();

/* ================= WebView lama (Chrome < 84): "gap" pada flexbox belum didukung ================= */
/* Perangkat kasir seperti iMin sering membawa WebView lama. Bila gap flex tidak didukung, jaraknya diganti margin. */
(function gapFlexLama(){
  const uji = document.createElement("div");
  uji.style.cssText = "display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden";
  uji.appendChild(document.createElement("div")); uji.appendChild(document.createElement("div"));
  document.body.appendChild(uji); const didukung = uji.scrollHeight === 1 && !window.__rgUjiGapLama; uji.remove();
  if (didukung) return;
  document.documentElement.classList.add("tanpa-gap-flex");
  const px = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const atur = el => {
    const cs = getComputedStyle(el);
    if (cs.display !== "flex" && cs.display !== "inline-flex") return;
    const rg = px(cs.rowGap), cg = px(cs.columnGap);
    if (!rg && !cg) return;
    const kolom = cs.flexDirection.indexOf("column") === 0, bungkus = cs.flexWrap !== "nowrap";
    const anak = Array.prototype.filter.call(el.children, c => { const s = getComputedStyle(c); return s.display !== "none" && s.position !== "absolute" && s.position !== "fixed"; });
    anak.forEach((c, i) => {
      const akhir = i === anak.length - 1;
      if (kolom) { c.style.marginBottom = akhir ? "" : rg + "px"; if (bungkus && cg) c.style.marginRight = cg + "px"; }
      else { c.style.marginRight = akhir ? "" : cg + "px"; if (bungkus && rg) c.style.marginBottom = rg + "px"; }
    });
  };
  const proses = akar => { if (akar.nodeType !== 1) return; atur(akar); akar.querySelectorAll("*").forEach(atur); };
  let akarAntre = new Set(), antre = false;
  const jadwal = akar => {
    akarAntre.add(akar);
    if (antre) return; antre = true;
    requestAnimationFrame(() => {
      antre = false; const daftar = akarAntre; akarAntre = new Set();
      daftar.forEach(a => { if (a.isConnected !== false) proses(a); });
    });
  };
  new MutationObserver(rec => rec.forEach(r => { if (r.target.nodeType === 1) { jadwal(r.target); r.addedNodes.forEach(n => { if (n.nodeType === 1) jadwal(n); }); } }))
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", () => jadwal(document.body));
  jadwal(document.body);
})();

/* ================= API ================= */
class ApiError extends Error { constructor(status, msg){ super(msg); this.status = status; } }
/* Di aplikasi Android mode offline, API dijalankan oleh mesin lokal (public/lokal/mesin.js) — aturannya sama dengan server. */
const NATIVE = window.RGNative || null;
const LOKAL = location.hostname === "rg.lokal";
/* Versi DEMO (promosi jasa pembuatan aplikasi Yudsky Tech): alamat demo.… atau ?demo=1 (uji lokal). */
const DEMO = (() => { try { if (/[?&]demo=1\b/.test(location.search)) sessionStorage.setItem("rg_demo", "1"); return /(^|\.)demo\.|yudsky-demo/i.test(location.hostname) || sessionStorage.getItem("rg_demo") === "1"; } catch { return false; } })();
let DEMO_INFO = { wa: "", merek: "Yudsky Tech" };
/* Perangkat kasir dengan printer bawaan (iMin "BluetoothPrinter", Sunmi "InnerPrinter"): pakai cetak langsung ESC/POS,
   hasilnya teks hitam tajam. Hanya otomatis bila pengguna belum pernah memilih cara cetak sendiri. */
const statusPrinterLangsung = () => { try { return NATIVE && NATIVE.printerLangsung ? String(NATIVE.printerLangsung() || "") : ""; } catch { return ""; } };
if (!D.modeDipilih && NATIVE && NATIVE.cetakLangsung) { const st = statusPrinterLangsung(); if (st && st !== "izin") D.modeCetak = "langsung"; }
async function api(method, url, body){
  if (window.RG_LOKAL) {
    const r = await window.RG_LOKAL.request(method, url, body);
    const data = r.data || {};
    if (r.status === 401 && url !== "/api/login" && url !== "/api/akun/password") { tampilLogin("Sesi berakhir, silakan masuk lagi."); throw new ApiError(401, data.error || "Silakan masuk dulu"); }
    if (r.status >= 400) throw new ApiError(r.status, data.error || "Terjadi kesalahan");
    return r.unduh ? r : data;
  }
  let r;
  try { r = await fetch(url, { method, credentials: "same-origin", headers: { "X-RG": "1", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw new ApiError(0, "Tidak terhubung ke server. Periksa koneksi internet lalu coba lagi."); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== "/api/login" && url !== "/api/akun/password") { tampilLogin("Sesi berakhir, silakan masuk lagi."); throw new ApiError(401, data.error || "Silakan masuk dulu"); }
  if (!r.ok) throw new ApiError(r.status, data.error || "Terjadi kesalahan");
  return data;
}
/** Jalankan aksi; tampilkan pesan galat sebagai toast. Mengembalikan undefined bila gagal. */
async function coba(fn, tombol){
  if (tombol) tombol.disabled = true;
  try { return await fn(); }
  catch (e) { if (e.status !== 401) toast(e.message); }
  finally { if (tombol) tombol.disabled = false; }
}
async function muatUlang(){ const b = await api("GET", "/api/bootstrap"); B = b; if (b && b.versi !== undefined) versiLayar = b.versi; }

/* Galat tak terduga ditampilkan, bukan diam saja (mis. fitur browser yang belum ada di WebView perangkat lama). */
/* Galat sisa dari layar sebelumnya (mis. halaman yang masih memuat saat layar masuk muncul) tidak perlu ditampilkan. */
const diLayarAplikasi = () => !!document.getElementById("main");
window.addEventListener("error", e => { try { if (diLayarAplikasi()) toast("Galat: " + (e.message || "tidak diketahui")); } catch {} });
window.addEventListener("unhandledrejection", e => { try { const m = e.reason && e.reason.message; if (!(e.reason && e.reason.status === 401) && diLayarAplikasi()) toast("Galat: " + (m || "tidak diketahui")); } catch {} });

/* ================= toast & modal ================= */
let tt;
function toast(msg){ const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3200); }
function modal(html, onMount){
  const root = $("#modalRoot");
  root.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="sheet">${html}</div></div>`;
  const m = root.firstElementChild;
  m.addEventListener("click", e => { if (e.target === m) closeModal(); });
  $$("[data-close]", m).forEach(b => b.onclick = closeModal);
  onMount && onMount(m);
  const f = m.querySelector("input:not([type=checkbox]),select,textarea"); if (f && !("ontouchstart" in window)) f.focus();
  return m;
}
function closeModal(){ $("#modalRoot").innerHTML = ""; }
/* Tombol kembali Android: tutup jendela/keranjang dulu sebelum keluar aplikasi. */
/* Geser layar ke kanan (atau dari tepi kanan ke kiri) di menu mana pun → kembali ke menu utama (Kasir). */
(() => {
  let x0 = 0, y0 = 0, t0 = 0, aktif = false;
  const abaikan = el => !!(el && el.closest && el.closest("input, textarea, select, .chips, .unit-chips, nav.tabs, .tbl-wrap, .jenis-saring, .seg, .modal, [data-noswipe], table"));
  document.addEventListener("touchstart", e => { const t = e.touches[0]; aktif = e.touches.length === 1 && !abaikan(e.target) && typeof view !== "undefined" && view !== "beranda" && B; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); }, { passive: true });
  document.addEventListener("touchend", e => {
    if (!aktif) return; aktif = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Date.now() - t0 > 700 || Math.abs(dy) > 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
    if (dx > 90 || (dx < -90 && x0 > innerWidth - 40)) { if ($("#modalRoot .modal")) return; pindah("beranda"); }
  }, { passive: true });
})();
window.rgBack = () => {
  if ($("#modalRoot .modal")) { closeModal(); return true; }
  const c = $("#cart.open"); if (c) { c.classList.remove("open"); return true; }
  if (B && view !== "beranda") { pindah("beranda"); return true; }
  return false;
};
function konfirmasi(judul, pesan, label, fn, danger = true){
  modal(`<h3>${esc(judul)}</h3><p>${esc(pesan)}</p><div class="actions"><button class="btn" data-close>Batal</button><button class="btn ${danger ? "danger" : "pri"}" id="okc">${esc(label)}</button></div>`,
    m => $("#okc", m).onclick = async e => { e.target.disabled = true; closeModal(); await fn(); });
}
function unduhTeks(nama, teks, tipe){
  if (NATIVE && NATIVE.simpanFile) { const b64 = btoa(unescape(encodeURIComponent(teks))); const lok = NATIVE.simpanFile(nama, tipe, b64); toast(lok ? `Tersimpan di ${lok}` : "Gagal menyimpan file"); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([teks], { type: tipe })); a.download = nama; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }
function unduhCSV(nama, rows){ unduhTeks(nama, "﻿" + rows.map(r => r.map(v => { v = String(v ?? ""); return /[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(",")).join("\r\n"), "text/csv"); }

/* ================= struk & cetak termal ================= */
function wrap(text, w){ const out = []; String(text).split("\n").forEach(par => { let line = ""; par.split(/\s+/).forEach(word => { while (word.length > w) { if (line) { out.push(line); line = ""; } out.push(word.slice(0, w)); word = word.slice(w); } if (!word) return; if ((line ? line.length + 1 : 0) + word.length > w) { out.push(line); line = word; } else line = line ? line + " " + word : word; }); out.push(line); }); return out; }
const center = (t, w) => { t = t.slice(0, w); return " ".repeat(Math.floor((w - t.length) / 2)) + t; };
const lr = (a, b, w) => { const sp = w - a.length - b.length; return sp >= 1 ? a + " ".repeat(sp) + b : a.slice(0, Math.max(0, w - b.length - 1)) + " " + b; };
const lebar = () => D.kertas == 80 ? 48 : 32;
/** No HP pelanggan yang sudah tersimpan ditampilkan dengan 3 angka disamarkan (mis. 081234***890).
 *  Nomor lengkap tetap tersimpan & dipakai untuk tombol WA / telepon. */
function samarHp(hp){
  const t = String(hp || ""), pos = [...t].map((c, i) => /\d/.test(c) ? i : -1).filter(i => i >= 0);
  if (pos.length < 7) return t;
  const tutup = new Set(pos.slice(-6, -3)); return [...t].map((c, i) => tutup.has(i) ? "*" : c).join("");
}
/** Judul struk / nota sesuai unit pesanan: 1 unit → nama brand-nya (mis. NYENENGIN.ID, RICH PARTY) + "by Rich Gallery"; campuran → nama toko + daftar brand. */
function judulStruk(s){
  const toko = String(B.toko.nama_toko || "Rich Gallery"), un = (s && s.items && s.items.length) ? unitTrx(s) : [];
  if (un.length === 1) { const u = infoUnit(un[0]); return { judul: u.brand.toUpperCase(), sub: "by " + toTitle(toko), unit: u }; }
  if (un.length > 1) return { judul: toko.toUpperCase(), sub: un.map(id => infoUnit(id).brand).join(" · "), unit: null };
  return { judul: toko.toUpperCase(), sub: "", unit: null };
}
function strukLines(s){
  const t = B.toko, w = lebar(), garis = "-".repeat(w), L = [], J = judulStruk(s);
  L.push({ t: center(J.judul, w), b: 1 });
  if (J.sub) wrap(J.sub, w).forEach(x => L.push({ t: center(x, w) }));
  wrap(t.alamat, w).forEach(x => L.push({ t: center(x, w) }));
  if (t.telp) L.push({ t: center("Telp " + t.telp, w) });
  L.push({ t: garis }, { t: lr("No", s.no, w) }, { t: lr("Tanggal", tglPendek(s.tgl) + " " + s.jam, w) }, { t: lr("Kasir", s.kasir || "-", w) });
  if (s.pelanggan) L.push({ t: lr("Pelanggan", s.pelanggan.slice(0, w - 11), w) });
  if (s.hp) L.push({ t: lr("No HP", samarHp(s.hp), w) });
  L.push({ t: garis });
  s.items.forEach(it => { wrap(it.nama, w).forEach(x => L.push({ t: x })); L.push({ t: lr(`  ${fq(it.qty)} x ${angka(it.harga)}`, angka(it.harga * it.qty), w) }); });
  if (s.detail && s.detail.barang_sendiri) wrap(`* Barang dari pelanggan${s.detail.barang_ket ? " (" + s.detail.barang_ket + ")" : ""} - buket custom = harga jasa${s.detail.barang_campur ? "; tambahan dari toko ditagih terpisah" : " saja"}`, w).forEach(x => L.push({ t: x }));
  L.push({ t: garis }, { t: lr("Subtotal", angka(s.subtotal), w) });
  if (s.diskon) L.push({ t: lr("Diskon", "-" + angka(s.diskon), w) });
  if (s.ongkir) L.push({ t: lr("Ongkir", angka(s.ongkir), w) });
  if (isianUang(s)) {
    const d = s.detail, sisa = sisaTagihan(s);
    L.push({ t: lr("Total jasa", angka(s.total), w) }, { t: lr("Uang isian (titipan)", angka(d.isian), w) });
    if (d.pecahan && d.lembar) L.push({ t: lr("  Pecahan", `${angka(d.pecahan)} x ${fq(d.lembar)}`, w) });
    L.push({ t: lr("TOTAL TAGIHAN", "Rp" + angka(tagihanTotal(s)), w), b: 1 }, { t: lr((sisa ? "DP (" : "Bayar (") + s.metode + ")", angka(dibayarGab(s) + Math.max(0, s.bayar - s.total)), w) });
    if (s.bayar > s.total) L.push({ t: lr("Kembali", angka(s.bayar - s.total), w) });
    if (sisa) L.push({ t: lr("SISA", angka(sisa), w), b: 1 });
    wrap("Uang isian titipan, bukan biaya jasa.", w).forEach(x => L.push({ t: x }));
  } else {
  L.push({ t: lr("TOTAL", "Rp" + angka(s.total), w), b: 1 }, { t: lr((s.bayar < s.total ? "DP (" : "Bayar (") + s.metode + ")", angka(s.bayar), w) });
  if (s.metode === "Tunai" && s.bayar > s.total) L.push({ t: lr("Kembali", angka(s.bayar - s.total), w) });
  if (s.bayar < s.total) L.push({ t: lr("SISA", angka(s.total - s.bayar), w), b: 1 });
  }
  if (s.ambil_tgl) {
    L.push({ t: garis }, { t: center("*** PESANAN ***", w), b: 1 });
    L.push({ t: lr(s.ambil_cara === "antar" ? "Diantar" : "Diambil", tglPendek(s.ambil_tgl) + (s.ambil_jam ? " " + s.ambil_jam : ""), w), b: 1 });
    if (s.request) wrap("Request: " + s.request, w).forEach(x => L.push({ t: x }));
  }
  if (s.catatan) { L.push({ t: garis }); wrap("Catatan: " + s.catatan, w).forEach(x => L.push({ t: x })); }
  if (s.batal_at) L.push({ t: center("*** DIBATALKAN ***", w), b: 1 });
  L.push({ t: garis });
  t.footer.split("\n").forEach(x => wrap(x, w).forEach(y => L.push({ t: center(y, w) })));
  return L;
}
const strukText = s => strukLines(s).map(l => l.t).join("\n");
/* ---------- ESC/POS: teks asli untuk printer termal (tajam, hitam pekat) ---------- */
const ESC = "\x1B", GS = "\x1D";
const ascii = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7E]/g, "?");
function escposStruk(lines){
  let s = ESC + "@" + ESC + "t\x00";
  lines.forEach(l => { s += (l.besar ? GS + "!\x11" + ESC + "a\x01" : "") + (l.b ? ESC + "E\x01" : "") + ascii(l.t) + (l.b ? ESC + "E\x00" : "") + (l.besar ? GS + "!\x00" + ESC + "a\x00" : "") + "\n"; });
  return s + "\n\n\n" + GS + "V\x41\x03";
}
/** Kirim ESC/POS ke printer: langsung ke printer bawaan, atau lewat aplikasi RawBT. Mengembalikan true bila terkirim. */
function kirimEscpos(s){
  if (D.modeCetak === "bt" && NATIVE && NATIVE.cetakKe) { // printer Bluetooth tambahan yang dipasangkan (mis. printer struk kecil)
    if (!D.btAlamat) { toast("Pilih printer Bluetooth dulu di Pengaturan → Perangkat ini"); return true; }
    NATIVE.cetakKe(D.btAlamat, btoa(s)); toast(`Mencetak ke ${D.btNama || "printer Bluetooth"}…`); return true; }
  if (D.modeCetak === "langsung" && NATIVE && NATIVE.cetakLangsung) { NATIVE.cetakLangsung(btoa(s)); toast("Mencetak…"); return true; }
  if (D.modeCetak === "rawbt" || D.modeCetak === "langsung") { window.location.href = "rawbt:base64," + btoa(s); return true; }
  return false;
}
/** Tinggi kertas struk (mm) sesuai jumlah baris — supaya PDF / cetak tidak menyisakan kertas kosong. */
function tinggiStruk(lines){
  const mm = D.kertas == 80 ? 80 : 58, cw = mm == 80 ? 72 : 48, fs = cw / lebar() / 0.6;
  return Math.ceil(lines.reduce((a, l) => a + (l.besar ? fs * 2.4 : fs * 1.25), 0) + 2 + 8 + 3);
}
function cetakBaris(lines){
  if (kirimEscpos(escposStruk(lines))) return;
  const mm = D.kertas == 80 ? 80 : 58, cw = mm == 80 ? 72 : 48, chars = lebar(), tinggi = tinggiStruk(lines);
  $("#page-style").textContent = `@page{size:${mm}mm ${tinggi}mm;margin:0}`;
  $("#print-area").innerHTML = `<pre style="width:${cw}mm;margin:0 ${(mm - cw) / 2}mm;padding:2mm 0 8mm;font-size:${(cw / chars / 0.6).toFixed(2)}mm">${lines.map(l => l.besar ? `<b style="font-size:2em;display:block;text-align:center;line-height:1.2">${esc(l.t)}</b>` : l.b ? `<b>${esc(l.t)}</b>` : esc(l.t)).join("\n")}</pre>`;
  setTimeout(() => cetakHalaman(mm, tinggi), 60);
}
const cetak = s => cetakBaris(strukLines(s));
/** Cetak lewat browser tanpa judul halaman (judul & alamat web hanya muncul bila "Headers and footers" Chrome dicentang). */
function cetakBrowser(){
  const judul = document.title;
  document.title = " ";
  const pulih = () => { document.title = judul; window.removeEventListener("afterprint", pulih); };
  window.addEventListener("afterprint", pulih);
  try { window.print(); } finally { setTimeout(pulih, 1500); }
  try { if (!localStorage.getItem("rg_info_header")) { localStorage.setItem("rg_info_header", "1"); setTimeout(() => toast("Tips: di dialog cetak Chrome, buka More settings → hilangkan centang \"Headers and footers\" supaya tidak ada tulisan tambahan."), 400); } } catch {}
}
/** Di aplikasi Android, window.print tidak tersedia; cetak lewat layanan cetak Android.
 *  Bila ukuran diketahui (lebar × tinggi mm), kertasnya dipotong pas — tidak ada sisa kertas kosong. */
function cetakHalaman(lebarMm, tinggiMm){
  if (NATIVE && NATIVE.cetakUkuran && lebarMm && tinggiMm) NATIVE.cetakUkuran(lebarMm, tinggiMm);
  else if (NATIVE && NATIVE.cetak) NATIVE.cetak(D.kertas);
  else cetakBrowser();
}
/** Struk sebagai PDF selebar kertas termal, tingginya pas dengan isi struk. */
function pdfStruk(s){
  const L = strukLines(s), mm = D.kertas == 80 ? 80 : 58, cw = mm == 80 ? 72 : 48, chars = lebar(), tinggi = tinggiStruk(L);
  const PX = 12, c = document.createElement("canvas"); c.width = Math.round(mm * PX); c.height = Math.round(tinggi * PX);
  const g = c.getContext("2d"), fs = cw / chars / 0.6 * PX, kiri = (mm - cw) / 2 * PX;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000"; g.textBaseline = "top";
  let y = 2 * PX;
  L.forEach(l => {
    if (l.besar) { g.font = `700 ${fs * 2}px "Courier New", monospace`; g.textAlign = "center"; g.fillText(l.t, c.width / 2, y + fs * 0.2); y += fs * 2.4; return; }
    g.font = `${l.b ? "700" : "600"} ${fs}px "Courier New", monospace`; g.textAlign = "left";
    // spasi dijaga per karakter (seperti di printer)
    for (let i = 0; i < l.t.length; i++) if (l.t[i] !== " ") g.fillText(l.t[i], kiri + i * fs * 0.6, y);
    y += fs * 1.25;
  });
  simpanPdf(`struk-${String(s.no || "rich-gallery").replace(/[^\w-]+/g, "-")}.pdf`, buatPdf(c, mm, tinggi));
}
function waLink(s){ return `https://wa.me/${nomorWA(s.hp)}?text=` + encodeURIComponent(pesanWA(s)); }
/** Terima pembayaran sisa (DP → lunas). Buket uang: jasa dulu, sisanya menambah uang isian yang sudah dibayar. */
async function bayarSisa(s, nominal, metode){
  if (!isianUang(s)) return api("POST", `/api/penjualan/${s.id}/lunasi`, nominal < s.total - s.bayar ? { metode, nominal } : { metode });
  const bg = bagiBayar(s.total - s.bayar, isianUang(s) - isianDibayar(s), nominal);
  if (bg.jasa > 0) await api("POST", `/api/penjualan/${s.id}/lunasi`, { metode, nominal: bg.jasa });
  if (bg.isian > 0) { const baru = isianDibayar(s) + bg.isian;
    await api("POST", `/api/penjualan/${s.id}/detail`, { detail: { isian_dibayar: baru, isian_terima: baru >= isianUang(s), isian_metode: metode, isian_at: `${today()} ${jamSekarang()}` } }); }
}
/** Dari struk / Transaksi: lunasi sisa pembayaran, lalu struk terbaru langsung siap dicetak. */
function lunasiDariStruk(s, setelah){
  const sisa = sisaTagihan(s); let metode = "Tunai";
  modal(`<h3>💵 Lunasi ${esc(s.no)}</h3><p style="margin:0">${esc(toTitle(s.pelanggan))} · sisa <b>${rp(sisa)}</b></p>
    <label class="f">Nominal yang dibayar<input type="number" id="lsN" value="${sisa}" min="1" max="${sisa}" step="1000" inputmode="numeric"></label>
    <div class="seg" id="lsM2" style="display:flex">${B.metode.map(x => `<button type="button" data-m="${x}" style="flex:1" class="${x === metode ? "on" : ""}">${x}</button>`).join("")}</div>
    ${s.ambil_tgl && !s.diambil_at ? `<label class="row small"><input type="checkbox" id="lsAmbil" checked> Pesanan sudah ${s.ambil_cara === "antar" ? "diantar" : "diambil"}</label>` : ""}
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="lsOk" type="button">Simpan & lihat struk</button></div>`, m => {
    $$("#lsM2 button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#lsM2 button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#lsOk", m).onclick = e => coba(async () => {
      const n = Math.min(sisa, num($("#lsN", m).value) || 0); if (!(n > 0)) throw new Error("Isi nominal yang dibayar");
      await bayarSisa(s, n, metode);
      if ($("#lsAmbil", m)?.checked) await api("POST", `/api/penjualan/${s.id}/diambil`, {});
      const baru = await api("GET", `/api/penjualan/${s.id}`);
      closeModal(); toast(n >= sisa ? `Lunas (${metode})` : `Diterima ${rp(n)} · sisa ${rp(sisa - n)}`);
      lihatStruk(baru, setelah); setelah && setelah();
    }, e.target);
  });
}
function lihatStruk(s, setelahBatal){
  const tile = (id, kelas, k, label, href) => href
    ? `<a class="aksi-tile ${kelas}" href="${href}" target="_blank" rel="noopener"><span class="ik">${ikon(k, 22)}</span>${label}</a>`
    : `<button class="aksi-tile ${kelas}" id="${id}" type="button"><span class="ik">${ikon(k, 22)}</span>${label}</button>`;
  modal(`<div class="struk-kertas"><div class="struk-kepala">
      <button class="struk-ib b-struk" id="printBtn" type="button" title="Cetak struk" aria-label="Cetak struk">${ikon("cetak", 22)}</button>
      <h3>Struk<br><small>${esc(s.no)}</small></h3>
      ${tombolTutup()}
    </div>
    <pre class="receipt-prev">${esc(strukText(s))}</pre></div>
    ${s.kartu ? `<div class="pesanan-isi stack" style="margin:8px 0"><b>Kartu ucapan</b><div style="white-space:pre-wrap">${esc(s.kartu)}</div>${tombolKartu(s.id)}</div>` : ""}
    ${s.batal_at ? `<p class="small muted">Dibatalkan oleh ${esc(s.batal_oleh || "-")}${s.batal_alasan ? ": " + esc(s.batal_alasan) : ""}</p>` : ""}
    ${!s.batal_at && sisaTagihan(s) > 0 ? `<button class="btn pri" id="lunasBtn" type="button" style="width:100%;margin-top:10px">💵 Lunasi sisa ${rp(sisaTagihan(s))}</button>` : ""}
    <div class="aksi-grid">
      ${tile("notaBtn", "b-nota", "nota", "Nota")}
      ${tile("pdfStrukBtn", "b-pdf", "pdf", "PDF")}
      ${tile("", "b-wa", "wa", "WA", waLink(s))}
      ${perluStiker(s) ? `<button class="aksi-tile b-stiker" id="stikerBtn" type="button"><span class="ik" style="font-size:20px">✂️</span>Stiker</button>` : ""}
      ${isAdmin() ? tile("koreksiBtn", "b-koreksi", "koreksi", "Koreksi") : ""}
      ${!s.batal_at && isAdmin() ? tile("voidBtn", "b-batal", "batal", "Batalkan") : ""}
      ${isAdmin() ? tile("hapusBtn", "b-hapus", "hapus", "Hapus") : ""}
    </div>`, m => {
      $("#printBtn", m).onclick = () => cetak(s);
      $("#notaBtn", m).onclick = () => bukaNota(s);
      $("#pdfStrukBtn", m).onclick = () => pdfStruk(s);
      const lb = $("#lunasBtn", m); if (lb) lb.onclick = () => lunasiDariStruk(s, setelahBatal);
      const sb = $("#stikerBtn", m); if (sb) sb.onclick = () => pesanStiker(s);
      if (s.kartu) pasangTombolKartu(m, s.kartu);
      const hb = $("#hapusBtn", m);
      if (hb) hb.onclick = () => konfirmasi(`Hapus ${s.no}?`, `Transaksi dihapus sepenuhnya dari daftar & laporan${s.batal_at ? "" : ", stok produk READY dikembalikan"}. Pakai untuk salah input atau data uji coba. Tidak bisa dibatalkan.`, "Hapus transaksi", () => coba(async () => {
        await api("DELETE", `/api/penjualan/${s.id}`); toast(`${s.no} dihapus`); await muatUlang(); setelahBatal ? setelahBatal() : render();
      }));
      const kb = $("#koreksiBtn", m);
      if (kb) kb.onclick = () => konfirmasi(`Koreksi ${s.no}?`, `Transaksi ini dihapus${s.batal_at ? "" : " (stok dikembalikan)"}, lalu semua barangnya dimasukkan lagi ke keranjang kasir untuk diperbaiki dan disimpan ulang dengan nomor nota baru.${cart.items.length ? " Isi keranjang sekarang akan diganti." : ""}`, "Hapus & koreksi", () => coba(async () => {
        await api("DELETE", `/api/penjualan/${s.id}`);
        await muatUlang();
        cart = { ...cartKosong(), pelanggan: s.pelanggan === "CUSTOMER" ? "" : s.pelanggan, hp: s.hp || "", diskon: s.diskon || 0, ongkir: s.ongkir || 0, metode: s.metode, catatan: s.catatan || "", tgl: s.tgl !== today() ? s.tgl : "",
          kartuOn: !!s.kartu, kartu: s.kartu || "", pesanan: !!s.ambil_tgl, ambil_tgl: s.ambil_tgl || "", ambil_jam: s.ambil_jam || "", ambil_cara: s.ambil_cara || "ambil", request: s.request || "", bayar: s.bayar < s.total ? s.bayar : 0, bayarMode: s.bayar < s.total ? "dp" : "lunas",
          jenis: s.jenis || "", detail: { ...(s.detail || {}), tim: undefined, tim_id: [] }, // tim dipilih ulang (insentif lama tetap tercatat, tidak dobel)
          items: s.items.map(i => { const p = i.kode ? B.produk.find(x => x.kode === i.kode) : null;
            const pb = i.pembuat ? B.staf.find(u => u.nama === i.pembuat) : null;
            return { product_id: p ? p.id : null, kode: p ? p.kode : "", nama: i.nama, kategori: i.kategori, harga: i.harga, qty: i.qty, ready: p ? !!i.ready : false, pembuat_id: pb ? pb.id : null }; }) };
        saveCart(); toast("Perbaiki isi keranjang, lalu simpan lagi"); pindah("kasir");
      }), false);
      const vb = $("#voidBtn", m);
      if (vb) vb.onclick = () => modal(`<h3>Batalkan ${esc(s.no)}?</h3><p>Transaksi ditandai batal dan stok produk READY dikembalikan.</p>
          <label class="f">Alasan<input type="text" id="alasan" placeholder="Contoh: salah input harga"></label>
          <div class="actions"><button class="btn" data-close>Kembali</button><button class="btn danger" id="okv">Batalkan transaksi</button></div>`, m2 => {
          $("#okv", m2).onclick = e => coba(async () => { await api("POST", `/api/penjualan/${s.id}/batal`, { alasan: $("#alasan", m2).value }); closeModal(); toast("Transaksi dibatalkan, stok dikembalikan"); await muatUlang(); setelahBatal ? setelahBatal() : render(); }, e.target);
        });
    });
}

/* ================= NOTA / INVOICE A4 (bisa diedit sebelum dicetak / dikirim) ================= */
const muatGambar = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const rpNota = n => angka(n || 0);
/** Gambar nota di kanvas (dipakai untuk pratinjau, unduh gambar, dan cetak A4). */
async function gambarNota(d){
  const W = 1414, rowH = 78, baris = d.rows.filter(r => r.desc || r.harga);
  if (d.ongkir) baris.push({ desc: "Ongkir", harga: d.ongkir, qty: "", ongkir: 1 });
  const tTop = 380, rTop = tTop + 88, rEnd = rTop + Math.max(1, baris.length) * rowH;
  const H = rEnd + 40 + 100 + 88 + 205; // 1 baris ± setengah A4 (148 mm), bertambah mengikuti jumlah barang
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const SANS = '"Helvetica Neue", Arial, sans-serif', ABU = "#3f3f3f", PINK = "#f9d0ec";
  const teks = (t, x, y, { size = 28, bold = false, warna = "#111", rata = "left", font = SANS, maks = 0 } = {}) => {
    g.font = `${bold ? "700 " : "400 "}${size}px ${font}`; g.fillStyle = warna; g.textAlign = rata; g.textBaseline = "alphabetic";
    t = String(t ?? "");
    if (maks) while (t.length > 1 && g.measureText(t).width > maks) t = t.slice(0, -2) + "…";
    g.fillText(t, x, y);
  };
  const garis = (x1, y1, x2, y2, w = 2.5, warna = "#555") => { g.strokeStyle = warna; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  // Kepala: logo, nama toko, keterangan, "Invoice"
  const [logo, ttd] = await Promise.all([muatGambar("/monogram.png"), muatGambar(d.ttdImg)]);
  if (logo) { g.save(); g.beginPath(); g.arc(170, 132, 78, 0, Math.PI * 2); g.clip(); g.drawImage(logo, 92, 54, 156, 156); g.restore(); }
  teks(String(d.toko || "").toUpperCase(), 268, 122, { size: 54, bold: true, warna: ABU, maks: 560 });
  garis(270, 140, 665, 140, 3, "#111");
  teks(d.tagline, 272, 167, { size: 17, font: 'Georgia, "Times New Roman", serif', warna: "#222", maks: 400 });
  teks("Invoice", 1356, 128, { size: 78, bold: true, warna: ABU, rata: "right", font: '"Arial Black", ' + SANS });
  if (d.no) teks("No. " + d.no, 1354, 165, { size: 20, warna: "#666", rata: "right" });
  // Kepada / Dari / Tanggal
  teks("Bill To:", 107, 272, { size: 26, bold: true, font: '"Arial Black", ' + SANS });
  teks(d.billTo, 95, 322, { size: 33, maks: 400 });
  teks("From:", 645, 267, { size: 25, bold: true, rata: "center", font: '"Arial Black", ' + SANS });
  teks(d.toko ? toTitle(d.toko) : "", 663, 328, { size: 33, bold: true, rata: "center", maks: 330 });
  teks("Date", 967, 272, { size: 31 }); teks(d.tanggal, 1071, 272, { size: 33, bold: true, maks: 300 });
  teks("No hp :", 962, 328, { size: 31 }); teks(samarHp(d.hp), 1080, 328, { size: 31, maks: 300 });
  // Tabel
  g.fillStyle = PINK; g.fillRect(0, tTop, W, 88);
  teks("Description", 103, tTop + 59, { size: 28, bold: true });
  teks("Price", 616, tTop + 61, { size: 28, bold: true, rata: "center" });
  teks("Qty", 1001, tTop + 59, { size: 28, bold: true, rata: "center" });
  teks("Total", 1330, tTop + 58, { size: 28, bold: true, rata: "right" });
  let sub = 0;
  baris.forEach((r, i) => {
    const y = rTop + i * rowH, q = r.ongkir ? 1 : Number(r.qty) || 0, jml = Math.round((Number(r.harga) || 0) * (r.ongkir ? 1 : q));
    if (!r.ongkir) sub += jml;
    teks(`${i + 1}.${r.desc}`, 28, y + 56, { size: 33, bold: true, maks: 470 });
    teks(rpNota(r.harga), 616, y + 58, { size: 32, bold: true, rata: "center" });
    if (!r.ongkir) teks(String(r.qty), 1001, y + 60, { size: 32, bold: true, rata: "center" });
    teks(rpNota(jml), 1326, y + 58, { size: 32, bold: true, rata: "right" });
    garis(0, y + rowH, W - 10, y + rowH);
  });
  garis(0, rEnd + 40, W, rEnd + 40);
  // Ringkasan
  const yS = rEnd + 40;
  teks("Subtotal :", 1112, yS + 26, { size: 23, bold: true, warna: "#555", font: '"Arial Black", ' + SANS });
  teks(rpNota(sub), 1355, yS + 26, { size: 23, bold: true, warna: "#555", rata: "right" });
  teks("Disc", 1114, yS + 56, { size: 23, bold: true, warna: "#555", font: '"Arial Black", ' + SANS }); teks(":", 1194, yS + 56, { size: 23, bold: true, warna: "#555" });
  if (d.diskon) teks("-" + rpNota(d.diskon), 1355, yS + 56, { size: 23, bold: true, warna: "#555", rata: "right" });
  const total = Math.max(0, sub - (Number(d.diskon) || 0) + (Number(d.ongkir) || 0));
  const yB = yS + 100;
  g.fillStyle = PINK; g.fillRect(0, yB, W, 88);
  teks("payment method:" + (d.metode || ""), 100, yB + 50, { size: 34, bold: true, warna: ABU, font: '"Arial Black", ' + SANS, maks: 700 });
  teks("Grand Total:", 1145, yB + 54, { size: 34, bold: true, warna: ABU, rata: "right", font: '"Arial Black", ' + SANS });
  teks(rpNota(total), 1170, yB + 54, { size: 33, bold: true });
  if (d.dibayar != null && d.dibayar < total) teks(`Dibayar ${rpNota(d.dibayar)} · Sisa ${rpNota(total - d.dibayar)}`, 1355, yB + 120, { size: 22, bold: true, warna: "#b45309", rata: "right" });
  // Rekening & tanda tangan
  String(d.bank || "").split("\n").slice(0, 4).forEach((b, i) => teks(b, 86, yB + 145 + i * 33, { size: 25, bold: true, warna: ABU, font: '"Arial Black", ' + SANS, maks: 620 }));
  const yT = yB + 175;
  if (ttd) {
    const s = Math.min(280 / ttd.width, 100 / ttd.height);
    g.drawImage(ttd, 1232 - ttd.width * s / 2, yT - 8 - ttd.height * s, ttd.width * s, ttd.height * s);
  } else {
    const fontTtd = '"Brush Script MT", "Segoe Script", "Snell Roundhand", "Dancing Script", cursive';
    let uk = 44; g.font = `400 ${uk}px ${fontTtd}`;
    while (uk > 18 && g.measureText(d.ttdNama || "").width > 300) { uk -= 2; g.font = `400 ${uk}px ${fontTtd}`; }
    teks(d.ttdNama, 1232, yT - 22, { size: uk, warna: "#1e2a5a", rata: "center", font: fontTtd });
  }
  garis(1082, yT, 1380, yT, 2.5, "#444");
  teks(d.ttdJabatan || "", 1232, yT + 34, { size: 27, rata: "center", warna: "#222", maks: 300 });
  if (d.ttdNama) teks("TTE: " + d.ttdNama, 1232, yT + 60, { size: 16, rata: "center", warna: "#777", maks: 330 });
  return c;
}
/** Ukuran kertas nota (mm): lebar setengah A4 mendatar (210 mm), tinggi sebanding isi. */
const ukuranNota = c => [210, Math.round(210 * c.height / c.width * 10) / 10];
/** PDF satu halaman berisi gambar (JPEG) — tanpa pustaka tambahan. Ukuran halaman dalam mm. */
/** opsi.halaman = [lebar, tinggi] mm: gambar ditaruh seukuran asli di tengah atas halaman itu, dengan garis potong (untuk cetak dari HP). */
function buatPdf(kanvas, lebarMm, tinggiMm, opsi = {}){
  const jpg = atob(kanvas.toDataURL("image/jpeg", 0.92).split(",")[1]);
  const pt = mm => +(mm / 25.4 * 72).toFixed(2);
  const W = pt(lebarMm), H = pt(tinggiMm);
  const [PW, PH] = opsi.halaman ? opsi.halaman.map(pt) : [W, H];
  const X = opsi.halaman ? +((PW - W) / 2).toFixed(2) : 0, Y = opsi.halaman ? +(PH - pt(15) - H).toFixed(2) : 0;
  let isi = `q ${W} 0 0 ${H} ${X} ${Y} cm /Im0 Do Q`;
  if (opsi.halaman) { // garis potong di keempat sudut, sedikit di luar kartu
    const a = pt(2), b = pt(7), g = [];
    for (const [x, sx] of [[X, -1], [X + W, 1]]) for (const [y, sy] of [[Y, -1], [Y + H, 1]]) {
      g.push(`${x + sx * a} ${y} m ${x + sx * b} ${y} l S`, `${x} ${y + sy * a} m ${x} ${y + sy * b} l S`);
    }
    isi += `\n0.4 w 0 G ${g.join(" ")}`;
  }
  const obj = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    `<< /Type /XObject /Subtype /Image /Width ${kanvas.width} /Height ${kanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n${jpg}\nendstream`,
    `<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const pos = [];
  obj.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + pos.map(p => String(p).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf; // string biner (1 karakter = 1 byte)
}
function simpanPdf(nama, biner){
  if (NATIVE && NATIVE.simpanFile) { const lok = NATIVE.simpanFile(nama, "application/pdf", btoa(biner)); toast(lok ? `PDF tersimpan di ${lok}` : "Gagal menyimpan PDF"); return; }
  const u8 = new Uint8Array(biner.length); for (let i = 0; i < biner.length; i++) u8[i] = biner.charCodeAt(i);
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([u8], { type: "application/pdf" })); a.download = nama;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
/** Data nota awal dari transaksi (semua bisa diubah di layar nota). */
function dataNota(s){
  const t = B.toko;
  return {
    no: s.no, toko: judulStruk(s).judul, tagline: judulStruk(s).unit ? judulStruk(s).sub : (t.inv_tagline || ""), billTo: s.pelanggan && s.pelanggan !== "CUSTOMER" ? toTitle(s.pelanggan) : "", hp: s.hp || "",
    tanggal: tglID(s.tgl), rows: s.items.map(i => ({ desc: toTitle(i.nama), harga: i.harga, qty: i.qty })), ongkir: s.ongkir || 0, diskon: s.diskon || 0,
    metode: { Tunai: "Cash", Transfer: "Transfer", QRIS: "QRIS" }[s.metode] || s.metode, dibayar: s.bayar < s.total ? s.bayar : null,
    bank: t.inv_bank || "", ttdNama: t.inv_ttd_nama || "", ttdJabatan: t.inv_ttd_jabatan || "", ttdImg: t.inv_ttd || "",
  };
}
const versiApi = () => { try { return Number(JSON.parse(NATIVE.info()).api) || 0; } catch { return 0; } };
/** Layar nota: isian di atas (bisa diedit), pratinjau di bawah, lalu unduh gambar / cetak A4. */
function bukaNota(s){
  const d = dataNota(s);
  const baris = () => d.rows.map((r, i) => `<div class="row nota-baris" data-i="${i}"><input type="text" data-k="desc" value="${esc(r.desc)}" placeholder="Barang / jasa" style="flex:3 1 160px"><input type="number" data-k="harga" value="${r.harga}" placeholder="Harga" inputmode="numeric" style="flex:1 1 90px"><input type="number" data-k="qty" value="${r.qty}" placeholder="Qty" inputmode="decimal" style="flex:0 1 64px"><button type="button" class="btn ghost sm" data-hapus="${i}" aria-label="Hapus baris">✕</button></div>`).join("");
  modal(`<h3>📄 Nota ${esc(s.no)}</h3>
    <div class="nota-edit stack">
      <div class="row"><label class="f grow">Bill To (kepada)<input type="text" id="nBill" value="${esc(d.billTo)}"></label><label class="f grow">No HP<input type="tel" id="nHp" value="${esc(d.hp)}"></label></div>
      <div class="row"><label class="f grow">Tanggal<input type="text" id="nTgl" value="${esc(d.tanggal)}"></label><label class="f grow">No. nota<input type="text" id="nNo" value="${esc(d.no)}"></label></div>
      <div class="small muted">Barang (Deskripsi · Harga · Qty)</div>
      <div id="nRows" class="stack" style="gap:6px">${baris()}</div>
      <button type="button" class="btn sm" id="nTambah">+ Tambah baris</button>
      <div class="row"><label class="f grow">Ongkir<input type="number" id="nOng" value="${d.ongkir || ""}" inputmode="numeric"></label><label class="f grow">Diskon<input type="number" id="nDisc" value="${d.diskon || ""}" inputmode="numeric"></label><label class="f grow">Payment method<input type="text" id="nMet" value="${esc(d.metode)}"></label></div>
      <label class="f">Info rekening<textarea id="nBank" rows="2">${esc(d.bank)}</textarea></label>
      <div class="row"><label class="f grow">Penanda tangan<input type="text" id="nTtdN" value="${esc(d.ttdNama)}"></label><label class="f grow">Jabatan<input type="text" id="nTtdJ" value="${esc(d.ttdJabatan)}"></label></div>
      ${d.ttdImg ? "" : `<p class="small muted" style="margin:0">Tanda tangan elektronik belum dibuat — nama ditulis miring. Buat tanda tangan di Pengaturan → Nota / Invoice.</p>`}
    </div>
    <div class="nota-pratinjau"><canvas id="nCv"></canvas></div>
    <div class="actions" style="flex-wrap:wrap"><button class="btn" data-close>Tutup</button><button class="btn" id="nUnduh" type="button">Unduh gambar</button><button class="btn" id="nPdf" type="button">Unduh PDF</button><button class="btn pri" id="nCetak" type="button">Cetak nota</button></div>`, m => {
    m.closest(".modal")?.classList.add("modal-lebar");
    let kanvas = null, t;
    const baca = () => {
      d.billTo = $("#nBill", m).value; d.hp = $("#nHp", m).value; d.tanggal = $("#nTgl", m).value; d.no = $("#nNo", m).value;
      d.ongkir = num($("#nOng", m).value); d.diskon = num($("#nDisc", m).value); d.metode = $("#nMet", m).value; d.bank = $("#nBank", m).value;
      d.ttdNama = $("#nTtdN", m).value; d.ttdJabatan = $("#nTtdJ", m).value;
      $$(".nota-baris", m).forEach(r => { const x = d.rows[+r.dataset.i]; if (!x) return; x.desc = $('[data-k="desc"]', r).value; x.harga = num($('[data-k="harga"]', r).value); x.qty = $('[data-k="qty"]', r).value; });
    };
    const gambar = async () => {
      baca(); kanvas = await gambarNota(d);
      const cv = $("#nCv", m); if (!cv) return;
      cv.width = kanvas.width; cv.height = kanvas.height; cv.getContext("2d").drawImage(kanvas, 0, 0);
    };
    const nanti = () => { clearTimeout(t); t = setTimeout(gambar, 250); };
    const pasangBaris = () => {
      $$(".nota-baris input", m).forEach(i => i.oninput = nanti);
      $$("[data-hapus]", m).forEach(b => b.onclick = () => { baca(); d.rows.splice(+b.dataset.hapus, 1); $("#nRows", m).innerHTML = baris(); pasangBaris(); gambar(); });
    };
    $$(".nota-edit > .row input, .nota-edit textarea, #nBill, #nHp", m).forEach(i => i.oninput = nanti);
    pasangBaris();
    $("#nTambah", m).onclick = () => { baca(); d.rows.push({ desc: "", harga: 0, qty: 1 }); $("#nRows", m).innerHTML = baris(); pasangBaris(); gambar(); };
    $("#nUnduh", m).onclick = async () => {
      await gambar(); const url = kanvas.toDataURL("image/png"), nama = `nota-${(d.no || "rich-gallery").replace(/[^\w-]+/g, "-")}.png`;
      if (NATIVE && NATIVE.simpanFile) { const lok = NATIVE.simpanFile(nama, "image/png", url.split(",")[1]); toast(lok ? `Tersimpan di ${lok}` : "Gagal menyimpan gambar"); return; }
      const a = document.createElement("a"); a.href = url; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
    };
    $("#nPdf", m).onclick = async () => {
      await gambar();
      const [pw, ph] = ukuranNota(kanvas), nama = `nota-${(d.no || "rich-gallery").replace(/[^\w-]+/g, "-")}.pdf`;
      simpanPdf(nama, buatPdf(kanvas, pw, ph));
    };
    $("#nCetak", m).onclick = async () => {
      await gambar();
      // Setengah A4: lebar 210 mm, tinggi mengikuti isi nota (± 148 mm untuk 1 barang)
      const [pw, ph] = ukuranNota(kanvas);
      if (NATIVE && !NATIVE.cetakUkuran) return toast("Cetak nota butuh aplikasi versi terbaru (1.8.0). Sementara pakai Unduh PDF.");
      $("#page-style").textContent = `@page{size:${pw}mm ${ph}mm;margin:0}`;
      $("#print-area").innerHTML = `<img src="${kanvas.toDataURL("image/png")}" alt="" style="width:${pw}mm;height:${ph}mm;display:block">`;
      $("#print-area").classList.add("a4");
      setTimeout(() => { if (NATIVE) NATIVE.cetakUkuran(pw, ph); else cetakBrowser(); setTimeout(() => $("#print-area").classList.remove("a4"), 1500); }, 120);
    };
    gambar();
  });
}

/* ================= barcode ================= */
const labelBarcode = (x, jenis) => eanValid(x.barcode || "") ? x.barcode : barcodeDefault(jenis, x.kode);
function cariScan(kode){
  const k = String(kode).trim(), up = k.toUpperCase();
  for (const [jenis, arr] of [["produk", B.produk], ["bahan", B.bahan]]) {
    const x = arr.find(i => i.barcode === k) || arr.find(i => barcodeDefault(jenis, i.kode) === k);
    if (x) return { jenis, x };
  }
  const p = B.produk.find(i => i.kode === up); if (p) return { jenis: "produk", x: p };
  const b = B.bahan.find(i => i.kode === up); if (b) return { jenis: "bahan", x: b };
  return null;
}
function cetakLabel(daftar){ // [{x, jenis, n}]
  const mm = D.kertas == 80 ? 80 : 58, cw = mm == 80 ? 72 : 48, w = lebar();
  if (D.modeCetak === "rawbt" || D.modeCetak === "langsung" || D.modeCetak === "bt") {
    let s = ESC + "@";
    daftar.forEach(({ x, jenis, n }) => { const bc = labelBarcode(x, jenis); for (let i = 0; i < n; i++) {
      s += ESC + "a\x01" + ESC + "E\x01" + ascii(x.nama).slice(0, w) + "\n" + ESC + "E\x00";
      if (jenis === "produk" && x.harga) s += "Rp" + angka(x.harga) + "\n";
      s += GS + "h\x50" + GS + "w\x02" + GS + "H\x02" + GS + "f\x00" + GS + "k\x43\x0D" + bc + "\n" + x.kode + "\n\n\n"; } });
    if (kirimEscpos(s + ESC + "a\x00" + GS + "V\x41\x03")) return;
  }
  $("#page-style").textContent = `@page{size:${mm}mm auto;margin:0}`;
  let html = "";
  daftar.forEach(({ x, jenis, n }) => { const bc = labelBarcode(x, jenis); for (let i = 0; i < n; i++) html += `<div style="width:${cw}mm;margin:0 ${(mm - cw) / 2}mm;padding:2mm 0 4mm;text-align:center;font-family:Arial,sans-serif;color:#000;break-inside:avoid;page-break-inside:avoid">
      <div style="font-weight:700;font-size:3.4mm;line-height:1.15">${esc(x.nama)}</div>
      ${jenis === "produk" && x.harga ? `<div style="font-size:3.4mm;font-weight:700">${rp(x.harga)}</div>` : ""}
      <div style="width:${Math.min(cw, 44)}mm;height:16mm;margin:1mm auto 0">${eanSVG(bc).replace("<svg ", '<svg style="width:100%;height:100%" ')}</div>
      <div style="font-size:2.6mm">${esc(x.kode)}</div></div>`; });
  $("#print-area").innerHTML = html;
  setTimeout(cetakHalaman, 60);
}
function modalLabel(awal){
  const baris = awal ? [awal] : [];
  modal(`<h3>Cetak label barcode</h3>
    <p class="small muted">Scan atau ketik barang, isi jumlah label, lalu cetak. Lebar kertas ${D.kertas} mm.</p>
    <div class="row"><label class="f grow">Barang<input type="text" id="lbI" list="lbList" placeholder="Ketik nama, kode, atau scan" autocomplete="off"></label><button class="btn" id="lbAdd" type="button" style="align-self:flex-end">Tambah</button></div>
    <datalist id="lbList">${[...B.produk.map(x => `<option value="${x.kode} · ${esc(x.nama)}">`), ...B.bahan.map(x => `<option value="BAHAN ${x.kode} · ${esc(x.nama)}">`)].join("")}</datalist>
    <div id="lbRows" class="stack" style="margin-top:10px"></div>
    <div class="actions"><button class="btn" data-close>Tutup</button><button class="btn pri" id="lbPrint">Cetak label</button></div>`, m => {
      const draw = () => { $("#lbRows", m).innerHTML = baris.length ? baris.map((r, i) => `<div class="row" style="border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:var(--surface)">
          <div style="width:110px;flex:0 0 auto;background:#fff;border-radius:4px;padding:2px">${eanSVG(labelBarcode(r.x, r.jenis), 30).replace("<svg ", '<svg style="width:100%;height:34px;display:block" ')}</div>
          <div style="flex:1;min-width:0"><div style="font-weight:600">${esc(r.x.nama)}</div><div class="code">${esc(labelBarcode(r.x, r.jenis))}</div></div>
          <input type="number" min="1" value="${r.n}" data-i="${i}" style="width:70px" aria-label="Jumlah label"><button class="btn ghost sm" data-x="${i}" type="button">Hapus</button></div>`).join("") : `<div class="empty">Belum ada barang.</div>`;
        $$("[data-i]", m).forEach(inp => inp.onchange = () => baris[+inp.dataset.i].n = Math.max(1, parseInt(inp.value, 10) || 1));
        $$("[data-x]", m).forEach(b => b.onclick = () => { baris.splice(+b.dataset.x, 1); draw(); }); };
      const tambahBaris = v => { v = v.trim(); if (!v) return;
        const isB = v.startsWith("BAHAN "), kode = (isB ? v.slice(6) : v).split("·")[0].trim();
        const hit = isB ? (() => { const x = B.bahan.find(i => i.kode === kode.toUpperCase()); return x && { jenis: "bahan", x }; })() : cariScan(kode);
        if (!hit) { toast("Barang tidak ditemukan"); return; }
        const ada = baris.find(r => r.x === hit.x); if (ada) ada.n++; else baris.push({ x: hit.x, jenis: hit.jenis, n: 1 });
        $("#lbI", m).value = ""; draw(); };
      $("#lbAdd", m).onclick = () => tambahBaris($("#lbI", m).value);
      $("#lbI", m).onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); tambahBaris(e.target.value); } };
      m._onScan = kode => tambahBaris(kode);
      $("#lbPrint", m).onclick = () => { if (!baris.length) { toast("Tambahkan barang dulu"); return; } cetakLabel(baris); };
      draw();
    });
}

/* Alat scan USB/Bluetooth mengetik sangat cepat lalu Enter. Ketikan cepat seperti itu dianggap hasil scan. */
let scanBuf = "", scanFirst = 0, scanLast = 0;
document.addEventListener("keydown", e => {
  const now = performance.now();
  if (e.key === "Enter") {
    const kode = scanBuf, cepat = kode.length >= 4 && (now - scanFirst) / kode.length < 45 && now - scanLast < 120;
    scanBuf = "";
    if (!cepat || !B) return;
    const el = document.activeElement;
    if (el && el.dataset && el.dataset.scan === "raw") { e.preventDefault(); toast("Barcode terbaca: " + kode); return; }
    e.preventDefault(); e.stopPropagation();
    if (el && typeof el.value === "string" && el.value.endsWith(kode)) { el.value = el.value.slice(0, -kode.length); el.dispatchEvent(new Event("input", { bubbles: true })); }
    onScan(kode.trim());
    return;
  }
  if (e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { if (now - scanLast > 80) { scanBuf = ""; scanFirst = now; } scanBuf += e.key; scanLast = now; }
}, true);
function onScan(kode){
  const m = $("#modalRoot .modal");
  if (m) { if (m._onScan) m._onScan(kode); else toast("Tutup jendela dulu sebelum scan"); return; }
  const hit = cariScan(kode);
  if (view === "kasir") {
    if (hit && hit.jenis === "produk") return tambahKeKeranjang(hit.x.id);
    if (hit) return toast(`${hit.x.nama} adalah bahan baku, bukan produk jual`);
    return tawarBaru(kode);
  }
  if (view === "produksi" || view === "mutasi") {
    const isProd = view === "produksi" || mBarang === "produk";
    if (!hit) return tawarBaru(kode);
    if ((hit.jenis === "produk") !== isProd) return toast(`${hit.x.nama} bukan ${isProd ? "produk jadi" : "bahan baku"}`);
    isiBarisScan(view === "produksi" ? "p" : "m", hit.x);
    return toast(`${hit.x.nama} +1`);
  }
  if (view === "opname") {
    if (!hit) return tawarBaru(kode);
    if (hit.jenis !== oJenis) { oJenis = hit.jenis; oDraft = {}; }
    oDraft[hit.x.id] = String(num(oDraft[hit.x.id] || 0) + 1); oQ = hit.x.kode; oKat = "SEMUA"; vOpname();
    return toast(`${hit.x.nama}: dihitung ${oDraft[hit.x.id]}`);
  }
  if (hit) { if (view !== "stok") { sJenis = hit.jenis; pindah("stok"); } return bukaItem(hit.jenis, hit.x.id); }
  tawarBaru(kode);
}
function isiBarisScan(pre, x){
  const rows = $$(`.${pre}row`), val = `${x.kode} · ${x.nama}`;
  const sama = rows.find(r => $(`.${pre}I`, r).value === val);
  if (sama) { const q = $(`.${pre}Q`, sama); q.value = num(q.value || 0) + 1; return; }
  let kosong = rows.find(r => !$(`.${pre}I`, r).value);
  if (!kosong) { $(pre === "p" ? "#pAddRow" : "#mAddRow").click(); kosong = $$(`.${pre}row`).pop(); }
  const inp = $(`.${pre}I`, kosong); inp.value = val; inp.dispatchEvent(new Event("input", { bubbles: true }));
  const q = $(`.${pre}Q`, kosong); if (!num(q.value)) q.value = 1;
}
function tawarBaru(kode){
  if (!isAdmin()) return toast(`Barcode ${kode} belum terdaftar. Minta admin menambahkan barangnya.`);
  modal(`<h3>Barcode belum terdaftar</h3><p>Barcode <b class="code" style="font-size:14px">${esc(kode)}</b> belum dimiliki barang mana pun.</p>
    <div class="actions"><button class="btn" data-close>Abaikan</button><button class="btn" id="nbB">Jadikan bahan baru</button><button class="btn pri" id="nbP">Jadikan produk baru</button></div>`, m => {
      $("#nbP", m).onclick = () => { closeModal(); editItem("produk", null, { barcode: kode }); };
      $("#nbB", m).onclick = () => { closeModal(); editItem("bahan", null, { barcode: kode }); };
    });
}

/* ================= layar masuk & setup ================= */
/** Tanda pembuat aplikasi (layar masuk, setup, dan bawah Pengaturan). */
const TAG_PEMBUAT = `<p class="tag-pembuat">Dibuat oleh <b>Yudsky Tech</b></p>`;
/** Tombol kirim form. e.submitter baru ada di Chrome 81+, WebView perangkat lama (mis. iMin) belum punya. */
const tombolKirim = e => e.submitter || e.target.querySelector('button[type="submit"]');
function tampilLogin(pesan = ""){
  if (DEMO) return tampilDemo(pesan);
  B = null; $("#cartbar").hidden = true; closeModal();
  $("#root").innerHTML = `<div class="auth"><form class="card" id="fLogin" autocomplete="on">
    <div class="merek"><img src="/logo.png" alt="Rich Gallery POS" width="128" height="128"></div>
    <div class="muted">Masuk untuk mulai bekerja</div>
    <label class="f">Nama<input type="text" id="lNama" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
    <label class="f">Password / PIN<input type="password" id="lPw" name="password" autocomplete="current-password" required></label>
    <div class="err" id="lErr">${esc(pesan)}</div>
    <button class="btn pri big" type="submit">Masuk</button>
    <p class="small muted" style="margin:0">Lupa PIN? Minta admin menggantinya di Pengaturan → Pengguna.</p>
    <div id="lWajah"></div>
    <div id="lAbsen"></div>
    <p class="small muted" style="margin:0;text-align:center;opacity:.7">${(() => { try { const i = JSON.parse(NATIVE.info()); return `Aplikasi ${esc(i.versi || "?")} · tampilan #${esc(String(i.web || "?"))}`; } catch { return ""; } })()}</p>${TAG_PEMBUAT}</form></div>`;
  // Perangkat kasir: karyawan bisa absen tanpa masuk
  if (LOKAL || tokenHpAbsen()) cekKiosk().then(K => { const w = $("#lWajah");
    if (w && K && K.boleh && K.wajah && Object.keys(K.wajah).length) { w.innerHTML = `<button class="btn big" id="lWajahBtn" type="button" style="width:100%">😊 Masuk dengan wajah</button>`; $("#lWajahBtn").onclick = masukWajah; } });
  if (LOKAL || tokenHpAbsen()) cekKiosk().then(K => { const d = $("#lAbsen"); if (!d || !K || !K.aktif) return;
    d.innerHTML = `<hr class="sep">` + panelAbsen(K, true);
    pasangJam(d);
    const bm = $("#lAbsenMasuk"); if (bm) bm.onclick = () => bukaAbsen("masuk");
    const bp = $("#lAbsenPulang"); if (bp) bp.onclick = () => bukaAbsen("pulang"); });
  $("#fLogin").onsubmit = async e => {
    e.preventDefault(); const btn = tombolKirim(e); btn.disabled = true; $("#lErr").textContent = ""; const label = btn.textContent; btn.textContent = "Memeriksa…";
    try { await api("POST", "/api/login", { nama: $("#lNama").value, password: $("#lPw").value }); await mulai(); }
    catch (err) { $("#lErr").textContent = err.message; btn.disabled = false; btn.textContent = label; }
  };
}
/** Masuk dengan wajah (karyawan, di perangkat yang diizinkan absen): kamera memindai, wajah dicocokkan di server. */
function masukWajah(){
  let stream = null, selesai = false;
  modal(`<h3>😊 Masuk dengan wajah</h3><div class="absen-kamera"><video id="mwV" autoplay playsinline muted></video><div id="mwKet" class="small muted">Menyalakan kamera & AI…</div></div>
    <div class="actions"><button class="btn" id="mwBatal" type="button">Batal</button></div>`, m => {
    const v = $("#mwV", m), ket = $("#mwKet", m);
    const matikan = () => { selesai = true; try { stream && stream.getTracks().forEach(t => t.stop()); } catch {} stream = null; };
    $("#mwBatal", m).onclick = () => { matikan(); closeModal(); };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        v.srcObject = stream; await v.play().catch(() => {}); await muatWajahAI();
        ket.textContent = "🤖 Hadapkan wajah ke kamera…";
        let gagal = 0;
        while (!selesai && document.body.contains(v)) {
          const w = 360, h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640)), c = document.createElement("canvas"); c.width = w; c.height = h;
          const g = c.getContext("2d"); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h);
          const ciri = await ciriWajah(c);
          if (ciri && !selesai) {
            try {
              const r = await api("POST", "/api/login-wajah", { alat: LOKAL ? undefined : tokenHpAbsen(), ciri });
              if (r.konfirmasi) { // akun admin: tanya dulu Ya / Tidak
                matikan();
                $(".sheet", m).innerHTML = `<h3>🔐 Masuk sebagai admin?</h3><p style="font-size:18px;margin:0">Wajah dikenali: <b>${esc(toTitle(r.nama))}</b> (admin)</p>
                  <p class="small muted" style="margin:0">Masuk ke akun admin? Pemberitahuan dikirim ke HP admin setiap masuk dengan wajah.</p>
                  <div class="actions"><button class="btn" id="mwTidak" type="button">Tidak</button><button class="btn pri" id="mwYa" type="button">Ya, masuk</button></div>`;
                $("#mwTidak", m).onclick = () => { closeModal(); toast("Dibatalkan"); };
                $("#mwYa", m).onclick = e2 => coba(async () => { const k = await api("POST", "/api/login-wajah/konfirmasi", { konfirmasi: r.konfirmasi }); closeModal(); toast(`Selamat datang, ${toTitle(k.nama)} 👋`); await mulai(); }, e2.target);
                return;
              }
              matikan(); closeModal(); toast(`Selamat datang, ${toTitle(r.nama)} 👋`); await mulai(); return;
            }
            catch (e) { if (/tidak aktif|diizinkan|Terlalu/i.test(e.message)) { ket.textContent = e.message; matikan(); return; } if (++gagal >= 4) { ket.textContent = e.message; matikan(); return; } }
          }
          await new Promise(r => setTimeout(r, 700));
        }
      } catch (e) { ket.textContent = e.name === "NotAllowedError" ? "Izin kamera ditolak." : "Kamera / AI tidak bisa dipakai: " + e.message; matikan(); }
    })();
  });
}
/** Perangkat kasir baru / habis dipasang ulang: langsung sambungkan ke server toko, semua data (barang, akun, stok) diambil dari server. */
function tampilSetupKasir(){
  $("#root").innerHTML = `<div class="auth"><form class="card" id="fKasir">
    <div class="merek"><img src="/logo.png" alt="Rich Gallery POS" width="128" height="128"></div>
    <div><b>Sambungkan perangkat kasir ini ke server toko.</b> <span class="muted">Barang, stok, akun karyawan, dan pengaturan otomatis diambil dari server. Masukkan akun <b>admin</b> yang dipakai di ${esc(SERVER_TOKO.replace("https://", ""))}.</span></div>
    <label class="f">Nama admin<input type="text" id="kNama" autocomplete="username" required maxlength="40"></label>
    <label class="f">Password admin<input type="password" id="kPw" autocomplete="current-password" required></label>
    <label class="f">Nama perangkat ini<input type="text" id="kAlat" value="iMin kasir" maxlength="40"></label>
    <div class="err" id="kErr"></div>
    <button class="btn pri big" type="submit">Sambungkan</button>
    <button class="btn ghost sm" id="kSendiri" type="button">Pakai tanpa server (buat admin baru)</button>${TAG_PEMBUAT}</form></div>`;
  $("#kSendiri").onclick = () => tampilSetup(true);
  $("#fKasir").onsubmit = async e => {
    e.preventDefault();
    const btn = tombolKirim(e); btn.disabled = true; $("#kErr").textContent = ""; const label = btn.textContent; btn.textContent = "Menghubungi server…";
    const nama = $("#kNama").value.trim(), password = $("#kPw").value;
    try {
      const st = await api("GET", "/api/status");
      // Akun admin sementara di perangkat (nama sama); password & akun lain langsung diganti dengan data server setelah tersambung.
      if (st.perluSetup) {
        const sem = { nama, password: "sementara-" + Math.random().toString(36).slice(2) + "A1" };
        try { localStorage.setItem("rg_setup_sementara", JSON.stringify(sem)); } catch {}
        await api("POST", "/api/setup", sem);
      }
      const isian = { url: SERVER_TOKO, nama, password, perangkat: $("#kAlat").value.trim() || "iMin kasir" };
      const selesai = async () => { await api("POST", "/api/cabang/sinkron").catch(() => {}); try { localStorage.removeItem("rg_setup_sementara"); } catch {} toast("Tersambung ke server toko"); await mulai(); };
      try { await api("POST", "/api/cabang/sambung", isian); }
      catch (err) {
        if (err.status !== 409 || !/belum ada di server/.test(err.message)) throw err;
        // Perangkat ini sudah punya transaksi sendiri (dibuat sebelum tersambung): tanyakan mau dikirim atau tidak.
        btn.disabled = false; btn.textContent = label;
        return modal(`<h3>Ada transaksi di perangkat ini</h3>
          <p style="margin:0">Perangkat ini punya transaksi yang belum ada di server (misalnya penjualan yang dicatat sebelum tersambung).</p>
          <div class="stack">
            <button class="btn pri big" id="kKirim" type="button">Kirim transaksi itu ke server, lalu sambungkan</button>
            <p class="small muted" style="margin:0">Disarankan. Penjualan ikut masuk laporan & stok server. Yang sudah ada di server tidak dikirim dua kali.</p>
            <button class="btn" id="kBuang" type="button">Sambungkan tanpa mengirim (transaksi di perangkat ini diabaikan)</button>
          </div>
          <div class="actions"><button class="btn" data-close>Batal</button></div>`, m => {
          $("#kKirim", m).onclick = e => coba(async () => { await api("POST", "/api/cabang/sambung", { ...isian, kirimLama: true }); closeModal(); await selesai(); }, e.target);
          $("#kBuang", m).onclick = e => konfirmasi("Abaikan transaksi di perangkat ini?", "Transaksi yang belum ada di server tidak akan masuk ke laporan server.", "Sambungkan", () => coba(async () => { await api("POST", "/api/cabang/sambung", { ...isian, paksa: true }); closeModal(); await selesai(); }));
        });
      }
      await selesai();
    } catch (err) {
      $("#kErr").textContent = err.message + (err.status === 401 ? "" : " — periksa internet / DNS Pribadi (dns.google), lalu coba lagi.");
      btn.disabled = false; btn.textContent = label;
    }
  };
}
function tampilSetup(sendiri = false){
  if (LOKAL && !sendiri) return tampilSetupKasir();
  $("#root").innerHTML = `<div class="auth"><form class="card" id="fSetup">
    <div class="merek"><img src="/logo.png" alt="Rich Gallery POS" width="128" height="128"></div>
    <div><b>Selamat datang.</b> <span class="muted">Buat akun admin pertama. Akun ini memegang laporan, pengaturan, dan akun karyawan.</span></div>
    <label class="f">Nama admin<input type="text" id="sNama" autocomplete="username" required maxlength="40"></label>
    <label class="f">Password (min. 8 karakter)<input type="password" id="sPw" autocomplete="new-password" required minlength="8"></label>
    <label class="f">Ulangi password<input type="password" id="sPw2" autocomplete="new-password" required></label>
    <div class="err" id="sErr"></div>
    <button class="btn pri big" type="submit">Buat akun admin</button>${TAG_PEMBUAT}</form></div>`;
  $("#fSetup").onsubmit = async e => {
    e.preventDefault();
    if ($("#sPw").value !== $("#sPw2").value) { $("#sErr").textContent = "Kedua password tidak sama"; return; }
    const btn = tombolKirim(e); btn.disabled = true; $("#sErr").textContent = ""; const label = btn.textContent; btn.textContent = "Membuat akun…";
    try { await api("POST", "/api/setup", { nama: $("#sNama").value, password: $("#sPw").value }); await mulai(); }
    catch (err) { $("#sErr").textContent = err.message; btn.disabled = false; btn.textContent = label; }
  };
}

/* ================= kerangka & navigasi ================= */
const ICON = {
  kasir: '<path d="M5 8h14l-1 11.2a2 2 0 0 1-2 1.8H8a2 2 0 0 1-2-1.8L5 8z" fill="currentColor" fill-opacity=".28"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/><path d="M9.5 14.5h5"/>',
  riwayat: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z" fill="currentColor" fill-opacity=".28"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  jasa: '<ellipse cx="9.5" cy="8" rx="4.3" ry="5" fill="currentColor" fill-opacity=".28"/><path d="M9.5 13l-1 1.6h2z"/><path d="M9.5 14.6c0 2.4 2 3.2 2 6.4"/><path d="M17.5 3.5v4M15.5 5.5h4M18.5 11v2.6M17.2 12.3h2.6"/>',
  buketuang: '<path d="M5.5 11.5h13L12 22z" fill="currentColor" fill-opacity=".28"/><rect x="3" y="3.2" width="10" height="6.4" rx="1.3" transform="rotate(-16 8 6.4)"/><rect x="11" y="3.2" width="10" height="6.4" rx="1.3" transform="rotate(16 16 6.4)" fill="currentColor" fill-opacity=".28"/><circle cx="16" cy="6.4" r="1.4"/><path d="M9.5 15.5h5"/>',
  promosi: '<path d="M4 10v4h3l7 4.5v-13L7 10z" fill="currentColor" fill-opacity=".28"/><path d="M17.5 9a4 4 0 0 1 0 6M20 6.5a7.5 7.5 0 0 1 0 11"/><path d="M7 14l1.2 5h2.3l-1-5"/>',
  konten: '<rect x="3" y="5" width="18" height="14" rx="4" fill="currentColor" fill-opacity=".28"/><path d="M10.2 9.2v5.6l4.6-2.8z" fill="currentColor"/>',
  idekonten: '<path d="M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.4 1.1 2.2h5c0-.8.3-1.6 1.1-2.2A6 6 0 0 0 12 3z" fill="currentColor" fill-opacity=".28"/><path d="M9.6 19h4.8M10.6 21.5h2.8"/><path d="M12 7.6v3.2M10.4 10.8h3.2"/>',
  struk: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z" fill="currentColor" fill-opacity=".28"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  belanja: '<path d="M6.2 7H20l-2.2 8H7.4z" fill="currentColor" fill-opacity=".28"/><path d="M3 4h2l2.2 11h10.6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  mitra: '<path d="M2.5 12.5l4-4 3 1 2.5-2 2.5 1 4-1.5 3 4" /><path d="M6.5 8.5l5 5.5c.8.8 2 .8 2.6 0l2.4-2.6" /><path d="M9.5 15.5l1.5 1.5c.7.7 1.8.7 2.4 0"/><path d="M2.5 12.5l3 3M21.5 13l-3 3"/><path d="M6.5 8.5l5 5.5c.8.8 2 .8 2.6 0l2.4-2.6-2.5-1-2.5 2-3-1z" fill="currentColor" fill-opacity=".28" stroke="none"/>',
  kurir: '<rect x="3" y="7.5" width="6" height="5" rx="1.2" fill="currentColor" fill-opacity=".28"/><circle cx="6" cy="17" r="2.6"/><circle cx="18" cy="17" r="2.6"/><path d="M8.6 17h6.2l2.2-6h-3.8"/><path d="M14 6h2.6l1.9 5"/><path d="M3 12.5h6l2.2 4"/>',
  produksi: '<g fill="currentColor" fill-opacity=".28"><circle cx="12" cy="5" r="3"/><circle cx="16.4" cy="8.2" r="3"/><circle cx="14.7" cy="13.2" r="3"/><circle cx="9.3" cy="13.2" r="3"/><circle cx="7.6" cy="8.2" r="3"/></g><circle cx="12" cy="9.4" r="1.8" fill="currentColor"/><path d="M12 16.4V22"/>',
  stok: '<path d="M4 7.5l8-4 8 4-8 4z" fill="currentColor" fill-opacity=".28"/><path d="M4 7.5v9l8 4 8-4v-9"/><path d="M12 11.5v9"/><path d="M8 5.5l8 4"/>',
  mutasi: '<path d="M7.5 4v15M7.5 19l-3.2-3.2M7.5 19l3.2-3.2"/><path d="M16.5 20V5M16.5 5l-3.2 3.2M16.5 5l3.2 3.2"/>',
  opname: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.5" fill="currentColor" fill-opacity=".28"/><rect x="9" y="2.8" width="6" height="3.4" rx="1.2"/><path d="M8.8 12.2l2.1 2.1 4.3-4.3M9 17.5h6"/>',
  biaya: '<rect x="3" y="6.5" width="18" height="13" rx="3" fill="currentColor" fill-opacity=".28"/><path d="M15.5 13h5.5"/><circle cx="16.8" cy="13" r=".9" fill="currentColor"/><path d="M6.5 6.5l8.5-3.2 1.3 3.2"/>',
  laporan: '<rect x="4" y="11" width="4" height="9" rx="1.2" fill="currentColor" fill-opacity=".28"/><rect x="10" y="5" width="4" height="15" rx="1.2" fill="currentColor" fill-opacity=".28"/><rect x="16" y="14" width="4" height="6" rx="1.2" fill="currentColor" fill-opacity=".28"/>',
  pesanan: '<rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="currentColor" fill-opacity=".28"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 14.8l2 2 4-4"/>',
  absenku: '<circle cx="12" cy="13.5" r="7.5" fill="currentColor" fill-opacity=".28"/><path d="M12 9.6v4l2.8 1.8"/><path d="M9.5 2.6h5M12 2.6v3.4M18.4 6.6l1.4-1.4"/>',
  absen: '<rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="currentColor" fill-opacity=".28"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="13.6" r="1.8"/><path d="M8.8 18.6c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4"/>',
  gaji: '<rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="currentColor" fill-opacity=".28"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  atur: '<path d="M10.3 3h3.4l.5 2.4 1.9.8 2-1.4 2.4 2.4-1.4 2 .8 1.9 2.4.5v3.4l-2.4.5-.8 1.9 1.4 2-2.4 2.4-2-1.4-1.9.8-.5 2.4h-3.4l-.5-2.4-1.9-.8-2 1.4-2.4-2.4 1.4-2-.8-1.9L3 13.7v-3.4l2.4-.5.8-1.9-1.4-2 2.4-2.4 2 1.4 1.9-.8z" fill="currentColor" fill-opacity=".28"/><circle cx="12" cy="12" r="3"/>',
};
const SEMUA_VIEW = [["beranda", "Menu utama"], ["kasir", "Kasir"], ["absenku", "Absen"], ["pesanan", "Pesanan"], ["jasa", "Jasa"], ["buketuang", "Buket uang"], ["kurir", "Kurir"], ["mitra", "Mitra"], ["belanja", "Belanja"], ["riwayat", "Transaksi"], ["produksi", "Produksi"], ["stok", "Stok"], ["mutasi", "Masuk/Keluar"], ["opname", "Opname"], ["biaya", "Pengeluaran", 1], ["laporan", "Laporan", 1], ["absen", "Rekap Absen", 1], ["gaji", "Gaji", 1], ["konten", "Konten", 1], ["idekonten", "Ide konten"], ["promosi", "Promosi"], ["atur", "Pengaturan"]];
const daftarView = () => SEMUA_VIEW.filter(v => (!v[2] || isAdmin()) && (v[0] !== "absen" || (B && B.toko.absen_aktif))
  && (v[0] !== "absenku" || (kioskInfo && kioskInfo.aktif))
  && (v[0] !== "promosi" || isAdmin() || (B && B.toko.promosi_pic && B.toko.promosi_pic === B.me.id)));
let view = "beranda";
function shell(){
  $("#root").innerHTML = `<div class="app">
    <header class="topbar">
      <button class="brand" id="tbBrand" type="button" aria-haspopup="dialog" title="Akun, pengaturan & menu admin"><img src="/monogram.png" alt="" width="34" height="34"><span class="brand-teks"><h1>${esc(toTitle(B.toko.nama_toko))}<svg class="brand-panah" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></h1><small>${esc(toTitle(B.me.nama))} · ${isAdmin() ? "Admin" : "Karyawan"}</small></span></button>
      <span class="sp"></span>
      ${isAdmin() ? `<span class="sync-dot" id="syncDot" title="Status sinkron Google Sheet"></span>` : ""}${LOKAL ? `<button class="sync-chip" id="syncChip" type="button" hidden></button>` : ""}
      <span class="tb-kanan" id="tbKanan"></span>
    </header>
    <nav class="tabs" id="tabs"></nav>
    <div class="kolom-isi">
      <div class="kasir-bar" id="tbBesar"></div>
      <main id="main"></main>
    </div></div>`;
  $("#tbBrand").onclick = menuAkun;
  if (isAdmin() || LOKAL) { cekSync(); clearInterval(window.__rgCekSync); window.__rgCekSync = setInterval(cekSync, 30_000); }
}
/** Perangkat kasir: tanda jelas bila ada transaksi yang belum terkirim / ditolak server pusat (untuk semua pengguna). */
async function cekKirimCabang(){
  const chip = $("#syncChip"); if (!chip) return;
  const c = await api("GET", "/api/cabang/ringkas").catch(() => null);
  if (!c || !c.aktif) { chip.hidden = true; return; }
  const lama = c.menunggu && c.terakhir && Date.now() - Date.parse(c.terakhir) > 10 * 60_000;
  chip.hidden = !(c.ditolak || c.menunggu);
  chip.className = "sync-chip " + (c.ditolak || lama || c.galat ? "bad" : "warn");
  chip.textContent = c.ditolak ? `⚠️ ${c.ditolak} transaksi ditolak server` : `⏳ ${c.menunggu} belum terkirim${c.galat ? " (offline)" : ""}`;
  chip.onclick = () => modal(`<h3>Sinkron ke server pusat</h3>
    <p style="margin:0">${c.menunggu ? `<b>${c.menunggu} transaksi</b> masih tersimpan di perangkat ini dan belum masuk ke server, jadi belum terlihat di laporan server dan stok server belum berkurang.` : "Semua transaksi baru sudah terkirim."}</p>
    ${c.galat ? `<p class="small" style="color:var(--bad);margin:0">Kendala: ${esc(c.galat)}</p><p class="small muted" style="margin:0">Periksa internet / WiFi perangkat ini. Transaksi aman tersimpan di perangkat dan akan terkirim otomatis begitu tersambung.</p>` : ""}
    ${c.ditolak ? `<p class="small" style="color:var(--bad);margin:0"><b>${c.ditolak} transaksi ditolak server</b>. Data tetap tersimpan di perangkat ini. ${isAdmin() ? "Tekan <b>Kirim ulang</b>, atau lihat rinciannya di Pengaturan → Server pusat." : "Minta admin menekan Kirim ulang."}</p>` : ""}
    <div class="actions"><button class="btn" data-close>Tutup</button>${c.ditolak && isAdmin() ? `<button class="btn" id="scUlang" type="button">Kirim ulang yang ditolak</button>` : ""}<button class="btn pri" id="scGo" type="button">Sinkron sekarang</button></div>`, m => {
    $("#scGo", m).onclick = e => coba(async () => { const r = await api("POST", "/api/cabang/sinkron"); closeModal(); await muatUlang(); render(); toast(r.galatTerakhir ? "Belum terkirim: " + r.galatTerakhir : r.menunggu ? `${r.menunggu} masih menunggu` : r.ditolak ? `${r.ditolak} masih ditolak` : "Semua sudah terkirim"); }, e.target);
    const u = $("#scUlang", m); if (u) u.onclick = e => coba(async () => { const r = await api("POST", "/api/cabang/kirim-ulang"); closeModal(); await muatUlang(); render(); toast(r.ditolak ? `${r.ditolak} masih ditolak: ${(r.ditolakDaftar[0] || {}).galat || ""}` : `${r.dikirimUlang} transaksi berhasil dikirim ulang`); }, e.target);
  });
}
async function cekSync(){
  cekKirimCabang().catch(() => {});
  if (!isAdmin()) return;
  try {
    if (LOKAL) { // perangkat cabang: lampu menunjukkan kiriman ke server pusat
      const c = await api("GET", "/api/cabang"); const d = $("#syncDot");
      if (d && c.aktif) {
        d.className = "sync-dot " + (c.menunggu ? "pending" : "ok");
        d.title = c.menunggu ? `${c.menunggu} transaksi menunggu dikirim ke server pusat${c.galatTerakhir ? " · " + c.galatTerakhir : ""}` : "Semua transaksi sudah terkirim ke server pusat";
        return;
      }
    }
  } catch {}
  try { const s = await api("GET", "/api/sync"); const d = $("#syncDot"); if (!d) return;
    d.className = "sync-dot " + (!s.aktif ? "" : s.galat && s.menunggu ? "pending" : s.menunggu ? "pending" : "ok");
    d.title = !s.aktif ? "Sinkron Google Sheet belum diatur" : s.menunggu ? `${s.menunggu} baris menunggu dikirim${s.galat ? " · galat: " + s.galat : ""}` : "Semua data sudah terkirim ke Google Sheet"; } catch {}
}
/* Warna tiap menu (ala Shopee: ikon berwarna di kotak lembut, mudah dibedakan). */
const WARNA_MENU = { kasir: "#ee4d2d", absenku: "#16a34a", pesanan: "#2563eb", jasa: "#9333ea", buketuang: "#059669", kurir: "#0d9488", mitra: "#4f46e5",
  belanja: "#f97316", riwayat: "#d97706", idekonten: "#eab308", produksi: "#db2777", stok: "#a16207", mutasi: "#0891b2", opname: "#65a30d", biaya: "#dc2626", laporan: "#1d4ed8",
  absen: "#7c3aed", gaji: "#047857", konten: "#e11d48", promosi: "#c026d3", atur: "#64748b", menu: "#8e1d4b" };
ICON.menu = '<rect x="4" y="4" width="7" height="7" rx="2.2" fill="currentColor" fill-opacity=".28"/><rect x="13" y="4" width="7" height="7" rx="2.2"/><rect x="4" y="13" width="7" height="7" rx="2.2"/><rect x="13" y="13" width="7" height="7" rx="2.2" fill="currentColor" fill-opacity=".28"/>';
const ikonMenu = k => `<span class="ic" style="--c:${WARNA_MENU[k] || "#8e1d4b"};--cs:${WARNA_MENU[k] || "#8e1d4b"}1f"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ""}</svg></span>`;
/* ---- Tata letak tombol (bisa diubah per pengguna di HP ini): 2 tombol besar, ≤3 tombol pojok kanan atas, urutan menu bawah ---- */
const TATA_BAWAAN = { besar: ["kasir", "pesanan"], atas: ["absenku", "riwayat"], urut: [] }; // menu utama = 5 unit; menu lain punya tombol 🏠 Utama / geser
const SUB_BESAR = { kasir: "Jual & bayar", pesanan: "Ambil & antar", riwayat: "Riwayat jual", jasa: "Pesanan jasa", buketuang: "Isi & jasa", kurir: "Antar pesanan", belanja: "Belanja online", produksi: "Catat buatan", stok: "Stok barang", absenku: "Masuk & pulang", idekonten: "Ide video", promosi: "Rencana promo", laporan: "Ringkasan", biaya: "Uang keluar", gaji: "Gaji karyawan", mitra: "Kontak mitra" };
const kunciTata = () => "rg_tata3_" + ((B && B.me && B.me.id) || 0);
function tataTombol(){
  let t = {}; try { t = JSON.parse(localStorage.getItem(kunciTata()) || "{}") || {}; } catch {}
  const ada = k => SEMUA_VIEW.some(v => v[0] === k) && k !== "atur";
  const besar = (Array.isArray(t.besar) ? t.besar : TATA_BAWAAN.besar).filter(ada).slice(0, 2);
  const atas = (Array.isArray(t.atas) ? t.atas : TATA_BAWAAN.atas).filter(k => ada(k) && !besar.includes(k)).slice(0, 3);
  return { besar, atas, urut: Array.isArray(t.urut) ? t.urut.filter(ada) : [] };
}
const simpanTata = t => { try { localStorage.setItem(kunciTata(), JSON.stringify(t)); } catch {} };
const bolehLihat = k => k === "absenku" ? !!(kioskInfo && kioskInfo.boleh) : daftarView().some(v => v[0] === k);
const namaView = k => (SEMUA_VIEW.find(v => v[0] === k) || [k, k])[1];
const svgIkon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k === "riwayat" ? "struk" : k] || ICON[k] || ""}</svg>`;
/** Gambar tombol besar & pojok kanan atas sesuai tata letak. */
function renderPintasan(){
  const T = tataTombol(), kb = $("#tbBesar"), kn = $("#tbKanan"); if (!kb || !kn) return;
  const besar = T.besar.filter(bolehLihat), atas = T.atas.filter(bolehLihat);
  kb.hidden = !besar.length;
  kb.innerHTML = besar.map(k => `<button class="kasir-besar kb-${k}" data-pv="${k}" type="button" aria-label="${esc(namaView(k))}" style="--c:${WARNA_MENU[k] || "#8e1d4b"}"><span class="ic">${svgIkon(k)}</span><span class="kb-teks"><b>${esc(namaView(k))}</b><small>${esc(SUB_BESAR[k] || "Buka menu")}</small></span></button>`).join("");
  kn.innerHTML = atas.map(k => `<button class="tb-btn tb-${k}" data-pv="${k}" type="button" title="${esc(namaView(k))}" aria-label="${esc(namaView(k))}" style="--c:${WARNA_MENU[k] || "#8e1d4b"}"><span class="ic">${svgIkon(k)}</span><span>${esc(k === "absenku" ? "Absen" : namaView(k))}</span></button>`).join("");
  $$("[data-pv]", kb).concat($$("[data-pv]", kn)).forEach(b => { b.classList.toggle("on", view === b.dataset.pv); b.onclick = () => { if (b.dataset.pv === "kasir" && view !== "kasir") { posUnit = ""; posKat = "SEMUA"; } pindah(b.dataset.pv); }; });
}
const diAtas = () => { const T = tataTombol(); return ["beranda", "kasir", ...T.besar, ...T.atas, "atur"]; }; // tidak diulang di deretan menu
/** Atur posisi tombol: pilih menu untuk 2 tombol besar & tombol pojok kanan atas, dan urutan menu bawah (ukuran tetap). */
function aturTata(){
  let T = tataTombol();
  const pilihan = SEMUA_VIEW.filter(v => v[0] !== "atur" && (!v[2] || isAdmin()));
  const opsi = (pilih, kosong) => `${kosong ? `<option value="">— kosong —</option>` : ""}${pilihan.map(([k, l]) => `<option value="${k}" ${pilih === k ? "selected" : ""}>${esc(l)}</option>`).join("")}`;
  const gambar = m => {
    const sisa = daftarView().filter(v => ![...T.besar, ...T.atas, "atur"].includes(v[0]) && !v[2]).map(v => v[0]);
    const urut = [...T.urut.filter(k => sisa.includes(k)), ...sisa.filter(k => !T.urut.includes(k))];
    $("#ttIsi", m).innerHTML = `
      <div class="f"><span>🟪 Tombol besar (di bawah bar atas)</span><div class="row" style="gap:8px">
        <select data-tb="0" style="flex:1">${opsi(T.besar[0], true)}</select><button class="btn sm" id="ttTukar" type="button" title="Tukar posisi">⇄</button><select data-tb="1" style="flex:1">${opsi(T.besar[1], true)}</select></div></div>
      <div class="f"><span>🔶 Tombol pojok kanan atas (maks. 3, kiri → kanan)</span><div class="row" style="gap:8px">${[0, 1, 2].map(i => `<select data-ta="${i}" style="flex:1;min-width:90px">${opsi(T.atas[i], true)}</select>`).join("")}</div></div>
      <div class="f"><span>⬇️ Urutan menu bawah</span><div class="list">${urut.map((k, i) => `<div class="li" style="align-items:center;gap:10px">${ikonMenu(k)}<span style="flex:1">${esc(namaView(k))}</span>
        <button class="btn sm ghost" data-naik="${i}" type="button" ${i ? "" : "disabled"} aria-label="Naik">▲</button><button class="btn sm ghost" data-turun="${i}" type="button" ${i < urut.length - 1 ? "" : "disabled"} aria-label="Turun">▼</button></div>`).join("")}</div></div>`;
    const baca = () => {
      const besar = $$("[data-tb]", m).map(x => x.value).filter(Boolean), atas = $$("[data-ta]", m).map(x => x.value).filter(Boolean);
      T = { besar: [...new Set(besar)], atas: [...new Set(atas)].filter(k => !besar.includes(k)), urut };
    };
    $$("[data-tb],[data-ta]", m).forEach(x => x.onchange = () => { baca(); gambar(m); });
    $("#ttTukar", m).onclick = () => { T.besar = [T.besar[1], T.besar[0]].filter(Boolean); gambar(m); };
    $$("[data-naik]", m).forEach(x => x.onclick = () => { const i = +x.dataset.naik; [urut[i - 1], urut[i]] = [urut[i], urut[i - 1]]; T.urut = urut; gambar(m); });
    $$("[data-turun]", m).forEach(x => x.onclick = () => { const i = +x.dataset.turun; [urut[i + 1], urut[i]] = [urut[i], urut[i + 1]]; T.urut = urut; gambar(m); });
    T.urut = urut;
  };
  modal(`<div class="modal-kepala"><h3>✏️ Atur posisi tombol</h3>${tombolTutup()}</div>
    <p class="small muted" style="margin:0 0 10px">Ukuran & bentuk tombol tetap; yang diatur hanya menu mana yang ada di tiap tempat dan urutannya. Tersimpan untuk akun ini di perangkat ini.</p>
    <div id="ttIsi" class="stack"></div>
    <div class="actions"><button class="btn ghost" id="ttReset" type="button">Kembalikan bawaan</button><button class="btn pri" id="ttOk" type="button">Simpan</button></div>`, m => {
    gambar(m);
    $("#ttReset", m).onclick = () => { T = { ...TATA_BAWAAN, besar: [...TATA_BAWAAN.besar], atas: [...TATA_BAWAAN.atas], urut: [] }; gambar(m); };
    $("#ttOk", m).onclick = () => { simpanTata(T); closeModal(); renderNav(); toast("Posisi tombol disimpan"); };
  });
}
/** Ketuk nama toko: akun, menu khusus admin, pengaturan, keluar. */
function menuAkun(){
  const adminV = daftarView().filter(v => v[2]);
  modal(`<div class="akun-kepala"><img src="/monogram.png" alt="" width="52" height="52"><div style="flex:1;min-width:0"><b>${esc(toTitle(B.toko.nama_toko))}</b><div class="small muted">${esc(toTitle(B.me.nama))} · <span class="pill ${isAdmin() ? "ok" : "mut"}">${isAdmin() ? "ADMIN" : "KARYAWAN"}</span></div></div>${tombolTutup()}</div>
    ${adminV.length ? `<div class="small muted" style="font-weight:700;margin:4px 0 6px">🔒 Menu admin</div><div class="menu-grid">${adminV.map(([k, l]) => `<button type="button" data-g="${k}" class="${view === k ? "on" : ""}">${ikonMenu(k)}<span>${esc(l)}</span></button>`).join("")}</div>` : ""}
    <div class="list" style="margin-top:12px">
      <button class="li akun-baris" id="akSemua" type="button">${ikonMenu("menu")}<span style="flex:1">Semua menu</span><span class="muted">›</span></button>
      <button class="li akun-baris" data-g="atur" type="button">${ikonMenu("atur")}<span style="flex:1">Pengaturan</span><span class="muted">›</span></button>
      <button class="li akun-baris" id="akTata" type="button"><span class="ic" style="--c:#7c3aed"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/></svg></span><span style="flex:1">Atur posisi tombol</span><span class="muted">›</span></button>
      <button class="li akun-baris keluar" id="akKeluar" type="button"><span class="ic" style="--c:#dc2626"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg></span><span style="flex:1">Keluar (logout)</span></button></div>`, m => {
    $$("[data-g]", m).forEach(b => b.onclick = () => { closeModal(); pindah(b.dataset.g); });
    $("#akTata", m).onclick = () => { closeModal(); aturTata(); };
    $("#akSemua", m).onclick = () => { closeModal(); semuaMenu(); };
    $("#akKeluar", m).onclick = () => konfirmasi("Keluar dari akun?", `Anda akan keluar dari akun ${toTitle(B.me.nama)}. Keranjang yang belum dibayar dikosongkan.`, "Keluar", async () => { await api("POST", "/api/logout").catch(() => {}); resetCart(); tampilLogin(); });
  });
}
/* Tekan lama ikon menu bawah (± ½ detik) lalu geser untuk memindah posisinya. Urutan tersimpan seperti di "Atur posisi tombol". */
const geserNav = { baruSaja: false };
function pasangGeserNav(){
  const nav = $("#tabs"); if (!nav || nav.dataset.geser) return; nav.dataset.geser = "1";
  let timer = 0, btn = null, aktif = false, x0 = 0, y0 = 0, gulir = 0;
  const datar = () => getComputedStyle(nav).flexDirection !== "column";
  const titik = e => { const t = e.touches ? e.touches[0] || e.changedTouches[0] : e; return { x: t.clientX, y: t.clientY }; };
  const posisiAlami = () => { const r = btn.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(btn).transform); return { x: r.left + r.width / 2 - m.m41, y: r.top + r.height / 2 - m.m42 }; };
  const ikuti = p => { const a = posisiAlami(); btn.style.transform = datar() ? `translateX(${p.x - a.x}px) scale(1.12)` : `translateY(${p.y - a.y}px) scale(1.12)`; };
  const mulai = e => {
    const b = e.target.closest("button[data-v]"); if (!b || (e.button != null && e.button !== 0)) return;
    btn = b; const p = titik(e); x0 = p.x; y0 = p.y;
    clearTimeout(timer); timer = setTimeout(() => {
      aktif = true; nav.classList.add("menggeser"); btn.classList.add("diangkat");
      try { navigator.vibrate && navigator.vibrate(25); } catch {}
      toast("Geser ke posisi yang diinginkan, lalu lepas");
    }, 450);
  };
  const gerak = e => {
    if (!btn) return; const p = titik(e);
    if (!aktif) { if (Math.abs(p.x - x0) > 8 || Math.abs(p.y - y0) > 8) { clearTimeout(timer); btn = null; } return; }
    if (e.cancelable) e.preventDefault();
    const h = datar(), item = $$("button[data-v]", nav).filter(x => x !== btn);
    for (const x of item) {
      const r = x.getBoundingClientRect(), c = h ? r.left + r.width / 2 : r.top + r.height / 2, v = h ? p.x : p.y;
      const a = posisiAlami(), sayaC = h ? a.x : a.y;
      if (c > sayaC && v > c && x.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_PRECEDING) { x.after(btn); break; }
      if (c < sayaC && v < c && x.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING) { x.before(btn); break; }
    }
    ikuti(p);
    // gulir otomatis di dekat tepi
    const r = nav.getBoundingClientRect(); cancelAnimationFrame(gulir);
    const dorong = h ? (p.x < r.left + 40 ? -8 : p.x > r.right - 40 ? 8 : 0) : (p.y < r.top + 40 ? -8 : p.y > r.bottom - 40 ? 8 : 0);
    if (dorong) { const jalan = () => { if (h) nav.scrollLeft += dorong; else nav.scrollTop += dorong; ikuti(p); gulir = requestAnimationFrame(jalan); }; gulir = requestAnimationFrame(jalan); }
  };
  const selesai = () => {
    clearTimeout(timer); cancelAnimationFrame(gulir);
    if (aktif && btn) {
      btn.style.transform = ""; btn.classList.remove("diangkat"); nav.classList.remove("menggeser");
      const T = tataTombol(); T.urut = $$("button[data-v]", nav).map(x => x.dataset.v); simpanTata(T);
      geserNav.baruSaja = true; setTimeout(() => { geserNav.baruSaja = false; }, 350);
      toast("Posisi menu disimpan");
    }
    aktif = false; btn = null;
  };
  nav.addEventListener("touchstart", mulai, { passive: true });
  nav.addEventListener("touchmove", gerak, { passive: false });
  nav.addEventListener("touchend", selesai); nav.addEventListener("touchcancel", selesai);
  nav.addEventListener("mousedown", mulai); window.addEventListener("mousemove", e => { if (btn) gerak(e); }); window.addEventListener("mouseup", () => { if (btn) selesai(); });
  nav.addEventListener("contextmenu", e => { if (e.target.closest("button[data-v]")) e.preventDefault(); });
}
function renderNav(){
  $("#tabs").innerHTML = `<button type="button" class="home-tetap ${view === "beranda" ? "on" : ""}" data-home aria-label="Menu utama"><span class="ic home-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.2L12 3.8l8.5 7.4"/><path d="M5.6 9.6v9.9a1 1 0 0 0 1 1h10.8a1 1 0 0 0 1-1V9.6" fill="currentColor" fill-opacity=".28"/><path d="M10 20.5v-5.2a2 2 0 0 1 4 0v5.2"/></svg></span>Home</button>` // Home: selalu paling kiri, tidak ikut digeser
    + (() => { const ex = diAtas(), u = tataTombol().urut, L = daftarView().filter(v => !ex.includes(v[0]) && !v[2]); return [...u.map(k => L.find(v => v[0] === k)).filter(Boolean), ...L.filter(v => !u.includes(v[0]))]; })().map(([k, l]) => `<button type="button" data-v="${k}" class="${view === k ? "on" : ""}" aria-label="${l}" style="--c:${WARNA_MENU[k] || "#8e1d4b"}">${ikonMenu(k)}${l}</button>`).join("");
  $$("#tabs button[data-v]").forEach(b => b.onclick = () => { if (geserNav.baruSaja) return; pindah(b.dataset.v); });
  pasangGeserNav();
  $("#tabs [data-home]").onclick = () => pindah("beranda");
  renderPintasan(); // tombol besar & pojok kanan atas, tampil di semua menu
  const br2 = $("#tbBrand small"); if (br2) br2.textContent = view === "beranda" ? `${toTitle(B.me.nama)} · ${isAdmin() ? "Admin" : "Karyawan"}` : `${view === "kasir" && posUnit ? infoUnit(posUnit).nama : namaView(view)} · ${toTitle(B.me.nama)}`;
  const br = $("#tbBrand"); if (br) br.classList.toggle("on", view === "atur" || daftarView().some(v => v[2] && v[0] === view));
  const on = $("#tabs button.on"); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: "nearest", inline: "center" }); } catch {}
}
/** Semua menu dalam satu layar (kotak-kotak berwarna seperti pintasan di Shopee). */
function semuaMenu(){
  modal(`<h3>Semua menu</h3><div class="menu-grid">${daftarView().map(([k, l]) => `<button type="button" data-g="${k}" class="${view === k ? "on" : ""}">${ikonMenu(k)}<span>${esc(l)}</span></button>`).join("")}</div>
    <div class="actions"><button class="btn" data-close>Tutup</button></div>`, m => {
    $$("[data-g]", m).forEach(b => b.onclick = () => { closeModal(); pindah(b.dataset.g); });
  });
}
function pindah(v){ view = v; try { history.replaceState(null, "", "#" + v); } catch {} render(); $("#main").scrollTop = 0; }
function render(){
  if (!B) return;
  if (!daftarView().some(v => v[0] === view)) view = "beranda";
  renderNav();
  $("#cartbar").hidden = view !== "kasir";
  return ({ beranda: vBeranda, kasir: vKasir, pesanan: vPesanan, riwayat: vRiwayat, produksi: vProduksi, stok: vStok, mutasi: vMutasi, opname: vOpname, biaya: vBiaya, laporan: vLaporan, absen: vAbsen, absenku: vAbsenku, gaji: vGaji, atur: vAtur, kurir: vKurir, mitra: vMitra, jasa: vJasa, buketuang: vBuketUang, belanja: vBelanja, konten: vKonten, idekonten: vIdeKonten, promosi: vPromosi })[view]();
}

/* ================= KASIR ================= */
const CKEY = "rg_cart";
const cartKosong = () => ({ items: [], pelanggan: "", hp: "", diskon: 0, ongkir: 0, metode: "Tunai", bayar: 0, catatan: "", tgl: "", jenis: "", detail: {} });
/* Jenis pesanan khusus: kolom isian masing-masing berbeda. */
const JENIS_PS = {
  dekorasi: { label: "Dekorasi", ikon: "🎈", warna: "j-dekor", tgl: "Tanggal acara" },
  sewa: { label: "Penyewaan", ikon: "🔑", warna: "j-sewa", tgl: "Tanggal diambil / acara" },
  seserahan: { label: "Hantaran / seserahan", pendek: "Hantaran", ikon: "🧺", warna: "j-seserahan", tgl: "Tanggal acara / antar" },
  mahar: { label: "Hias mahar", ikon: "💍", warna: "j-mahar", tgl: "Tanggal acara" },
  standing: { label: "Standing & papan ucapan", pendek: "Standing", ikon: "🪧", warna: "j-standing", tgl: "Tanggal kirim / acara" },
  parcel: { label: "Parcel", ikon: "🎁", warna: "j-parcel", tgl: "Tanggal ambil / kirim" },
  buket_uang: { label: "Buket uang", ikon: "💵", warna: "j-uang", tgl: "Tanggal ambil / kirim" },
  buket_costume: { label: "Buket custom", ikon: "🎀", warna: "j-uang", tgl: "Tanggal ambil / kirim", sembunyi: true },
};
const PECAHAN_UANG = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
const isianUang = s => s && s.jenis === "buket_uang" && !s.detail?.isi_sendiri ? Math.max(0, num(s.detail?.isian) || 0) : 0;
/* Buket uang: pelanggan membayar jasa + uang isian sekaligus (boleh DP). Tagihan = jasa + isian; omzet tetap hanya jasa.
   Pembayaran dibagi: jasa dulu (sales.bayar), sisanya untuk uang isian (detail.isian_dibayar). */
const isianDibayar = s => isianUang(s) ? Math.min(isianUang(s), Math.max(0, num(s.detail?.isian_dibayar ?? (s.detail?.isian_terima ? s.detail.isian : 0)) || 0)) : 0;
const tagihanTotal = s => (s.total || 0) + isianUang(s);
const dibayarGab = s => Math.min(s.bayar || 0, s.total || 0) + isianDibayar(s);
const sisaTagihan = s => Math.max(0, tagihanTotal(s) - dibayarGab(s));
function bagiBayar(jasaSisa, isianSisa, nominal){ const jasa = Math.min(nominal, Math.max(0, jasaSisa)); return { jasa, isian: Math.min(nominal - jasa, Math.max(0, isianSisa)) }; }
/* Urutan di menu Jasa (jasa Rich Gallery sendiri, bukan mitra). */
const URUT_JASA = ["dekorasi", "seserahan", "mahar", "standing", "parcel", "sewa"];
const ISI_SESERAHAN = ["Seperangkat alat sholat", "Al-Qur'an", "Pakaian & kain", "Sepatu / sandal", "Tas", "Kosmetik & perawatan", "Perhiasan", "Kue / buah", "Jajanan tradisional", "Parfum"];
const MACAM_DEKOR = ["Dekorasi balon", "Balon ulang tahun", "Balon lamaran", "Balon wisuda", "Dekorasi lamaran", "Dekorasi pernikahan", "Dekorasi kamar pengantin", "Dekorasi mobil pengantin", "Dekorasi bunga", "Backdrop foto"];
const ISI_MAHAR = ["Uang mahar", "Seperangkat alat sholat", "Emas / perhiasan", "Al-Qur'an", "Seserahan"];
const lencanaJenis = j => JENIS_PS[j] ? `<span class="pill jenis ${JENIS_PS[j].warna}">${JENIS_PS[j].ikon} ${JENIS_PS[j].label}</span>` : "";
const macamTersimpan = kunci => { try { return JSON.parse(localStorage.getItem("rg_macam_" + kunci) || "[]"); } catch { return []; } };
const ingatMacam = (kunci, v) => { v = String(v || "").trim(); if (!v) return; try { const a = macamTersimpan(kunci).filter(x => x !== v); a.unshift(v); localStorage.setItem("rg_macam_" + kunci, JSON.stringify(a.slice(0, 20))); } catch {} };
/** Ringkasan rincian pesanan khusus (untuk daftar, struk & pesan). */
function ringkasDetail(s){
  const d = s.detail || {}, L = [];
  if (s.jenis === "dekorasi") { if (d.macam) L.push(d.macam); if (d.lokasi) L.push("📍 " + d.lokasi); if (d.tema) L.push("Tema: " + d.tema); if (d.tim && d.tim.length) L.push("Tim: " + d.tim.join(", ")); }
  if (s.jenis === "sewa") { if (d.barang) L.push(d.barang); if (d.kembali_tgl) L.push("Kembali " + tglID(d.kembali_tgl)); if (d.jaminan) L.push("Jaminan " + rp(d.jaminan)); if (d.kembali_at) L.push(`✅ Sudah kembali${d.denda ? " · denda " + rp(d.denda) : ""}`); }
  if (s.jenis === "mahar") { if (d.isi) L.push(d.isi); if (d.acara) L.push(d.acara); }
  if (d.paket && !(s.jenis === "dekorasi" && d.macam === d.paket)) L.unshift("📋 " + d.paket);
  if (s.jenis === "standing") { if (d.tulisan) L.push(`“${String(d.tulisan).split("\n")[0].slice(0, 60)}”`); if (d.dari) L.push("Dari: " + d.dari); if (d.warna) L.push("Bunga: " + d.warna); if (d.lokasi) L.push("📍 " + d.lokasi); }
  if (s.jenis === "seserahan" && d.kembali_tgl) L.push(d.kembali_at ? "✅ Box sudah kembali" : "Box kembali " + tglID(d.kembali_tgl));
  if (s.jenis === "seserahan") { if (d.jumlah_tray) L.push(d.jumlah_tray + " tray/kotak"); if (d.isi) L.push(d.isi); if (d.acara) L.push(d.acara); if (d.tema) L.push("Tema: " + d.tema); }
  if (s.jenis === "parcel") { if (d.musim) L.push(d.musim); if (d.isi) L.push(d.isi); }
  if (d.tambahan && !d.barang_campur) L.push("➕ Tambahan: " + d.tambahan);
  if (d.barang_sendiri) L.push(d.barang_campur ? `🤝 Sebagian barang dari pelanggan${d.barang_ket ? ": " + d.barang_ket : ""}${d.tambahan ? " · tambahan toko: " + d.tambahan : ""}` : `🙋 Barang dari pelanggan — jasa saja${d.barang_ket ? ": " + d.barang_ket : ""}`);
  if (s.jenis === "buket_uang" && d.isi_sendiri) L.push("🙋 Uang diisi sendiri oleh pelanggan — jasa saja");
  if (s.jenis === "buket_uang" && !d.isi_sendiri) {
    if (d.isian) L.push(`💵 Uang isian ${rp(d.isian)}${d.pecahan && d.lembar ? ` (${rp(d.pecahan)} × ${fq(d.lembar)} lembar)` : ""}`);
    if (d.isian_ket) L.push(d.isian_ket);
    if (d.isian) { const dib = isianDibayar(s); L.push(dib >= d.isian ? "✅ Uang isian sudah dibayar penuh" : dib > 0 ? `Uang isian dibayar ${rp(dib)} · kurang ${rp(d.isian - dib)}` : "⚠️ Uang isian belum dibayar"); }
  }
  return L;
}
/** Kolom isian per jenis pesanan (di keranjang kasir & di menu Jasa). */
function isianJenis(j = cart.jenis, d = cart.detail || (cart.detail = {})){
  if (j === "dekorasi") {
    const tim = Array.isArray(d.tim_id) ? d.tim_id : [];
    return `<label class="f">Macam dekorasi (bisa ketik sendiri)<input type="text" id="jdMacam" list="jdMacamL" value="${esc(d.macam || "")}" placeholder="Mis. Dekorasi balon ulang tahun"><datalist id="jdMacamL">${[...new Set([...macamTersimpan("dekor"), ...MACAM_DEKOR])].map(x => `<option value="${esc(x)}">`).join("")}</datalist></label>
      <label class="f">Lokasi acara<textarea id="jdLok" rows="2" placeholder="Alamat / gedung / patokan">${esc(d.lokasi || "")}</textarea></label>
      <label class="f">Tema / warna<input type="text" id="jdTema" value="${esc(d.tema || "")}" placeholder="Mis. gold-putih, tema Frozen"></label>
      <div class="f"><span>Tim dekorasi (dapat insentif)</span><div class="chip-pilih" id="jdTim">${B.staf.map(u => `<button type="button" data-u="${u.id}" class="${tim.includes(u.id) ? "on" : ""}">${esc(u.nama)}</button>`).join("")}</div></div>
      ${isAdmin() ? `<label class="f">Insentif per orang<input type="number" id="jdIns" value="${d.insentif ?? (B.toko.ins_dekorasi || 100000)}" min="0" step="5000" inputmode="numeric"></label>`
        : `<p class="small muted" style="margin:0">Insentif per orang: <b>${rp(B.toko.ins_dekorasi || 100000)}</b></p>`}`;
  }
  if (j === "sewa") return `<label class="f">Barang yang disewa<input type="text" id="jsBrg" value="${esc(d.barang || "")}" placeholder="Kosongkan = sesuai barang di keranjang"></label>
      <div class="row"><label class="f grow">Tanggal kembali<input type="date" id="jsKem" value="${esc(d.kembali_tgl || "")}" min="${today()}"></label>
      <label class="f grow">Uang jaminan (Rp)<input type="number" id="jsJam" value="${d.jaminan || ""}" min="0" step="10000" inputmode="numeric" placeholder="0"></label></div>
      <p class="small muted" style="margin:0">Uang jaminan dicatat terpisah (bukan pendapatan) dan dikembalikan saat barang kembali, dikurangi denda bila telat / rusak.</p>`;
  if (j === "standing") return `<label class="f">Tulisan di papan / pita ucapan<textarea id="jtTul" rows="3" placeholder="Mis. Congratulations for the Grand Opening&#10;Olala Closet">${esc(d.tulisan || "")}</textarea></label>
      <div class="row"><label class="f grow">Dari (pengirim)<input type="text" id="jtDari" value="${esc(d.dari || "")}" placeholder="Mis. Keluarga Besar PT ABC"></label>
      <label class="f grow">Warna / tema bunga<input type="text" id="jtWarna" value="${esc(d.warna || "")}" placeholder="Mis. pink-putih"></label></div>
      <label class="f">Alamat kirim / lokasi acara<textarea id="jtLok" rows="2" placeholder="Kosongkan bila diambil di toko">${esc(d.lokasi || "")}</textarea></label>`;
  if (j === "seserahan") return `<label class="f">Tanggal box / tray kembali (bila box disewa)<input type="date" id="jhKem" value="${esc(d.kembali_tgl || "")}" min="${today()}"></label>
      <div class="row"><label class="f grow">Jumlah tray / kotak<input type="number" id="jhTray" value="${d.jumlah_tray || ""}" min="1" step="1" inputmode="numeric" placeholder="Mis. 7"></label>
      <label class="f grow">Tema / warna<input type="text" id="jhTema" value="${esc(d.tema || "")}" placeholder="Mis. sage-putih"></label></div>
      <label class="f">Isi hantaran / seserahan<textarea id="jhIsi" rows="3" placeholder="Mis. seperangkat alat sholat, sepatu, tas, kosmetik, kue">${esc(d.isi || "")}</textarea></label>
      <div class="chip-pilih" id="jhCepat">${[...new Set([...macamTersimpan("seserahan"), ...ISI_SESERAHAN])].slice(0, 14).map(x => `<button type="button" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>
      <label class="f">Nama pengantin / acara<input type="text" id="jhAcara" value="${esc(d.acara || "")}" placeholder="Mis. lamaran Dimas & Sinta"></label>`;
  if (j === "mahar") return `<label class="f">Isi mahar (bisa ketik sendiri)<input type="text" id="jmIsi" list="jmIsiL" value="${esc(d.isi || "")}" placeholder="Mis. uang mahar Rp2.026.000 bentuk masjid"><datalist id="jmIsiL">${[...new Set([...macamTersimpan("mahar"), ...ISI_MAHAR])].map(x => `<option value="${esc(x)}">`).join("")}</datalist></label>
      <label class="f">Nama pengantin / acara<input type="text" id="jmAcara" value="${esc(d.acara || "")}" placeholder="Mis. Dimas & Sinta"></label>`;
  if (j === "buket_uang") return `<div class="f"><span>Uang isian</span><div class="seg" id="juSendiri" style="display:flex"><button type="button" data-s="" style="flex:1" class="${d.isi_sendiri ? "" : "on"}">💵 Dari pelanggan, diisi toko</button><button type="button" data-s="1" style="flex:1" class="${d.isi_sendiri ? "on" : ""}">🙋 Pelanggan isi sendiri (jasa saja)</button></div></div>
      <p class="small muted" id="juSendiriInfo" style="margin:0"${d.isi_sendiri ? "" : " hidden"}>Pelanggan mengisi uangnya sendiri — hanya <b>jasa buket</b> yang ditagih & dicatat.</p>
      <div class="stack" id="juBox"${d.isi_sendiri ? " hidden" : ""}><div class="row"><label class="f grow">Pecahan uang<select id="juPec"><option value="">— pilih —</option>${PECAHAN_UANG.map(v => `<option value="${v}" ${num(d.pecahan) === v ? "selected" : ""}>${rp(v)}</option>`).join("")}</select></label>
      <label class="f grow">Jumlah lembar<input type="number" id="juLbr" value="${d.lembar || ""}" min="1" step="1" inputmode="numeric" placeholder="Mis. 20"></label></div>
      <label class="f">Total uang isian (Rp) *<input type="number" id="juIsi" value="${d.isian || ""}" min="0" step="1000" inputmode="numeric" placeholder="Terisi otomatis dari pecahan × lembar"></label>
      <label class="f">Keterangan isian / bentuk<input type="text" id="juKet" value="${esc(d.isian_ket || "")}" placeholder="Mis. campur 50rb & 100rb, bentuk kipas, uang baru"></label>
      <p class="note small" style="margin:0">💡 Uang isian adalah <b>uang titipan pelanggan</b> — dicatat terpisah, <b>tidak masuk omzet</b>. Pembayaran (lunas / DP) dihitung dari <b>jasa + uang isian</b>, sisanya otomatis terhitung. Yang masuk omzet hanya <b>jasa</b>.</p></div>`;
  if (j === "parcel") return `<div class="seg" id="jpMusim" style="display:flex">${["Ramadan", "Lebaran", "Lainnya"].map(m => `<button type="button" style="flex:1" data-m="${m}" class="${(d.musim || "Lebaran") === m ? "on" : ""}">${m === "Ramadan" ? "🌙 " : m === "Lebaran" ? "✨ " : ""}${m}</button>`).join("")}</div>
      <label class="f">Isi parcel<textarea id="jpIsi" rows="2" placeholder="Mis. kue kering 3 toples, sirup, kurma, keranjang rotan">${esc(d.isi || "")}</textarea></label>`;
  return "";
}
function pasangIsianJenis(el, d = cart.detail || (cart.detail = {}), simpan = saveCart){
  const set = (k, v) => { d[k] = v; simpan(); };
  const on = (id, k, f = x => x) => { const i = $("#" + id, el); if (i) i.oninput = e => set(k, f(e.target.value)); };
  on("jdMacam", "macam"); on("jdLok", "lokasi"); on("jdTema", "tema"); on("jdIns", "insentif", num);
  on("jsBrg", "barang"); on("jsKem", "kembali_tgl"); on("jsJam", "jaminan", num);
  on("jmIsi", "isi"); on("jmAcara", "acara"); on("jpIsi", "isi");
  on("jhTray", "jumlah_tray", num); on("jhTema", "tema"); on("jhIsi", "isi"); on("jhAcara", "acara"); on("jhKem", "kembali_tgl");
  on("jtTul", "tulisan"); on("jtDari", "dari"); on("jtWarna", "warna"); on("jtLok", "lokasi");
  $$("#jhCepat button", el).forEach(b => b.onclick = () => { const t = $("#jhIsi", el), v = b.dataset.v; if (!t.value.toLowerCase().includes(v.toLowerCase())) { t.value = t.value.trim() ? t.value.trim().replace(/,?$/, ", ") + v : v; set("isi", t.value); } });
  $$("#jdTim button", el).forEach(b => b.onclick = () => { const id = +b.dataset.u, t = Array.isArray(d.tim_id) ? d.tim_id : []; d.tim_id = t.includes(id) ? t.filter(x => x !== id) : [...t, id]; b.classList.toggle("on"); simpan(); });
  $$("#jpMusim button", el).forEach(b => b.onclick = () => { set("musim", b.dataset.m); $$("#jpMusim button", el).forEach(x => x.classList.toggle("on", x === b)); });
  on("juIsi", "isian", num); on("juKet", "isian_ket");
  $$("#juSendiri button", el).forEach(b => b.onclick = () => {
    d.isi_sendiri = !!b.dataset.s || undefined; $$("#juSendiri button", el).forEach(x => x.classList.toggle("on", x === b));
    $("#juBox", el).hidden = !!d.isi_sendiri; $("#juSendiriInfo", el).hidden = !d.isi_sendiri; simpan();
    const x = $("#juIsi", el); if (x) { x.dispatchEvent(new Event("input")); x.dispatchEvent(new Event("change")); } });
  const hitungIsian = () => { const pc = num($("#juPec", el)?.value) || 0, lb = num($("#juLbr", el)?.value) || 0; d.pecahan = pc || undefined; d.lembar = lb || undefined;
    if (pc && lb) { const x = $("#juIsi", el); x.value = pc * lb; d.isian = pc * lb; x.dispatchEvent(new Event("input")); } simpan(); };
  const pc = $("#juPec", el); if (pc) { pc.onchange = hitungIsian; $("#juLbr", el).oninput = hitungIsian; }
}
let cart = cartKosong();
try { const c = JSON.parse(sessionStorage.getItem(CKEY) || "null"); if (c && Array.isArray(c.items)) cart = { ...cart, ...c }; } catch {}
const saveCart = () => { try { sessionStorage.setItem(CKEY, JSON.stringify(cart)); } catch {} };
const cartSub = () => cart.items.reduce((a, it) => a + it.harga * it.qty, 0);
const cartTotal = () => Math.max(0, cartSub() - num(cart.diskon) + num(cart.ongkir));
/* Keranjang berisi buket uang → kolom uang isian muncul otomatis (titipan pelanggan, tidak masuk total/omzet). */
const adaBuketUang = () => cart.items.some(i => i.kategori === "BUKET UANG" || /^BUKET UANG/i.test(i.nama || ""));
const isianKeranjang = () => (cart.pesanan && cart.jenis && cart.jenis !== "buket_uang") ? false : (adaBuketUang() || (cart.pesanan && cart.jenis === "buket_uang"));
/* Buket custom: barang isian dari toko (harga biasa) atau dibawa pelanggan sendiri (hanya jasa yang dibayar & masuk omzet). */
const barisCustom = () => cart.items.filter(i => !i.tambahan && (i.kategori === "BUKET COSTUME" || /\bCUST?OM|COSTUME/i.test(i.nama || "")));
const TAMBAHAN_CEPAT = ["Coklat", "Boneka", "Snack", "Bunga", "Pita", "Lampu tumblr", "Kartu ucapan", "Mika / plastik"];
const adaCustom = () => barisCustom().length > 0;
const isianCart = () => isianKeranjang() && !cart.detail?.isi_sendiri ? Math.max(0, num(cart.detail?.isian) || 0) : 0;
/** Yang harus dibayar pelanggan di kasir: jasa (total) + uang isian buket uang. */
const cartTagihan = () => cartTotal() + isianCart();
const teksIsianCart = () => cart.detail?.isi_sendiri ? "🙋 Pelanggan isi uang sendiri — hanya jasa yang ditagih" : `Jasa <b>${rp(cartTotal())}</b> (omzet) + 💵 uang isian <b>${rp(isianCart())}</b> (titipan)`;
let posKat = "SEMUA", posQ = "", hanyaReady = false, saleTerakhir = null, posUnit = "";
const petaUnit = () => (B && B.toko && B.toko.unit_kat) || {};
const unitP = k => unitKategori(k, petaUnit());
const infoUnit = id => UNIT.find(u => u.id === id);
const IKON_KAT = [[/WISUDA|SKRIPSI/, "🎓"], [/UANG/, "💸"], [/SNACK TOWER/, "🗼"], [/SNACK/, "🍫"], [/COSTUME|CUSTOM/, "🎨"], [/BONEKA/, "🧸"], [/SINGLE/, "🌹"], [/BAG/, "👜"], [/BALON/, "🎈"], [/BLOOM/, "🎁"],
  [/STANDING FLOWER/, "🌺"], [/STANDING|PAPAN/, "🪧"], [/SESERAHAN|HANTARAN|MAHAR/, "💍"], [/GURU/, "🍎"], [/PROFESI/, "🩺"], [/VAS/, "🏺"], [/HAMPERS|PARSEL|PARCEL/, "🧺"], [/DEKOR/, "🎉"], [/ADDITIONAL/, "✨"]];
/** Gambar (emoji) kartu produk sesuai kategori. */
const ikonKategori = k => { const K = String(k || "").toUpperCase(); return (IKON_KAT.find(([r]) => r.test(K)) || [, "💐"])[1]; };
/** Lencana unit kecil (💐 Bouquet, 🪧 Papan, …). */
const unitTrx = s => [...new Set(unitBarang(s.items || [], s.jenis || "", petaUnit()))];
/** Baris saringan unit (Semua · 💐 · 🎁 …) untuk daftar transaksi / pesanan; hanya unit yang ada di daftar. */
const saringUnit = (id, L, pilih) => { const ada = UNIT.filter(u => L.some(x => unitTrx(x).includes(u.id))); return ada.length > 1 ? `<div class="unit-chips" id="${id}"><button type="button" data-u="" class="${pilih ? "" : "on"}">Semua <b>${L.length}</b></button>${ada.map(u => `<button type="button" data-u="${u.id}" class="${pilih === u.id ? "on" : ""}" style="--c:${u.warna}">${u.ikon} ${esc(u.nama.replace(/^Rich /, ""))} <b>${L.filter(x => unitTrx(x).includes(u.id)).length}</b></button>`).join("")}</div>` : ""; };
const lencanaUnit = (id, pendek = true) => { const u = infoUnit(id); return u ? `<span class="unit-tag" style="--c:${u.warna}" title="${esc(u.nama)}">${u.ikon}${pendek ? "" : " " + esc(u.nama)}</span>` : ""; };

/* ================= MENU UTAMA: 5 unit besar Rich Gallery ================= */
const SUB_UNIT = { bouquet: "buket, bloom box, boneka, wisuda", hampers: "hampers, parsel, snack tower", party: "dekorasi balon & semua dekorasi", hantaran: "seserahan, mahar, hantaran", papan: "standing ucapan & flower" };
async function vBeranda(){
  const nProduk = id => B.produk.filter(p => p.aktif && unitP(p.kategori) === id).length;
  $("#main").innerHTML = `<div class="beranda">
    ${isAdmin() ? `<button type="button" class="br-hero" id="brHero" aria-label="Buka transaksi hari ini"><small>OMZET HARI INI · SEMUA UNIT</small><b id="brOmzet">…</b><span id="brTrx">memuat…</span><i class="br-lihat">Lihat transaksi ›</i></button>` : ""}
    <div class="br-judul">UNIT USAHA</div>
    <div class="br-units">${UNIT.map((u, i) => `<button type="button" class="br-unit ${i === UNIT.length - 1 && UNIT.length % 2 ? "lebar" : ""}" data-unit="${u.id}" style="--c:${u.warna}">
      <span class="br-ik">${u.ikon}</span><span class="br-teks"><b>${esc(u.nama)}</b><span>${esc(u.brand !== u.nama ? u.brand : SUB_UNIT[u.id])}</span></span>
      <em data-om="${u.id}">${nProduk(u.id)} produk</em></button>`).join("")}</div>
    <button type="button" class="br-semua" id="brSemua">🛍️ Lihat semua produk</button></div>`;
  $$(".br-unit").forEach(b => b.onclick = () => { posUnit = b.dataset.unit; posKat = "SEMUA"; pindah("kasir"); });
  $("#brSemua").onclick = () => { posUnit = ""; posKat = "SEMUA"; pindah("kasir"); };
  if (!isAdmin()) return;
  $("#brHero").onclick = () => { rQ = ""; rUnit = ""; rDari = rSampai = today(); pindah("riwayat"); }; // omzet hari ini → daftar transaksi hari ini
  const L = await api("GET", `/api/laporan?dari=${today()}&sampai=${today()}`).catch(() => null);
  if (!L || view !== "beranda") return;
  $("#brOmzet").textContent = rp(L.omzet || 0); $("#brTrx").textContent = `${L.transaksi || 0} transaksi hari ini`;
  for (const x of L.perUnit || []) { const e = $(`[data-om="${x.unit}"]`); if (e) e.textContent = x.nilai >= 1e6 ? "Rp" + (x.nilai / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt" : x.nilai ? "Rp" + Math.round(x.nilai / 1000) + " rb" : "Rp0"; }
}
function vKasir(){
  const semuaKat = B.kategori.filter(k => B.produk.some(p => p.kategori === k && p.aktif));
  const unitAda = UNIT.filter(u => semuaKat.some(k => unitP(k) === u.id));
  if (posUnit && !unitAda.some(u => u.id === posUnit)) posUnit = "";
  const kats = ["SEMUA", ...semuaKat.filter(k => !posUnit || unitP(k) === posUnit)];
  if (!kats.includes(posKat)) posKat = "SEMUA";
  const katAdd = semuaKat.find(k => /^additional/i.test(k)) || ""; // tombol cepat kategori Additional (topper, wrapping, cetak foto, bunga satuan…)
  $("#main").innerHTML = `
  <div class="pos">
    <section class="catalog">
      <div class="kasir-atas">
      <div class="row">
        <input type="search" id="posQ" placeholder="🔎 Cari produk / scan…" value="${esc(posQ)}" style="flex:1 1 220px" aria-label="Cari produk">
        <div class="pos-tombol"><button class="btn pt-ik" id="manualBtn" type="button" title="Item manual" aria-label="Item manual">＋<small>Manual</small></button>
        ${katAdd ? `<button class="btn pt-ik btn-add ${posKat === katAdd ? "on" : ""}" id="addBtn" type="button" aria-pressed="${posKat === katAdd}" title="Additional" aria-label="Additional">✨<small>Additional</small></button>` : ""}
        <button class="btn pt-ik btn-menu" id="posMenu" type="button" aria-label="Semua menu" title="Semua menu">${ikonMenu("menu")}<small>Menu</small></button></div>
      </div>
      <div class="unit-chips" id="unitChips">${unitAda.length > 1 ? `<button type="button" class="${posUnit ? "" : "on"}" data-u="">Semua</button>${unitAda.map(u => `<button type="button" class="${posUnit === u.id ? "on" : ""}" data-u="${u.id}" style="--c:${u.warna}">${u.ikon} ${esc(u.nama.replace(/^Rich /, "").replace("Gift & Bouquet", "Bouquet").replace("Papan Ucapan", "Papan"))}</button>`).join("")}` : ""}<label class="ready-chip ${hanyaReady ? "on" : ""}"><input type="checkbox" id="readyOnly" ${hanyaReady ? "checked" : ""}> Ready saja</label></div>
      <div class="chips" id="katChips" ${posUnit || posKat !== "SEMUA" || unitAda.length <= 1 ? "" : "hidden"}>${kats.map(k => `<button type="button" class="chip ${k === posKat ? "on" : ""}" data-k="${esc(k)}">${esc(k === "SEMUA" ? "Semua" : toTitle(k))}</button>`).join("")}</div>
      </div>
      <div class="prodgrid" id="prodGrid"></div>
    </section>
    <aside class="cart panel" id="cart"></aside>
  </div>`;
  $("#posQ").oninput = e => { posQ = e.target.value; drawGrid(); };
  $("#posQ").onkeydown = e => { if (e.key !== "Enter") return; const h = cariScan(e.target.value); if (h && h.jenis === "produk") { e.preventDefault(); tambahKeKeranjang(h.x.id); posQ = ""; e.target.value = ""; drawGrid(); } };
  $("#readyOnly").onchange = e => { hanyaReady = e.target.checked; e.target.parentElement.classList.toggle("on", hanyaReady); drawGrid(); };
  $$("#katChips .chip").forEach(b => b.onclick = () => { posKat = b.dataset.k; $$("#katChips .chip").forEach(x => x.classList.toggle("on", x === b)); drawGrid(); });
  $("#manualBtn").onclick = itemManual;
  $("#posMenu").onclick = semuaMenu;
  $$("#unitChips button").forEach(b => b.onclick = () => { posUnit = b.dataset.u; posKat = "SEMUA"; vKasir(); });
  const uOn = $("#unitChips button.on"); if (uOn && posUnit) try { uOn.scrollIntoView({ block: "nearest", inline: "center" }); } catch {}
  const ad = $("#addBtn"); if (ad) ad.onclick = () => {
    if (posUnit) { posUnit = ""; posKat = katAdd; return vKasir(); }
    posKat = posKat === katAdd ? "SEMUA" : katAdd; ad.classList.toggle("on", posKat === katAdd); ad.setAttribute("aria-pressed", posKat === katAdd);
    $$("#katChips .chip").forEach(x => x.classList.toggle("on", x.dataset.k === posKat));
    const c = $("#katChips .chip.on"); if (c) try { c.scrollIntoView({ block: "nearest", inline: "center" }); } catch {}
    drawGrid();
  };
  $$("#katChips .chip").forEach(b => b.addEventListener("click", () => { const a = $("#addBtn"); if (a) a.classList.toggle("on", posKat === katAdd); }));
  drawGrid(); drawCart();
}
function drawGrid(){
  const q = posQ.trim().toUpperCase(), g = $("#prodGrid"); if (!g) return;
  const list = B.produk.filter(p => p.aktif && (posKat === "SEMUA" || p.kategori === posKat) && (!posUnit || unitP(p.kategori) === posUnit) && (!q || p.nama.toUpperCase().includes(q) || p.kode.includes(q) || p.barcode === q) && (!hanyaReady || p.stok > 0))
    .sort((a, b) => (b.stok > 0) - (a.stok > 0) || a.kategori.localeCompare(b.kategori) || a.harga - b.harga);
  // Tampilan "Semua" tanpa cari / kategori: selang-seling antar unit (Bouquet, Papan, Hampers, Party, …) seperti etalase
  if (!posUnit && posKat === "SEMUA" && !q && list.length) {
    const per = UNIT.map(u => list.filter(p => (unitP(p.kategori) || "x") === u.id)).filter(a => a.length), lain = list.filter(p => !UNIT.some(u => u.id === unitP(p.kategori)));
    const campur = []; for (let i = 0; per.some(a => a[i]); i++) per.forEach(a => { if (a[i]) campur.push(a[i]); });
    list.splice(0, list.length, ...campur, ...lain);
  }
  if (!list.length) { g.innerHTML = `<div class="empty" style="grid-column:1/-1">Tidak ada produk yang cocok. Coba kata lain, atau pakai <b>+ Item manual</b>.</div>`; return; }
  g.innerHTML = list.slice(0, 240).map(p => { const [, cl] = statusStok(p.stok, p.stok_min); const u = infoUnit(unitP(p.kategori)); return `<button type="button" class="prod prod-u" data-id="${p.id}" style="--c:${u ? u.warna : "#8e1d4b"}"><span class="prod-im">${ikonKategori(p.kategori)}${u ? `<span class="prod-unit">${esc(u.nama.replace(/^Rich /, "").replace("Gift & Bouquet", "Bouquet").replace("Papan Ucapan", "Papan"))}</span>` : `<span class="prod-unit">Additional</span>`}</span><span class="nm">${esc(p.nama)}</span><span class="code">${p.kode}</span><span class="meta"><span class="pr num">${rp(p.harga)}</span><span class="pill ${p.stok > 0 ? cl : "mut"}">${p.stok > 0 ? "Ready " + fq(p.stok) : "Produksi"}</span></span></button>`; }).join("")
    + (list.length > 240 ? `<div class="empty" style="grid-column:1/-1">${list.length - 240} produk lain tersembunyi. Persempit pencarian.</div>` : "");
  $$(".prod", g).forEach(b => b.onclick = () => tambahKeKeranjang(+b.dataset.id));
}
function tambahKeKeranjang(id){
  const p = prodBy(id); if (!p) return;
  const ex = cart.items.find(i => i.product_id === id);
  if (ex) ex.qty = +(ex.qty + 1).toFixed(2); else cart.items.push({ product_id: p.id, kode: p.kode, nama: p.nama, kategori: p.kategori, harga: p.harga, qty: 1, ready: p.stok > 0, readyAuto: true });
  saveCart(); drawCart(); toast(`${p.nama} ditambahkan`);
}
function itemManual(){
  modal(`<h3>Item manual</h3><p class="muted small">Untuk pesanan custom yang harganya belum ada di daftar.</p>
    <div class="stack">
      <label class="f">Nama barang<input type="text" id="mn" placeholder="Contoh: BUKET CUSTOM PINK" autocomplete="off"></label>
      <div class="row"><label class="f grow">Harga satuan<input type="number" id="mp" inputmode="numeric" min="0" step="500"></label><label class="f" style="width:100px">Qty<input type="number" id="mq" value="1" min="0.5" step="0.5" inputmode="decimal"></label></div>
      <label class="f">Kategori<select id="mk">${B.kategori.map(k => `<option ${k === "BUKET COSTUME" ? "selected" : ""}>${k}</option>`).join("")}</select></label>
      <label class="f">Dibuat oleh (masuk produksi & insentif)<select id="mpb"><option value="">— belum ditentukan —</option>${B.staf.map(u => `<option value="${u.id}">${esc(u.nama)}</option>`).join("")}</select></label>
      ${isAdmin() ? `<label class="row small"><input type="checkbox" id="msave"> Simpan juga ke daftar produk</label>` : ""}
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="mok">Tambah ke keranjang</button></div>`, m => {
      $("#mn", m).oninput = e => { $("#mk", m).value = tebakKategori(e.target.value); };
      $("#mok", m).onclick = e => coba(async () => {
        const nama = $("#mn", m).value.trim().toUpperCase(), harga = num($("#mp", m).value), qty = num($("#mq", m).value) || 1, kategori = $("#mk", m).value;
        if (!nama || !harga) { toast("Isi nama dan harga"); return; }
        if ($("#msave", m)?.checked) {
          const p = await api("POST", "/api/produk", { nama, harga, kategori });
          await muatUlang();
          cart.items.push({ product_id: p.id, kode: p.kode, nama: p.nama, kategori, harga, qty, ready: false, pembuat_id: +$("#mpb", m).value || null });
        } else cart.items.push({ product_id: null, kode: "", nama, kategori, harga, qty, ready: false, manual: true, pembuat_id: +$("#mpb", m).value || null });
        saveCart(); closeModal(); drawGrid(); drawCart();
      }, e.target);
    });
}
/** READY / PRODUKSI otomatis mengikuti stok terbaru (mis. stok baru diisi setelah barang masuk keranjang),
 *  kecuali kasir sudah memilihnya sendiri. Produk yang stoknya ada → READY, jadi stok berkurang saat terjual. */
function segarkanReady(){
  for (const it of cart.items) {
    if (!it.product_id || it.readyAuto === false) continue;
    const p = prodBy(it.product_id); if (p) it.ready = p.stok > 0;
  }
}
function drawCart(){
  const unitKeranjang = (() => { const u = unitBarang(cart.items, cart.jenis || "", petaUnit()); return { u, multi: new Set(u).size > 1 }; })(); // barang dari >1 unit → tampilkan lencana unit
  const el = $("#cart"); if (!el) return;
  segarkanReady();
  const sub = cartSub(), tot = cartTagihan(), qty = cart.items.reduce((a, i) => a + i.qty, 0);
  $("#cbCount").textContent = `${fq(qty)} item`; $("#cbTotal").textContent = rp(tot);
  el.innerHTML = `
    <div class="cart-head"><h2 style="font-size:20px;flex:1">Keranjang <span class="muted small num" style="font-family:var(--body);font-weight:600">${fq(qty)} item</span></h2>${cart.items.length ? `<button class="btn ghost sm" id="clr" type="button">Kosongkan</button>` : ""}<button class="btn sm cart-close" id="cclose" type="button">‹ Katalog</button></div>
    <div class="cart-body">
    <div class="seg" id="cJenis" role="group" aria-label="Jenis pelanggan"><button type="button" data-j="baru" class="${cart.lama ? "" : "on"}">Pelanggan baru</button><button type="button" data-j="lama" class="${cart.lama ? "on" : ""}">Pelanggan lama</button></div>
    ${cart.lama ? `<div class="cari-pel"><input type="search" id="cCariPel" placeholder="Cari nama / no HP pelanggan…" autocomplete="off" aria-label="Cari pelanggan"><div class="list" id="cPelList"><div class="empty small">Memuat daftar pelanggan…</div></div></div>` : ""}
    <div class="row"><label class="f grow">Nama pelanggan *<input type="text" id="cCust" value="${esc(cart.pelanggan)}" placeholder="Wajib diisi" autocomplete="off" required></label><label class="f grow">No HP / WA *<input type="tel" id="cHp" value="${esc(cart.hpSamar ? samarHp(cart.hp) : cart.hp)}" placeholder="08… (wajib)" autocomplete="off" required></label></div>
    <div class="list saran-pel" id="cSaran" hidden></div>
    <div class="cart-lines">${cart.items.length ? cart.items.map((it, i) => `
      <div class="line" data-i="${i}">
        <div><div class="nm">${esc(it.nama)}</div><div class="code">${unitKeranjang.multi ? lencanaUnit(unitKeranjang.u[i]) + " " : ""}${it.manual ? "manual" : it.kode}</div></div>
        <div class="num" style="font-weight:700">${rp(it.harga * it.qty)}</div>
        <div class="ctl">
          <span class="qty"><button type="button" data-a="-" aria-label="Kurangi">−</button><input type="number" class="qIn num" value="${it.qty}" min="0" step="0.5" inputmode="decimal" aria-label="Jumlah"><button type="button" data-a="+" aria-label="Tambah">+</button></span>
          <input type="number" class="price-in pIn num" value="${it.harga}" min="0" step="500" inputmode="numeric" aria-label="Harga satuan">
          ${it.product_id ? `<button type="button" class="pill ${it.ready ? "ok" : "mut"}" data-a="r" style="border:0;cursor:pointer" title="Ketuk untuk mengganti: ambil dari stok ready atau dibuat (produksi)">${it.ready ? "READY STOK" : "PRODUKSI · stok tetap"}</button>` : `<span class="pill mut">PRODUKSI</span>`}
          <button type="button" class="btn ghost sm" data-a="x" style="margin-left:auto">Hapus</button>
          ${!it.ready && !it.tambahan ? `<label class="pembuat-baris"><span class="small muted">Dibuat oleh</span><select class="pbIn" aria-label="Pembuat"><option value="">— pilih pembuat (insentif) —</option>${B.staf.map(u => `<option value="${u.id}" ${+it.pembuat_id === u.id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label>` : ""}
        </div>
      </div>`).join("") : `<div class="empty">Belum ada barang.<br>Ketuk produk di katalog atau scan barcode.</div>`}</div>
    ${adaCustom() ? `<div class="pesanan-isi stack isian-custom"><b>🎀 Buket custom</b>
      <div class="f"><span>Barang isian dari</span><div class="seg" id="bcAsal" style="display:flex"><button type="button" data-a="" style="flex:1" class="${cart.detail?.barang_sendiri ? "" : "on"}">🏪 Toko<br><small>harga biasa</small></button><button type="button" data-a="1" style="flex:1" class="${cart.detail?.barang_sendiri && !cart.detail?.barang_campur ? "on" : ""}">🙋 Pelanggan<br><small>jasa saja</small></button><button type="button" data-a="campur" style="flex:1" class="${cart.detail?.barang_campur ? "on" : ""}">🤝 Sebagian<br><small>+ tambahan toko</small></button></div></div>
      ${cart.detail?.barang_sendiri ? `<label class="f">Barang yang dibawa pelanggan *<input type="text" id="bcKet" value="${esc(cart.detail.barang_ket || "")}" placeholder="Mis. snack 10 bungkus, boneka, hijab"></label>
        <label class="f">Harga jasa (yang dibayar & masuk omzet)<input type="number" id="bcJasa" value="${barisCustom()[0].harga}" min="0" step="1000" inputmode="numeric"></label>
        ${cart.detail?.barang_campur ? `<p class="small" style="margin:0">➕ Barang tambahan dari toko (coklat, boneka, dll.) dimasukkan di kotak <b>Tambahan</b> di bawah — ikut ditagih.</p>` : ""}
        <p class="small muted" style="margin:0">Barang milik pelanggan tidak ditagih — harga buket custom diganti dengan harga jasa${cart.detail?.barang_campur ? ", lalu ditambah barang tambahan dari toko" : ""}.</p>` : ""}</div>` : ""}
    ${isianKeranjang() ? `<div class="pesanan-isi stack isian-uang"><b>💵 Uang isian buket uang</b>${isianJenis("buket_uang")}</div>` : ""}
    ${cart.items.length ? `<details class="pesanan-isi tambahan-toko"${cart.items.some(i => i.tambahan) || adaCustom() || adaBuketUang() ? " open" : ""}><summary><b>➕ Tambahan barang</b> <span class="small muted">coklat, boneka, snack, dll. — ikut ditagih</span></summary>
      <div class="stack" style="margin-top:8px">${cart.items.filter(i => i.tambahan).map(i => `<div class="small">• ${esc(toTitle(i.nama))} ×${fq(i.qty)} · <b>${rp(i.harga * i.qty)}</b></div>`).join("")}
      <div class="chip-pilih" id="bcCepat">${TAMBAHAN_CEPAT.map(x => `<button type="button" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>
      <div class="row" style="align-items:flex-end"><label class="f grow">Barang<input type="text" id="bcTN" placeholder="Mis. Coklat Silverqueen"></label><label class="f" style="width:110px">Harga<input type="number" id="bcTH" min="0" step="1000" inputmode="numeric"></label><label class="f" style="width:64px">Qty<input type="number" id="bcTQ" value="1" min="1" step="1" inputmode="numeric"></label></div>
      <button class="btn sm" id="bcTambah" type="button" style="align-self:flex-start">+ Tambahkan ke keranjang</button>
      <small class="muted">Barang yang ada di katalog (mis. boneka ready stok) bisa juga langsung diketuk di Katalog.</small></div></details>` : ""}
    <label class="row pesanan-cek"><input type="checkbox" id="cPes" ${cart.pesanan ? "checked" : ""}> <b>Pesanan</b> <span class="small muted">— diambil / diantar nanti, dekorasi, sewa, mahar, parcel</span></label>
    ${cart.pesanan ? `<div class="pesanan-isi stack">
      <div class="jenis-pilih" id="cJenisPs">${[["", "📦", "Biasa"], ...Object.entries(JENIS_PS).filter(([, v]) => !v.sembunyi).map(([k, v]) => [k, v.ikon, v.label])].map(([k, ik, l]) => `<button type="button" data-j="${k}" class="${(cart.jenis || "") === k ? "on " + (JENIS_PS[k]?.warna || "") : ""}"><span>${ik}</span>${l}</button>`).join("")}</div>
      ${cart.jenis === "buket_uang" ? `<p class="small muted" style="margin:0">Isi uang isian di kotak 💵 di atas.</p>` : isianJenis()}
      <div class="seg" id="cCara" role="group" aria-label="Cara"><button type="button" data-c="ambil" class="${cart.ambil_cara !== "antar" ? "on" : ""}">Diambil</button><button type="button" data-c="antar" class="${cart.ambil_cara === "antar" ? "on" : ""}">Diantar</button></div>
      <div class="row"><label class="f grow">${JENIS_PS[cart.jenis] ? JENIS_PS[cart.jenis].tgl : "Tanggal " + (cart.ambil_cara === "antar" ? "antar" : "ambil")}<input type="date" id="cAmbilT" value="${esc(cart.ambil_tgl || "")}" min="${today()}"></label><label class="f grow">Jam<input type="time" id="cAmbilJ" value="${esc(cart.ambil_jam || "")}"></label></div>
      <label class="f">Catatan khusus / request<textarea id="cReq" rows="3" placeholder="Contoh: warna pink-putih, tulisan 'Happy Graduation Sinta', tambah coklat. ${cart.ambil_cara === "antar" ? "Alamat antar: …" : ""}">${esc(cart.request || "")}</textarea></label>
      <p class="small muted" style="margin:0">Isi <b>Dibayar</b> di bawah dengan nominal DP. Sisanya bisa dilunasi saat diambil, dari menu <b>Pesanan</b>.</p>
    </div>` : ""}
    <label class="row pesanan-cek"><input type="checkbox" id="cKartuOn" ${cart.kartuOn ? "checked" : ""}> <b>Kartu ucapan</b> <span class="small muted">— dicetak / dibuat di Canva</span></label>
    ${cart.kartuOn ? `<div class="pesanan-isi stack">
      <label class="f">Ucapan yang dicetak di kartu (sesuai permintaan pelanggan)<textarea id="cKartu" rows="4" placeholder="Happy Birthday!&#10;Semoga panjang umur dan sehat selalu.&#10;Dari: Rina">${esc(cart.kartu || "")}</textarea></label>
      ${tombolKartu("keranjang")}
      ${B.toko.canva_url ? "" : `<p class="small muted" style="margin:0">Atur link desain Canva di Pengaturan → Canva supaya tombol Buka Canva langsung ke desain kartu toko.</p>`}
    </div>` : ""}
    <div class="row"><label class="f grow">Diskon (Rp)<input type="number" id="cDisc" value="${cart.diskon || ""}" min="0" step="1000" inputmode="numeric"></label><label class="f grow">Ongkir (Rp)<input type="number" id="cOng" value="${cart.ongkir || ""}" min="0" step="1000" inputmode="numeric"></label></div>
    <div class="seg" id="cMet" role="group" aria-label="Metode bayar">${B.metode.map(m => `<button type="button" class="${cart.metode === m ? "on" : ""}" data-m="${m}">${m}</button>`).join("")}</div>
    <div class="seg" id="cMode" role="group" aria-label="Pembayaran" style="display:flex">${[["lunas", "Lunas"], ["dp50", "DP 50%"], ["dp", "DP custom"]].map(([k, l]) => `<button type="button" style="flex:1" data-p="${k}" class="${(cart.bayarMode || "lunas") === k ? "on" : ""}">${l}</button>`).join("")}</div>
    ${cart.bayarMode === "dp50" ? `<div class="note" id="dp50Info" style="margin:0">DP 50%: <b class="num">${rp(Math.round(tot / 2))}</b> · sisa <b class="num">${rp(tot - Math.round(tot / 2))}</b> dilunasi nanti (menu Pesanan / struk).</div>`
      : cart.bayarMode === "dp" ? `<label class="f">Nominal DP<input type="number" id="cBayar" value="${cart.bayar || ""}" min="0" step="1000" inputmode="numeric" placeholder="Contoh: 100000"></label>
        <div class="quickpay" id="qp">${[0.25, 0.3, 0.5, 0.75].map(f => Math.round(tot * f / 1000) * 1000).filter((v, i, a) => v > 0 && v < tot && a.indexOf(v) === i).map(v => `<button type="button" class="btn sm" data-v="${v}">${rp(v)}</button>`).join("")}</div>`
      : `<label class="f">Dibayar (kosongkan = lunas pas)<input type="number" id="cBayar" value="${cart.bayar || ""}" min="0" step="1000" inputmode="numeric" placeholder="${tot}"></label>
        <div class="quickpay" id="qp">${quickPays(tot).map(v => `<button type="button" class="btn sm" data-v="${v}">${v === tot ? "Uang pas" : rp(v)}</button>`).join("")}</div>`}
    ${isAdmin() ? `<label class="f">Tanggal transaksi<input type="date" id="cTgl" value="${cart.tgl || today()}"></label>` : ""}
    <label class="f">Catatan (ucapan kartu, jadwal ambil, dll)<textarea id="cNote" rows="2">${esc(cart.catatan)}</textarea></label>
    </div>
    <div class="cart-foot">
      <div class="tot"><span class="muted">Subtotal <span class="num">${rp(sub)}</span></span><span></span><span style="align-self:end;font-weight:700">TOTAL${isianKeranjang() && !cart.detail?.isi_sendiri ? " TAGIHAN" : ""} · ${esc(cart.metode)}</span><span class="big num" id="cTot">${rp(tot)}</span>${isianKeranjang() ? `<span class="small" id="cIsianTot" style="grid-column:1/-1">${teksIsianCart()}</span>` : ""}</div>
      <div class="small" id="kembali"></div>
      <div class="row" style="flex-wrap:nowrap"><button class="btn big" id="saveOnly" type="button" style="flex:1" ${cart.items.length ? "" : "disabled"} title="Simpan pembayaran tanpa mencetak struk">Bayar</button><button class="btn pri big" id="savePrint" type="button" style="flex:2" ${cart.items.length ? "" : "disabled"}>Bayar &amp; Cetak</button></div>
      ${saleTerakhir ? `<button class="btn ghost sm" id="reprint" type="button" style="align-self:center">Cetak ulang struk terakhir (${esc(saleTerakhir.no)})</button>` : ""}
    </div>`;
  const upd = () => { saveCart(); const t = cartTagihan(); const it = $("#cIsianTot"); if (it) it.innerHTML = teksIsianCart(); $("#cTot").textContent = rp(t); $("#cbTotal").textContent = rp(t); hitKembali(); };
  $("#cCust", el).oninput = e => { cart.pelanggan = e.target.value; saveCart(); saranPelanggan(el, e.target.value, "nama"); };
  $("#cCust", el).onfocus = () => ambilPelanggan().catch(() => {});
  $$("#cJenis button", el).forEach(b => b.onclick = () => { cart.lama = b.dataset.j === "lama"; saveCart(); const sc = $(".cart-body", el).scrollTop; drawCart(); $(".cart-body", el).scrollTop = sc; if (cart.lama) $("#cCariPel")?.focus(); });
  if (cart.lama) pasangCariPelanggan(el);
  $("#cHp", el).oninput = e => { if (cart.hpSamar) { cart.hpSamar = false; if (/\*/.test(e.target.value)) e.target.value = ""; } cart.hp = e.target.value; saveCart(); saranPelanggan(el, e.target.value, "hp"); };
  $("#cHp", el).onfocus = e => { if (cart.hpSamar) setTimeout(() => e.target.select(), 0); ambilPelanggan().catch(() => {}); };
  [$("#cCust", el), $("#cHp", el)].forEach(i => i.addEventListener("blur", () => setTimeout(() => { const s = $("#cSaran", el); if (s && !s.contains(document.activeElement)) s.hidden = true; }, 200)));
  $("#cDisc", el).oninput = e => { cart.diskon = num(e.target.value); upd(); };
  const gambarUlang = () => { const sc = $(".cart-body", el).scrollTop; drawCart(); $(".cart-body", el).scrollTop = sc; };
  $("#cPes", el).onchange = e => { cart.pesanan = e.target.checked; if (cart.pesanan && !cart.ambil_tgl) cart.ambil_tgl = today(); if (!cart.pesanan) cart.jenis = ""; saveCart(); gambarUlang(); };
  $("#cKartuOn", el).onchange = e => { cart.kartuOn = e.target.checked; saveCart(); gambarUlang(); if (cart.kartuOn) $("#cKartu")?.focus(); };
  if (cart.kartuOn) { $("#cKartu", el).oninput = e => { cart.kartu = e.target.value; saveCart(); }; pasangTombolKartu(el, () => $("#cKartu", el).value); }
  if (cart.pesanan) {
    $$("#cCara button", el).forEach(b => b.onclick = () => { cart.ambil_cara = b.dataset.c; saveCart(); gambarUlang(); });
    $("#cAmbilT", el).onchange = e => { cart.ambil_tgl = e.target.value; saveCart(); };
    $("#cAmbilJ", el).onchange = e => { cart.ambil_jam = e.target.value; saveCart(); };
    $("#cReq", el).oninput = e => { cart.request = e.target.value; saveCart(); };
    $$("#cJenisPs button", el).forEach(b => b.onclick = () => { cart.jenis = b.dataset.j; if (cart.jenis === "dekorasi" && cart.ambil_cara !== "antar") cart.ambil_cara = "antar"; saveCart(); gambarUlang(); });
  }
  if (cart.pesanan || isianKeranjang()) pasangIsianJenis(el);
  $$("#bcAsal button", el).forEach(b => b.onclick = () => {
    const d = cart.detail || (cart.detail = {}), sendiri = !!b.dataset.a;
    d.barang_sendiri = sendiri || undefined; d.barang_campur = b.dataset.a === "campur" || undefined;
    barisCustom().forEach(it => { if (sendiri) { if (it.harga_toko == null) it.harga_toko = it.harga; } else if (it.harga_toko != null) { it.harga = it.harga_toko; delete it.harga_toko; } });
    saveCart(); gambarUlang(); if (sendiri) setTimeout(() => $("#bcKet")?.focus(), 50);
  });
  $$("#bcCepat button", el).forEach(b => b.onclick = () => { $("#bcTN", el).value = b.dataset.v; $("#bcTH", el).focus(); });
  const bt = $("#bcTambah", el); if (bt) bt.onclick = () => {
    const nama = $("#bcTN", el).value.trim(), harga = num($("#bcTH", el).value) || 0, qty = Math.max(1, num($("#bcTQ", el).value) || 1);
    if (!nama) return toast("Isi nama barang tambahan"); if (!(harga > 0)) return toast("Isi harga barang tambahan");
    cart.items.push({ nama: nama.toUpperCase(), kategori: "ADDITIONAL", harga, qty, ready: 0, tambahan: true }); saveCart(); gambarUlang(); toast(`${nama} ditambahkan`);
  };
  const bk = $("#bcKet", el); if (bk) bk.oninput = e => { cart.detail.barang_ket = e.target.value; saveCart(); };
  const bj = $("#bcJasa", el); if (bj) bj.onchange = e => { const it = barisCustom()[0]; if (it) { it.harga = Math.max(0, num(e.target.value) || 0); saveCart(); gambarUlang(); } };
  const isi = $("#juIsi", el); if (isi) { isi.addEventListener("input", () => upd()); ["#juIsi", "#juLbr", "#juPec"].forEach(q => $(q, el).addEventListener("change", gambarUlang)); }
  $("#cOng", el).oninput = e => { cart.ongkir = num(e.target.value); upd(); };
  if ($("#cBayar", el)) $("#cBayar", el).oninput = e => { cart.bayar = num(e.target.value); saveCart(); hitKembali(); };
  $$("#cMode button", el).forEach(b => b.onclick = () => { cart.bayarMode = b.dataset.p; cart.bayar = 0; saveCart(); const sc = $(".cart-body", el).scrollTop; drawCart(); $(".cart-body", el).scrollTop = sc; if (cart.bayarMode === "dp") $("#cBayar")?.focus(); });
  if ($("#cTgl", el)) $("#cTgl", el).onchange = e => { cart.tgl = e.target.value; saveCart(); };
  $("#cNote", el).oninput = e => { cart.catatan = e.target.value; saveCart(); };
  $$("#cMet button", el).forEach(b => b.onclick = () => { cart.metode = b.dataset.m; saveCart(); const sc = $(".cart-body", el).scrollTop; drawCart(); $(".cart-body", el).scrollTop = sc; });
  $$("#qp button", el).forEach(b => b.onclick = () => { cart.bayar = +b.dataset.v; if ($("#cBayar", el)) $("#cBayar", el).value = cart.bayar; saveCart(); hitKembali(); });
  $$(".line", el).forEach(row => {
    const i = +row.dataset.i, it = cart.items[i];
    $$("[data-a]", row).forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === "+") it.qty = +(it.qty + 1).toFixed(2);
      if (a === "-") it.qty = Math.max(0, +(it.qty - 1).toFixed(2));
      if (a === "r") { it.ready = !it.ready; it.readyAuto = false; }
      if (a === "x" || it.qty === 0) cart.items.splice(i, 1);
      saveCart(); drawCart();
    });
    $(".qIn", row).onchange = e => { it.qty = num(e.target.value); if (!it.qty) cart.items.splice(i, 1); saveCart(); drawCart(); };
    $(".pIn", row).onchange = e => { it.harga = num(e.target.value); saveCart(); drawCart(); };
    const pb = $(".pbIn", row); if (pb) pb.onchange = e => { it.pembuat_id = +e.target.value || null; saveCart(); };
  });
  const clr = $("#clr", el); if (clr) clr.onclick = () => konfirmasi("Kosongkan keranjang?", "Semua barang di keranjang akan dihapus.", "Kosongkan", () => { resetCart(); drawCart(); });
  $("#cclose", el).onclick = () => el.classList.remove("open");
  $("#saveOnly", el).onclick = e => simpanTransaksi(false, e.target);
  $("#savePrint", el).onclick = e => simpanTransaksi(true, e.target);
  const rpb = $("#reprint", el); if (rpb) rpb.onclick = () => lihatStruk(saleTerakhir);
  hitKembali();
}
$("#cartbar").onclick = () => { const c = $("#cart"); if (c) c.classList.add("open"); };
function quickPays(t){ if (!t) return []; const s = new Set([t]); [10000, 20000, 50000, 100000].forEach(u => s.add(Math.ceil(t / u) * u)); return [...s].sort((a, b) => a - b).slice(0, 5); }
/** Nominal yang dibayar sekarang menurut pilihan pembayaran (Lunas / DP 50% / DP custom). */
function nilaiBayar(){
  const t = cartTagihan();
  if (cart.bayarMode === "dp50") return Math.round(t / 2);
  if (cart.bayarMode === "dp") return cart.bayar || 0;
  return cart.bayar || t;
}
function hitKembali(){
  const k = $("#kembali"); if (!k) return;
  const t = cartTagihan(), b = nilaiBayar();
  const info = $("#dp50Info"); if (info) info.innerHTML = `DP 50%: <b class="num">${rp(Math.round(t / 2))}</b> · sisa <b class="num">${rp(t - Math.round(t / 2))}</b> dilunasi nanti (menu Pesanan / struk).`;
  k.innerHTML = b > t ? `Kembalian: <b class="num">${rp(b - t)}</b>` : b < t ? `<span class="pill warn">DP / belum lunas</span> Sisa <b class="num">${rp(t - b)}</b>` : "";
}
function resetCart(){ cart = cartKosong(); saveCart(); }
/* ---------- Pelanggan lama: dipilih dari riwayat transaksi ---------- */
let daftarPel = null, daftarPelWaktu = 0;
async function ambilPelanggan(paksa){
  if (!daftarPel || paksa || Date.now() - daftarPelWaktu > 60_000) { daftarPel = await api("GET", "/api/pelanggan"); daftarPelWaktu = Date.now(); }
  return daftarPel;
}
/** Saran otomatis saat mengetik nama / no HP: pelanggan yang pernah belanja. Ketuk untuk mengisi nama & no HP sekaligus. */
async function saranPelanggan(el, teks, jenis){
  const kotak = $("#cSaran", el); if (!kotak) return;
  const q = String(teks || "").trim().toUpperCase(), qd = q.replace(/\D/g, "").replace(/^62/, "0");
  if (jenis === "nama" ? q.length < 2 : qd.length < 3) { kotak.hidden = true; return; }
  try { await ambilPelanggan(); } catch { return; }
  const hpNorm = h => String(h || "").replace(/\D/g, "").replace(/^62/, "0");
  const cocok = (daftarPel || []).filter(p => jenis === "nama"
      ? p.nama.includes(q) && p.nama !== q
      : hpNorm(p.hp).includes(qd) && hpNorm(p.hp) !== qd)
    .sort((a, b) => (jenis === "nama" ? (b.nama.startsWith(q) - a.nama.startsWith(q)) : 0) || b.transaksi - a.transaksi).slice(0, 5);
  if (!cocok.length) { kotak.hidden = true; return; }
  kotak.innerHTML = cocok.map((p, i) => `<button type="button" class="li click" data-i="${i}" style="width:100%;text-align:left;border:0;background:none;font:inherit;color:inherit">
    <div class="main"><div class="t">${esc(p.nama || "TANPA NAMA")}</div><div class="small muted">${esc(p.hp ? samarHp(p.hp) : "tanpa no HP")} · ${p.transaksi}× belanja</div></div></button>`).join("");
  kotak.hidden = false;
  kotak.onmousedown = e => e.preventDefault(); // kolom ketik tetap fokus, saran tidak tertutup sebelum diketuk
  $$("button", kotak).forEach(b => b.onclick = () => {
    const p = cocok[+b.dataset.i];
    cart.pelanggan = p.nama === "CUSTOMER" ? "" : p.nama; if (p.hp) { cart.hp = p.hp; cart.hpSamar = true; } saveCart();
    $("#cCust", el).value = cart.pelanggan; $("#cHp", el).value = cart.hpSamar ? samarHp(cart.hp) : cart.hp; kotak.hidden = true;
  });
}
function pasangCariPelanggan(el){
  const kotak = $("#cPelList", el), cari = $("#cCariPel", el);
  const gambar = () => {
    const q = cari.value.trim().toUpperCase(), qd = q.replace(/\D/g, "");
    const cocok = (daftarPel || []).filter(p => !q || p.nama.includes(q) || (qd.length >= 3 && String(p.hp).replace(/\D/g, "").replace(/^62/, "0").includes(qd.replace(/^62/, "0")))).slice(0, 8);
    kotak.innerHTML = cocok.length ? cocok.map((p, i) => `<button type="button" class="li click pel" data-i="${i}" style="width:100%;text-align:left;border:0;background:none;font:inherit;color:inherit">
        <div class="main"><div class="t">${esc(p.nama || "TANPA NAMA")}</div><div class="small muted">${esc(p.hp ? samarHp(p.hp) : "tanpa no HP")} · ${p.transaksi}× belanja · terakhir ${tglPendek(p.terakhir)}</div></div></button>`).join("")
      : `<div class="empty small">${daftarPel && daftarPel.length ? "Tidak ditemukan. Pilih \"Pelanggan baru\" untuk mengisi manual." : "Belum ada data pelanggan. Pelanggan tersimpan otomatis dari transaksi yang memakai nama atau no HP."}</div>`;
    $$(".pel", kotak).forEach(b => b.onclick = () => {
      const p = cocok[+b.dataset.i];
      cart.pelanggan = p.nama === "CUSTOMER" ? "" : p.nama; cart.hp = p.hp || ""; cart.hpSamar = !!p.hp; saveCart();
      $("#cCust", el).value = cart.pelanggan; $("#cHp", el).value = cart.hpSamar ? samarHp(cart.hp) : cart.hp;
      cari.value = ""; kotak.innerHTML = `<div class="empty small">✓ ${esc(p.nama)}${p.hp ? " · " + esc(samarHp(p.hp)) : ""} dipilih</div>`;
    });
  };
  cari.oninput = gambar;
  ambilPelanggan().then(gambar).catch(e => { kotak.innerHTML = `<div class="empty small">${esc(e.message)}</div>`; });
}

/* ---------- Kartu ucapan: salin teks, buka Canva, cetak di printer struk ---------- */
/** Salin langsung (sinkron) — tetap dalam ketukan pengguna, jadi bisa diikuti membuka tab baru. */
function salinSinkron(teks){
  try { const t = document.createElement("textarea"); t.value = teks; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.top = "0"; t.style.opacity = "0"; document.body.appendChild(t); t.focus(); t.select(); t.setSelectionRange(0, teks.length); const ok = document.execCommand("copy"); t.remove(); return ok; } catch { return false; }
}
/** Salin teks ke papan klip (juga di WebView lama yang belum punya navigator.clipboard). */
async function salinTeks(teks, pesan = "Teks disalin"){
  let ok = salinSinkron(teks);
  if (!ok) { try { if (navigator.clipboard) { await navigator.clipboard.writeText(teks); ok = true; } } catch {} }
  toast(ok ? pesan : "Gagal menyalin. Tekan lama pada teks lalu pilih Salin.");
  return ok;
}
/* Aplikasi tujuan per perangkat (disimpan di perangkat ini): Canva → aplikasi / browser; WhatsApp → WhatsApp / WhatsApp Business. */
const PAKET = { canva: "com.canva.editor", wa: "com.whatsapp", wab: "com.whatsapp.w4b" };
const bisaPilihAplikasi = () => !!(NATIVE && NATIVE.bukaDengan);
/** Buka link. paket: nama paket Android, "browser", atau "" (pilihan Android). */
function bukaLink(url, paket = ""){
  if (bisaPilihAplikasi()) { NATIVE.bukaDengan(url, paket); return; }
  if (NATIVE) { location.href = url; return; } // aplikasi Android versi lama: dibuka di aplikasi yang biasa menangani link ini
  const w = window.open(url, "_blank", "noopener");
  if (!w) toast("Browser memblokir jendela baru. Izinkan pop-up untuk situs ini.");
}
/** Buka desain Canva: di aplikasi Canva (bila terpasang & sudah masuk) atau di browser (canva.com). */
const bukaCanva = url => bukaLink(url, D.canvaBuka === "web" ? "browser" : PAKET.canva);
/** Buka chat WhatsApp dengan pesan terisi, di aplikasi WhatsApp yang dipilih untuk perangkat ini. */
function bukaWA(no, teks){
  if (bisaPilihAplikasi() && (D.waApp === "wa" || D.waApp === "wab")) {
    return NATIVE.bukaDengan(`whatsapp://send?phone=${no}&text=${encodeURIComponent(teks || "")}`, PAKET[D.waApp]);
  }
  bukaLink(`https://wa.me/${no}${teks ? "?text=" + encodeURIComponent(teks) : ""}`);
}
/** Salin isi kartu lalu buka desain Canva: tinggal tempel (paste) teksnya. */
function keCanva(teks){
  if (!B.toko.canva_url) { if (teks) salinTeks(teks, "Teks kartu disalin"); toast("Link Canva belum diatur (Pengaturan → Canva)"); return; }
  const ok = teks ? salinSinkron(teks) : true;
  bukaCanva(B.toko.canva_url);
  if (teks) toast(ok ? "Teks kartu disalin — tempel (paste) di Canva" : "Canva dibuka. Salin teks kartu dengan tombol Salin teks.");
}
/** Cetak kartu ucapan di printer struk: teks di tengah, baris pertama besar. */
function cetakKartu(teks){
  const w = lebar(), L = [{ t: "" }];
  String(teks || "").split("\n").forEach((baris, i) => {
    if (!baris.trim()) { L.push({ t: "" }); return; }
    if (i === 0 && baris.length <= Math.floor(w / 2) * 2) wrap(baris, Math.floor(w / 2)).forEach(x => L.push({ t: x, besar: 1 })); // rata tengah oleh printer
    else wrap(baris, w).forEach(x => L.push({ t: center(x, w) }));
  });
  L.push({ t: "" }, { t: center("~ " + toTitle(B.toko.nama_toko) + " ~", w) });
  cetakBaris(L);
}
/** Tombol-tombol kartu ucapan (dipakai di struk & pesanan). */
const tombolKartu = id => `<div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-kartu="salin" data-id="${id}" type="button">Salin teks</button><button class="btn sm" data-kartu="canva" data-id="${id}" type="button">Buka Canva</button><button class="btn sm" data-kartu="cetak" data-id="${id}" type="button">Cetak kartu</button></div>`;
function pasangTombolKartu(akar, teks){
  $$("[data-kartu]", akar).forEach(b => b.onclick = () => {
    const t = typeof teks === "function" ? teks() : teks;
    if (!String(t || "").trim()) return toast("Isi kartu ucapan masih kosong");
    if (b.dataset.kartu === "salin") salinTeks(t, "Teks kartu disalin");
    else if (b.dataset.kartu === "canva") keCanva(t);
    else bukaKartu(t);
  });
}

/* ---------- Kartu ucapan seukuran desain Canva: teks ucapan pelanggan di atas latar desain ---------- */
const PX_MM = 12; // ± 300 dpi
/** Desain kartu bawaan toko (ikut di aplikasi, bisa offline). area = bagian kosong untuk teks [x, y, lebar, tinggi] dalam pecahan gambar. */
const LATAR_BAWAAN = {
  bunga: { src: "/kartu/bunga.jpg", nama: "Bunga @Rich_Galleryimy", ikon: "💐", lebar: 120, tinggi: 90, area: [0.19, 0.17, 0.62, 0.66] }, // area simetris → teks tepat di tengah kartu, tidak kena logo & buket
  pita: { src: "/kartu/pita.jpg", nama: "Pita merah @RichGallery", ikon: "🎀", lebar: 120, tinggi: 90, area: [0.1125, 0.3125, 0.7375, 0.4534] },
};
const latarBawaan = kode => String(kode || "").startsWith("bawaan:") ? LATAR_BAWAAN[String(kode).slice(7)] || null : null;
let latarKartu = { kode: "", img: null }, fontKustom = "";
/** Aset kartu dari server (latar desain & font unggahan), disimpan di perangkat supaya cepat & bisa offline. */
async function asetKartu(jenis){
  const kode = B.toko[jenis === "font" ? "kartu_font_kode" : "kartu_latar_kode"] || "";
  if (!kode) return "";
  const kunci = "rg_kartu_" + jenis;
  try { const c = JSON.parse(localStorage.getItem(kunci) || "null"); if (c && c.kode === kode) return c.data; } catch {}
  let r; try { r = await api("GET", "/api/kartu/latar"); } catch { return ""; }
  const data = (jenis === "font" ? r.font : r.latar) || "";
  try { localStorage.setItem(kunci, JSON.stringify({ kode, data })); } catch {}
  return data;
}
async function ambilLatarKartu(){
  const kode = B.toko.kartu_latar_kode || "";
  if (!kode) return null;
  if (latarKartu.kode === kode) return latarKartu.img;
  const bw = latarBawaan(kode);
  latarKartu = { kode, img: await muatGambar(bw ? bw.src : await asetKartu("latar")) };
  return latarKartu.img;
}
/** Muat font kartu sebelum menggambar: "Grown (mirip)" ikut di aplikasi; font unggahan dari server. */
const fontDimuat = {};
async function muatFontKartu(huruf, dataKustom){
  try {
    if (!window.FontFace || !document.fonts) return;
    if (huruf === "grown" && !fontDimuat.grown) {
      const buf = await (await fetch("/fonts/gloock.ttf")).arrayBuffer();
      const f = new FontFace("RG Grown", buf); await f.load(); document.fonts.add(f); fontDimuat.grown = 1;
    }
    if (huruf === "kustom") {
      const data = dataKustom || await asetKartu("font"), kode = dataKustom ? "baru:" + data.length : B.toko.kartu_font_kode;
      if (!data || fontKustom === kode) return;
      const bin = atob(data.split(",")[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const f = new FontFace("RG Kustom " + kode, u8.buffer); await f.load(); document.fonts.add(f); fontKustom = kode;
    }
  } catch { /* font gagal dimuat: pakai huruf cadangan */ }
}
const HURUF_KARTU = {
  grown: '"RG Grown", Georgia, serif', script: '"Great Vibes", "Snell Roundhand", "Apple Chancery", "Segoe Script", "Brush Script MT", "Dancing Script", cursive', serif: 'Georgia, "Times New Roman", serif', sans: '"Helvetica Neue", Arial, sans-serif' };
/** Gambar kartu: ukuran sesuai pengaturan (mm), latar desain (bila ada), teks ucapan di area yang dipilih — ukuran huruf menyesuaikan panjang teks. */
async function gambarKartu(teks, o = {}){
  const t = { ...B.toko, ...o };
  const lebar = Number(t.kartu_lebar) || 100, tinggi = Number(t.kartu_tinggi) || 70;
  const W = Math.round(lebar * PX_MM), H = Math.round(tinggi * PX_MM);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  const latar = o.latarImg !== undefined ? o.latarImg : await ambilLatarKartu();
  const bw = latarBawaan(o.latarKode !== undefined ? o.latarKode : t.kartu_latar_kode);
  // Desain bawaan: digambar memenuhi kartu persis (semua hiasan tampil); gambar unggahan: dipotong menyesuaikan.
  // polos: hanya teks (untuk dicetak di kartu yang desainnya sudah tercetak); posisi teks tetap sama seperti pratinjau.
  if (o.polos) { /* tanpa gambar latar */ }
  else if (latar && bw) g.drawImage(latar, 0, 0, W, H);
  else if (latar) { const s = Math.max(W / latar.width, H / latar.height); g.drawImage(latar, (W - latar.width * s) / 2, (H - latar.height * s) / 2, latar.width * s, latar.height * s); }
  // Area teks
  const m = Math.min(W, H) * 0.09;
  let ax = m, ay = m, aw = W - 2 * m, ah = H - 2 * m;
  if (t.kartu_area === "desain" && bw && latar) { [ax, ay, aw, ah] = [bw.area[0] * W, bw.area[1] * H, bw.area[2] * W, bw.area[3] * H]; } // tidak menyentuh hiasan desain
  else if (t.kartu_area === "atas") ah = H / 2 - m; else if (t.kartu_area === "bawah") { ay = H / 2; ah = H / 2 - m; }
  else if (t.kartu_area === "kiri") aw = W / 2 - m; else if (t.kartu_area === "kanan") { ax = W / 2; aw = W / 2 - m; }
  await muatFontKartu(t.kartu_huruf, o.fontData);
  const font = t.kartu_huruf === "kustom" ? `"RG Kustom ${fontKustom}", Georgia, serif` : (HURUF_KARTU[t.kartu_huruf] || HURUF_KARTU.grown), skala = t.kartu_huruf === "script" ? 1.15 : 1;
  const tebalJudul = !["grown", "kustom"].includes(t.kartu_huruf); // Grown seperti di Canva: ketebalan normal
  const paragraf = String(teks || "").replace(/\r/g, "").split("\n");
  const susun = size => {
    const out = [];
    paragraf.forEach((p, i) => {
      const sz = i === 0 && paragraf.length > 1 ? size * 1.25 : size;
      g.font = `${i === 0 && paragraf.length > 1 && tebalJudul ? "700 " : ""}${sz}px ${font}`;
      if (!p.trim()) { out.push({ t: "", sz: size * 0.6 }); return; }
      let baris = "";
      p.split(/\s+/).forEach(k => { const coba = baris ? baris + " " + k : k; if (g.measureText(coba).width > aw && baris) { out.push({ t: baris, sz, b: i === 0 && paragraf.length > 1 && tebalJudul }); baris = k; } else baris = coba; });
      out.push({ t: baris, sz, b: i === 0 && paragraf.length > 1 && tebalJudul });
    });
    return out;
  };
  let size = Math.min(ah / 3, aw / 8) * skala * 0.8, L; // ukuran awal (ucapan pendek); ucapan panjang otomatis mengecil
  for (let n = 0; n < 40; n++) {
    L = susun(size);
    const tinggiTeks = L.reduce((a, l) => a + l.sz * 1.3, 0);
    const lebarMaks = Math.max(...L.map(l => { g.font = `${l.b ? "700 " : ""}${l.sz}px ${font}`; return g.measureText(l.t).width; }));
    if (tinggiTeks <= ah && lebarMaks <= aw) break;
    size *= 0.92;
  }
  const tinggiTeks = L.reduce((a, l) => a + l.sz * 1.3, 0);
  let y = ay + (ah - tinggiTeks) / 2;
  g.fillStyle = t.kartu_warna || "#3a2a2a"; g.textAlign = "center"; g.textBaseline = "top";
  L.forEach(l => { g.font = `${l.b ? "700 " : ""}${l.sz}px ${font}`; g.fillText(l.t, ax + aw / 2, y + l.sz * 0.12); y += l.sz * 1.3; });
  return c;
}
/** Cetak kartu di printer biasa dengan ukuran kertas = ukuran kartu. */
const apakahIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const KERTAS_HP = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6], A5: [148, 210] };
const kertasHP = () => { try { const k = localStorage.getItem("rg_kertas_hp"); if (KERTAS_HP[k]) return k; } catch {} return "A4"; };
/** Buka PDF kartu (ukuran asli di kertas biasa) di penampil PDF iPhone → tombol Bagikan → Cetak. */
function bukaPdfKartuHP(kanvas, lebar, tinggi, jendela){
  const k = kertasHP(), biner = buatPdf(kanvas, lebar, tinggi, { halaman: KERTAS_HP[k] });
  const u8 = new Uint8Array(biner.length); for (let i = 0; i < biner.length; i++) u8[i] = biner.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u8], { type: "application/pdf" }));
  if (jendela && !jendela.closed) jendela.location.href = url; else location.href = url;
  toast(`Pilih kertas ${k} saat mencetak. Kartu tercetak ${lebar} × ${tinggi} mm, gunting di garis potong.`);
}
/* Kertas kartu di printer (per perangkat). Printer Epson L3250 tidak punya ukuran 120 × 90 mm, jadi kartu dimasukkan
   TEGAK dengan ukuran kertas 3,5 × 5 in (9 × 13 cm = 88,9 × 127 mm): lebar kertas = lebar kartu (90 mm).
   Gambar kartu diputar & ditaruh di atas halaman, jadi teks jatuh tepat di tempatnya. */
const KERTAS_KARTU = {
  epson: { nama: "Epson 3,5 × 5 in / 9 × 13 cm (kartu dimasukkan tegak)", lebar: 88.9, tinggi: 127, putar: true },
  pas: { nama: "Pas ukuran kartu (printer yang bisa ukuran bebas)" },
};
const kertasKartu = () => { try { const k = localStorage.getItem("rg_kertas_kartu"); if (KERTAS_KARTU[k]) return k; } catch {} return "epson"; };
/** Kanvas siap cetak sesuai kertas pilihan: { kanvas, lebar, tinggi } dalam mm. */
function halamanKartu(c, lebar, tinggi){
  const k = KERTAS_KARTU[kertasKartu()];
  if (!k.putar) return { kanvas: c, lebar, tinggi };
  const W = Math.round(k.lebar * PX_MM), H = Math.round(k.tinggi * PX_MM);
  const h = document.createElement("canvas"); h.width = W; h.height = H;
  const g = h.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  // Putar 90° searah jarum jam: sisi KIRI kartu (logo & buket) jadi tepi atas = masuk printer lebih dulu.
  const kw = tinggi * PX_MM, kh = lebar * PX_MM; // ukuran kartu setelah diputar
  g.save(); g.translate((W - kw) / 2 + kw, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0, kh, kw); g.restore();
  return { kanvas: h, lebar: k.lebar, tinggi: k.tinggi };
}
async function cetakKartuKertas(teks, jendela){
  const lebarK = Number(B.toko.kartu_lebar) || 100, tinggiK = Number(B.toko.kartu_tinggi) || 70;
  const { kanvas: c, lebar, tinggi } = halamanKartu(await gambarKartu(teks, { polos: true }), lebarK, tinggiK); // hasil cetak: teks saja, tanpa gambar desain
  if (NATIVE && versiApi() < 6) return toast("Cetak kartu butuh aplikasi versi terbaru. Sementara pakai Unduh gambar.");
  // iPhone/iPad tidak bisa memakai ukuran kertas bebas & mengecilkan halaman web saat dicetak:
  // cetak lewat PDF seukuran kertas biasa, kartu tetap 100% ukuran asli + garis potong.
  if (!NATIVE && apakahIOS()) return bukaPdfKartuHP(c, lebar, tinggi, jendela);
  $("#page-style").textContent = `@page{size:${lebar}mm ${tinggi}mm;margin:0}`;
  $("#print-area").innerHTML = `<img src="${c.toDataURL("image/png")}" alt="" style="width:${lebar}mm;height:${tinggi}mm;display:block">`;
  $("#print-area").classList.add("a4");
  if (kertasKartu() === "epson") toast("Pilih ukuran kertas 3.5 x 5 in di layar cetak. Kartu masuk tegak, sisi buket & logo duluan.");
  setTimeout(() => {
    if (NATIVE && NATIVE.cetakUkuran) NATIVE.cetakUkuran(lebar, tinggi);
    else if (NATIVE) { NATIVE.cetak(210); toast("Kartu dicetak seukuran aslinya di kertas A4 — gunting sesuai tepi. Pasang aplikasi terbaru untuk cetak langsung di kertas kartu."); }
    else cetakBrowser();
    setTimeout(() => $("#print-area").classList.remove("a4"), 1500);
  }, 120);
}
/** Pratinjau kartu ucapan: teks dari pelanggan, bisa diedit, lalu cetak / unduh. */
function bukaKartu(teks){
  const lebar = Number(B.toko.kartu_lebar) || 100, tinggi = Number(B.toko.kartu_tinggi) || 70;
  modal(`<h3>💌 Kartu ucapan <span class="small muted">${lebar} × ${tinggi} mm</span></h3>
    <label class="f">Teks ucapan (sesuai permintaan pelanggan)<textarea id="kTeks" rows="4">${esc(teks)}</textarea></label>
    <div class="kartu-pratinjau"><canvas id="kCv"></canvas></div>
    <label class="f">Kertas di printer<select id="kKK">${Object.entries(KERTAS_KARTU).map(([k, v]) => `<option value="${k}" ${k === kertasKartu() ? "selected" : ""}>${esc(v.nama)}</option>`).join("")}</select></label>
    <p class="note small" style="margin:0" id="kKKket"></p>
    ${!NATIVE && apakahIOS() ? `
      <details class="small"><summary>Cetak di kertas biasa (A4, Letter, …) lalu digunting</summary>
        <label class="f" style="margin-top:6px">Kertas di printer<select id="kKertas">${Object.keys(KERTAS_HP).map(k => `<option ${k === kertasHP() ? "selected" : ""}>${k}</option>`).join("")}</select></label>
        <p class="small muted" style="margin:4px 0">Tekan <b>PDF</b>: kartu ukuran asli ${lebar} × ${tinggi} mm dengan garis potong.</p></details>` : ""}
    <p class="small muted" style="margin:0">Gambar di atas hanya contoh tampilan. Hasil cetak, unduhan, dan PDF <b>polos (teks saja)</b> di posisi yang sama, untuk dicetak di kartu yang desainnya sudah ada.</p>
    <div class="actions" style="flex-wrap:wrap"><button class="btn" data-close>Tutup</button><button class="btn" id="kStruk" type="button">Cetak di printer struk</button><button class="btn" id="kUnduh" type="button">${apakahIOS() && !NATIVE ? "Simpan gambar" : "Unduh gambar"}</button><button class="btn" id="kPdf" type="button">PDF</button><button class="btn pri" id="kCetak" type="button">Cetak kartu</button></div>`, m => {
    let t, siap = null; // hasil polos terakhir (PNG & PDF) disiapkan lebih dulu, supaya tombol di iPhone langsung jalan
    const gambar = async () => {
      const teksNow = $("#kTeks", m).value;
      const [c, p] = await Promise.all([gambarKartu(teksNow), gambarKartu(teksNow, { polos: true })]);
      const cv = $("#kCv", m); if (!cv) return;
      cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0);
      const png = await new Promise(r => p.toBlob(r, "image/png"));
      const pngCetak = await new Promise(r => halamanKartu(p, lebar, tinggi).kanvas.toBlob(r, "image/png")); // sesuai kertas printer
      siap = { teks: teksNow, kanvas: p, png, pngCetak, nama: `kartu-ucapan-${Date.now()}` };
      return p;
    };
    const hasil = async () => (siap && siap.teks === $("#kTeks", m).value) ? siap : (await gambar(), siap);
    const keBiner = biner => { const u8 = new Uint8Array(biner.length); for (let i = 0; i < biner.length; i++) u8[i] = biner.charCodeAt(i); return u8; };
    /** iPhone: bagikan file (Simpan Gambar / Cetak / Simpan ke File). Gagal → buka di tab baru. */
    const bagikan = async (blob, nama, cadangan) => {
      const f = new File([blob], nama, { type: blob.type });
      try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } }
      catch (e) { if (e && e.name === "AbortError") return; }
      const u = URL.createObjectURL(blob); if (cadangan && !cadangan.closed) cadangan.location.href = u; else location.href = u;
    };
    $("#kTeks", m).oninput = () => { clearTimeout(t); t = setTimeout(gambar, 250); };
    const iosWeb = !NATIVE && apakahIOS();
    const ketKK = () => { $("#kKKket", m).innerHTML = kertasKartu() === "epson"
      ? `Pilih kertas <b>3,5 × 5 in</b> (9 × 13 cm) di layar cetak${iosWeb ? " Smart Panel" : ""}. Masukkan kartu <b>tegak</b> di baki belakang, muka desain menghadap depan, <b>sisi buket & logo masuk duluan</b>.`
      : `Pilih ukuran kertas ${lebar} × ${tinggi} mm di layar cetak (bila printer mendukung).`; };
    ketKK(); $("#kKK", m).onchange = e => { try { localStorage.setItem("rg_kertas_kartu", e.target.value); } catch {} ketKK(); siap = null; };
    // iPhone: langsung ke menu Bagikan dengan gambar kartu (pilih Smart Panel / Cetak) — tanpa mengunduh.
    $("#kCetak", m).onclick = async () => {
      if (!iosWeb) return cetakKartuKertas($("#kTeks", m).value);
      const h = await hasil(); bagikan(h.pngCetak, h.nama + ".png");
    };
    const kh = $("#kKertas", m); if (kh) kh.onchange = () => { try { localStorage.setItem("rg_kertas_hp", kh.value); } catch {} };
    $("#kPdf", m).onclick = async () => {
      const h = await hasil();
      if (iosWeb) return bagikan(new Blob([keBiner(buatPdf(h.kanvas, lebar, tinggi, { halaman: KERTAS_HP[kertasHP()] }))], { type: "application/pdf" }), h.nama + ".pdf");
      const biner = buatPdf(h.kanvas, lebar, tinggi);
      simpanPdf(h.nama + ".pdf", biner);
    };
    $("#kStruk", m).onclick = () => cetakKartu($("#kTeks", m).value);
    $("#kUnduh", m).onclick = async () => {
      const h = await hasil(), nama = h.nama + ".png";
      if (NATIVE && NATIVE.simpanFile) { const lok = NATIVE.simpanFile(nama, "image/png", h.kanvas.toDataURL("image/png").split(",")[1]); toast(lok ? `Tersimpan di ${lok}` : "Gagal menyimpan"); return; }
      if (iosWeb) return bagikan(h.pngCetak, nama);
      const a = document.createElement("a"); a.href = URL.createObjectURL(h.png); a.download = nama; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    };
    gambar();
  });
}

/* Semua tautan wa.me (tombol Kirim WA, WA pengingat, dll.) dibuka di aplikasi WhatsApp pilihan perangkat ini. */
document.addEventListener("click", e => {
  const a = e.target && e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
  if (!a || !bisaPilihAplikasi()) return;
  e.preventDefault();
  const u = new URL(a.href); bukaWA(u.pathname.slice(1), u.searchParams.get("text") || "");
}, true);

/* ---------- Pesan WhatsApp ke pelanggan ---------- */
/** Tanggal lengkap dengan hari, mis. "Senin, 20 Oktober 2026". */
const tglHari = iso => { try { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); } catch { return tglID(iso); } };
/** Keterangan pemesanan untuk pesan WA: DP, sisa, jadwal ambil/antar, request, catatan, ucapan kartu (hanya yang ada isinya). */
function detailPesananWA(s){
  const L = [], sisa = sisaTagihan(s);
  if (isianUang(s)) L.push(`Jasa buket ${rp(s.total)} + uang isian ${rp(s.detail.isian)}${s.detail.pecahan && s.detail.lembar ? ` (${rp(s.detail.pecahan)} × ${fq(s.detail.lembar)} lembar)` : ""} = *${rp(tagihanTotal(s))}*`);
  if (sisa > 0) { L.push(`DP (${s.metode}): ${rp(dibayarGab(s))}`); L.push(`Sisa pembayaran: *${rp(sisa)}*`); }
  else L.push(`Pembayaran: Lunas (${s.metode}) ✅`);
  if (s.ambil_tgl) L.push(`${s.ambil_cara === "antar" ? "Diantar" : "Diambil"}: ${tglHari(s.ambil_tgl)}${s.ambil_jam ? " jam " + s.ambil_jam : ""}`);
  if (s.request) L.push(`Request: ${s.request}`);
  if (s.catatan) L.push(`Catatan: ${s.catatan}`);
  if (s.kartu) L.push(`Ucapan kartu:\n"${s.kartu}"`);
  return L.join("\n");
}
/** Isi pesan dari templat di Pengaturan. Kode: {nama} {toko} {no} {tanggal} {total} {barang} {struk} {wa_toko}
 *  {pesanan} (blok keterangan lengkap) {dp} {sisa} {ambil} {request} {catatan} {ucapan} */
function pesanWA(s){
  const tpl = (B.toko.wa_template || "").trim();
  if (!tpl) return "```\n" + strukText(s) + "\n```";
  const nama = s.pelanggan && s.pelanggan !== "CUSTOMER" ? toTitle(s.pelanggan) : "Kak";
  const sisa = sisaTagihan(s);
  const isi = { nama, toko: toTitle(B.toko.nama_toko), no: s.no, tanggal: tglID(s.tgl), total: rp(s.total),
    wa_toko: B.toko.wa_nomor || B.toko.telp || "", barang: s.items.map(i => toTitle(i.nama) + (i.qty != 1 ? " ×" + fq(i.qty) : "")).join(", "), struk: "```\n" + strukText(s) + "\n```",
    pesanan: detailPesananWA(s), dp: rp(dibayarGab(s)), sisa: rp(sisa),
    ambil: s.ambil_tgl ? `${s.ambil_cara === "antar" ? "diantar" : "diambil"} ${tglHari(s.ambil_tgl)}${s.ambil_jam ? " jam " + s.ambil_jam : ""}` : "-",
    request: s.request || "-", catatan: s.catatan || "-", ucapan: s.kartu || "-" };
  let teks = tpl.replace(/\{(nama|toko|no|tanggal|total|barang|struk|wa_toko|pesanan|dp|sisa|ambil|request|catatan|ucapan)\}/g, (_, k) => isi[k]);
  // Templat lama tanpa kode keterangan: keterangan pemesanan tetap ditambahkan otomatis.
  if (!/\{(pesanan|struk)\}/.test(tpl) && !/\{(dp|sisa|ambil)\}/.test(tpl)) teks += "\n\n📋 *Keterangan pesanan*\n" + isi.pesanan;
  return teks;
}
function nomorWA(hp){ let d = String(hp || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "62" + d.slice(1); else if (d.startsWith("8")) d = "62" + d; return d.length >= 10 ? d : ""; }
/** Buka WhatsApp dengan pesan terisi (tinggal tekan kirim). Di aplikasi Android langsung membuka WhatsApp. */
function kirimWA(s){
  const no = nomorWA(s.hp);
  if (!no) return false;
  bukaWA(no, pesanWA(s));
  return true;
}

/* Ikon aksi cetak/kirim: bentuk & warna berbeda supaya tidak tertukar. */
const IKON_AKSI = {
  struk: '<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h4"/>',
  nota: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/><path d="M15 17l1.5 1.5L19 16"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9.5 14.5L12 17l2.5-2.5"/>',
  kartu: '<path d="M12 20s-7-4.4-7-9.6A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>',
  wa: '<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.3-1.8-1-1 .8a4 4 0 0 1-2.4-2.4l.8-1-1-1.8z"/>',
  lihat: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  koreksi: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  hapus: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  batal: '<circle cx="12" cy="12" r="9"/><path d="M8.5 8.5l7 7"/>',
  cetak: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
};
const ikon = (k, ukuran = 20) => `<svg viewBox="0 0 24 24" width="${ukuran}" height="${ukuran}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON_AKSI[k]}</svg>`;
const SVG_TUTUP = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const tombolTutup = () => `<button class="struk-ib tutup" data-close type="button" title="Tutup" aria-label="Tutup">${SVG_TUTUP}</button>`;
/** Tombol aksi berupa ikon berwarna + label kecil. gambar: kunci IKON_AKSI / ICON, atau emoji. */
function tileAksi({ id = "", warna, gambar, label, href = "", garis = false }){
  const svg = IKON_AKSI[gambar] ? ikon(gambar, 22) : ICON[gambar] ? `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[gambar]}</svg>` : `<span style="font-size:20px">${gambar}</span>`;
  const ik = `<span class="ik${garis ? " garis" : ""}" style="--c:${warna}">${svg}</span>`;
  return href ? `<a class="aksi-tile" ${id ? `id="${id}"` : ""} href="${href}" target="_blank" rel="noopener">${ik}${label}</a>` : `<button class="aksi-tile" ${id ? `id="${id}"` : ""} type="button">${ik}${label}</button>`;
}

/** Setelah Bayar & Cetak: pilih cara mencetak (tidak langsung membuka dialog print). */
function pilihCetak(s){
  const mode = { langsung: "printer bawaan iMin", bt: D.btNama ? `printer Bluetooth ${D.btNama}` : "printer Bluetooth", rawbt: "aplikasi RawBT", chrome: NATIVE ? "layanan cetak Android" : "printer komputer" }[D.modeCetak] || (NATIVE ? "layanan cetak Android" : "printer komputer");
  const opsi = [
    ["struk", "🧾", "Struk kasir", `Kertas ${D.kertas == 80 ? "80" : "58"} mm lewat ${mode}`],
    ["nota", "📄", "Nota (setengah A4)", "Invoice berlogo & tanda tangan, bisa diedit dulu"],
    ["pdf", "📥", "PDF struk", "Simpan / kirim sebagai file, ukuran kertas termal"],
    ...(s.kartu ? [["kartu", "💌", "Kartu ucapan", "Ucapan dari pelanggan, seukuran desain Canva"]] : []),
    ...(nomorWA(s.hp) ? [["wa", "💬", "Kirim ke WhatsApp", `Struk / ucapan ke ${s.hp}`]] : []),
    ["lihat", "👁️", "Lihat struk dulu", "Pratinjau, lalu pilih tindakan"],
  ];
  modal(`<h3>✅ Tersimpan: ${esc(s.no)}</h3>
    <p class="small muted" style="margin:0 0 8px">Total ${rp(s.total)}${s.bayar > s.total && s.metode === "Tunai" ? ` · Kembali <b>${rp(s.bayar - s.total)}</b>` : sisaTagihan(s) ? ` · Sisa <b>${rp(sisaTagihan(s))}</b>` : ""}. Mau dicetak dengan cara apa?</p>
    <div class="pilih-cetak">${opsi.map(([k, , judul, ket]) => `<button type="button" class="opsi-cetak w-${k}" data-c="${k}"><span class="ik">${ikon(k, 26)}</span><span><b>${judul}</b><small>${esc(ket)}</small></span></button>`).join("")}</div>
    <div class="actions"><button class="btn" data-close>Lewati (tidak dicetak)</button></div>`, m => {
    $$(".opsi-cetak", m).forEach(b => b.onclick = () => {
      const c = b.dataset.c;
      if (c === "struk") { closeModal(); cetak(s); }
      else if (c === "nota") bukaNota(s);
      else if (c === "pdf") pdfStruk(s);
      else if (c === "kartu") bukaKartu(s.kartu);
      else if (c === "wa") kirimWA(s);
      else lihatStruk(s);
    });
  });
}
async function simpanTransaksi(print, tombol){
  if (!cart.items.length) return;
  segarkanReady();
  const wajib = (id, pesan) => { toast(pesan); const el = $("#" + id); if (el) { el.focus(); el.classList.add("salah"); setTimeout(() => el.classList.remove("salah"), 2500); } };
  if (!String(cart.pelanggan || "").trim() || String(cart.pelanggan).trim().toUpperCase() === "CUSTOMER") return wajib("cCust", "Isi nama pelanggan dulu");
  const digitHp = String(cart.hp || "").replace(/\D/g, "").length;
  if (digitHp < 9 || digitHp > 15 || !/^\+?[\d\s-]+$/.test(String(cart.hp).trim())) return wajib("cHp", "Isi nomor HP pelanggan yang benar (contoh 0812xxxxxxx)");
  if (cart.bayarMode === "dp" && !(cart.bayar > 0)) return toast("Isi nominal DP dulu");
  if (cart.bayarMode === "dp" && cart.bayar >= cartTagihan()) return toast("Nominal DP sama atau lebih dari total. Pilih Lunas bila dibayar penuh.");
  const dt = cart.detail || {};
  if (!adaCustom() || !dt.barang_sendiri) { delete dt.barang_sendiri; delete dt.barang_ket; delete dt.barang_campur; }
  dt.tambahan = cart.items.filter(i => i.tambahan).map(i => `${toTitle(i.nama)} ×${fq(i.qty)}`).join(", ") || undefined;
  const jenis = cart.pesanan && JENIS_PS[cart.jenis] && !["buket_uang", "buket_costume"].includes(cart.jenis) ? cart.jenis : isianKeranjang() ? "buket_uang" : dt.barang_sendiri ? "buket_costume" : "";
  if (dt.barang_sendiri && !String(dt.barang_ket || "").trim()) return wajib("bcKet", "Isi barang yang dibawa pelanggan untuk buket custom");
  if (jenis === "buket_uang" && !dt.isi_sendiri && !(num(dt.isian) > 0)) return wajib("juIsi", "Isi total uang isian buket uang, atau pilih \"Pelanggan isi sendiri\"");
  if (jenis === "dekorasi" && !String(dt.macam || "").trim()) return wajib("jdMacam", "Isi macam dekorasi dulu");
  if (jenis === "sewa" && !dt.kembali_tgl) return wajib("jsKem", "Isi tanggal barang sewaan kembali");
  const timIds = jenis === "dekorasi" && Array.isArray(dt.tim_id) ? dt.tim_id.filter(id => B.staf.some(u => u.id === id)) : [];
  const detailKirim = jenis ? Object.fromEntries(Object.entries({ ...dt,
    tim: timIds.map(id => B.staf.find(u => u.id === id).nama), tim_id: undefined,
    barang: jenis === "sewa" ? (String(dt.barang || "").trim() || cart.items.map(i => toTitle(i.nama) + (i.qty != 1 ? " ×" + fq(i.qty) : "")).join(", ")) : dt.barang,
    musim: jenis === "parcel" ? (dt.musim || "Lebaran") : dt.musim,
    insentif: jenis === "dekorasi" && timIds.length ? (isAdmin() ? (dt.insentif ?? B.toko.ins_dekorasi) : B.toko.ins_dekorasi) : undefined,
  }).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))) : undefined;
  // Buket uang: bayaran gabungan (jasa + isian) dibagi — jasa dulu, sisanya uang isian; kelebihan = kembalian (ikut di bayar jasa).
  let bagiIsian = null;
  if (jenis === "buket_uang") {
    const isian = isianCart(), b = nilaiBayar(), bg = bagiBayar(cartTotal(), isian, b);
    if (dt.isi_sendiri) ["isian", "pecahan", "lembar", "isian_ket"].forEach(k => delete detailKirim[k]);
    bagiIsian = { jasa: b - bg.isian };
    if (!dt.isi_sendiri) Object.assign(detailKirim, { isian_dibayar: bg.isian, isian_terima: bg.isian >= isian, isian_metode: bg.isian ? cart.metode : undefined });
  }
  await coba(async () => {
    const s = await api("POST", "/api/penjualan", {
      tgl: isAdmin() ? (cart.tgl || today()) : undefined, pelanggan: cart.pelanggan, hp: cart.hp, metode: cart.metode,
      bayar: bagiIsian ? bagiIsian.jasa : cart.bayarMode === "dp50" || cart.bayarMode === "dp" ? nilaiBayar() : (cart.bayar || undefined), diskon: cart.diskon || 0, ongkir: cart.ongkir || 0, catatan: cart.catatan,
      kartu: cart.kartuOn ? (cart.kartu || "") : "",
      // DP / belum lunas tanpa dicentang Pesanan → tetap jadi pesanan (ambil hari ini) supaya muncul di menu Pesanan & bisa dilunasi di sana.
      pesanan: cart.pesanan ? { tgl: cart.ambil_tgl || today(), jam: cart.ambil_jam || "", cara: cart.ambil_cara || "ambil", request: cart.request || "" }
        : nilaiBayar() < cartTagihan() ? { tgl: today(), jam: "", cara: "ambil", request: "" } : undefined,
      jenis: jenis || undefined, detail: detailKirim,
      items: cart.items.map(i => ({ product_id: i.product_id, nama: i.nama, kategori: i.kategori, harga: i.harga, qty: i.qty, ready: i.ready, pembuat_id: !i.ready && i.pembuat_id ? i.pembuat_id : undefined })),
    });
    // Dekorasi: insentif untuk tiap karyawan di tim (nominal per orang)
    for (const id of timIds) {
      await api("POST", "/api/insentif-lain", { user_id: id, jenis: "dekorasi", nominal: isAdmin() ? detailKirim.insentif : undefined, ket: `Dekorasi ${s.no} · ${toTitle(s.pelanggan)}`.slice(0, 200) })
        .catch(e => toast(`Insentif dekorasi ${B.staf.find(u => u.id === id)?.nama || ""} gagal dicatat: ${e.message}`));
    }
    if (jenis === "dekorasi") ingatMacam("dekor", dt.macam); if (jenis === "mahar") ingatMacam("mahar", dt.isi);
    saleTerakhir = s; resetCart(); daftarPel = null;
    $("#cart")?.classList.remove("open");
    toast(`Tersimpan: ${s.no}`);
    await muatUlang(); drawGrid(); drawCart();
    if (print) setTimeout(() => pilihCetak(s), 200);
    // Ucapan terima kasih otomatis lewat WhatsApp (bila diaktifkan & ada no HP)
    // Bayar & Cetak: WhatsApp hanya jadi salah satu pilihan (tidak dibuka otomatis).
    if (!print && B.toko.wa_otomatis && nomorWA(s.hp)) setTimeout(() => kirimWA(s), 300);
    setTimeout(cekSync, 3000);
  }, tombol);
}

/* ================= TRANSAKSI ================= */
let rDari = "", rSampai = "", rQ = "", rData = [], rUnit = "";
async function vRiwayat(){
  if (!rDari) rDari = rSampai = today();
  if (!isAdmin()) rDari = rSampai = today();
  $("#main").innerHTML = `
    <div class="view-head"><h2>Transaksi</h2><span class="sp"></span>
      ${isAdmin() ? `<input type="date" id="rD" value="${rDari}" style="width:auto" aria-label="Dari"><span class="muted">s/d</span><input type="date" id="rS" value="${rSampai}" style="width:auto" aria-label="Sampai"><button class="btn sm" id="rHari" type="button">Hari ini</button><button class="btn sm" id="rPel" type="button">Data pelanggan</button>` : `<span class="muted small">Hari ini, ${tglID(today())}</span>`}</div>
    <input type="search" id="rQ" placeholder="Cari no invoice, pelanggan, atau barang…" value="${esc(rQ)}" style="margin-bottom:12px">
    <button class="btn pri" id="rLap" type="button" style="width:100%;margin-bottom:12px">📤 Kirim laporan (WA / bagikan)</button>
    <div id="rSum" class="kpis" style="margin-bottom:12px"></div>
    <div id="rList"><div class="empty">Memuat…</div></div>
    ${isAdmin() ? `<div class="row" style="margin-top:16px"><span class="sp" style="flex:1"></span><button class="btn ghost sm danger-teks" id="rHapusSemua" type="button">Hapus semua transaksi di tanggal ini…</button></div>` : ""}`;
  if (isAdmin()) {
    $("#rD").onchange = e => { rDari = e.target.value; if (rSampai < rDari) rSampai = rDari; vRiwayat(); };
    $("#rS").onchange = e => { rSampai = e.target.value; if (rSampai < rDari) rDari = rSampai; vRiwayat(); };
    $("#rHari").onclick = () => { rDari = rSampai = today(); vRiwayat(); };
  }
  let t; $("#rQ").oninput = e => { rQ = e.target.value; clearTimeout(t); t = setTimeout(muatRiwayat, 300); };
  const hs = $("#rHapusSemua"); if (hs) hs.onclick = hapusRentang;
  $("#rLap").onclick = laporanWA;
  const rp_ = $("#rPel"); if (rp_) rp_.onclick = dataPelanggan;
  await muatRiwayat();
}
async function muatRiwayat(){
  await coba(async () => {
    const semuaR = await api("GET", `/api/penjualan?dari=${rDari}&sampai=${rSampai}&q=${encodeURIComponent(rQ.trim())}`);
    if (view !== "riwayat") return;
    const su = $("#rUnit"); if (su) su.remove();
    $("#rList").insertAdjacentHTML("beforebegin", saringUnit("rUnit", semuaR, rUnit));
    $$("#rUnit button").forEach(b => b.onclick = () => { rUnit = b.dataset.u; muatRiwayat(); });
    rData = rUnit ? semuaR.filter(s => unitTrx(s).includes(rUnit)) : semuaR;
    const ok = rData.filter(s => !s.batal_at), omzet = ok.reduce((a, s) => a + s.total, 0), piutang = ok.reduce((a, s) => a + Math.max(0, s.total - s.bayar), 0);
    const per = m => ok.filter(s => s.metode === m).reduce((a, s) => a + Math.min(s.bayar, s.total), 0);
    $("#rSum").innerHTML = `<div class="kpi"><div class="l">Omzet</div><div class="v num">${rp(omzet)}</div></div><div class="kpi"><div class="l">Transaksi</div><div class="v num">${ok.length}</div></div><div class="kpi"><div class="l">Tunai diterima</div><div class="v num">${rp(per("Tunai"))}</div></div><div class="kpi"><div class="l">Transfer + QRIS</div><div class="v num">${rp(per("Transfer") + per("QRIS"))}</div></div>${piutang ? `<div class="kpi"><div class="l">Belum lunas (DP)</div><div class="v num" style="color:var(--warn)">${rp(piutang)}</div></div>` : ""}`;
    $("#rList").innerHTML = rData.length ? `<div class="list">${rData.map(s => `<div class="li click ${s.batal_at ? "void" : ""}" data-id="${s.id}">
      <div class="main"><div class="t">${esc(s.pelanggan)} <span class="code">${esc(s.no)}</span> ${unitTrx(s).map(u => lencanaUnit(u)).join(" ")}</div><div class="small muted">${tglPendek(s.tgl)} ${s.jam} · ${esc(s.kasir)} · ${s.items.map(i => esc(i.nama) + (i.qty != 1 ? " ×" + fq(i.qty) : "")).join(", ")}</div></div>
      <div style="text-align:right"><div class="num" style="font-weight:700">${rp(s.total)}</div>${s.batal_at ? `<span class="pill bad">BATAL</span>` : s.bayar < s.total ? `<span class="pill warn">DP</span>` : `<span class="pill metode-${/tunai/i.test(s.metode) ? "tunai" : /qris/i.test(s.metode) ? "qris" : "tf"}">${/tunai/i.test(s.metode) ? "💵" : /qris/i.test(s.metode) ? "📱" : "🏦"} ${esc(s.metode)}</span>`}</div></div>`).join("")}</div>`
      : `<div class="list"><div class="empty">Belum ada transaksi pada periode ini. Transaksi dari menu Kasir akan muncul di sini.</div></div>`;
    $$("#rList .li").forEach(r => r.onclick = () => { const s = rData.find(x => x.id === +r.dataset.id); if (s) lihatStruk(s, () => muatRiwayat()); });
  });
}

/* ================= KONTEN: Instagram & TikTok → insentif buat konten otomatis ================= */
const PF_KONTEN = { instagram: { ikon: "📸", nama: "Instagram" }, tiktok: { ikon: "🎵", nama: "TikTok" }, manual: { ikon: "✍️", nama: "Manual" } };
const ST_KONTEN = { hitung: ["ok", "Dihitung"], kembar: ["mut", "Sama dengan video lain"], batas: ["warn", "Lewat batas mingguan"], batal: ["bad", "Dibatalkan"], lama: ["mut", "Sebelum tersambung"] };
let knMinggu = null;
/** Kembali dari login Instagram/TikTok (?code=…&state=…): selesaikan penyambungan akun di server. */
async function selesaiSambungSosmed(){
  const q = new URLSearchParams(location.search), code = q.get("code"), state = q.get("state");
  if (!state || !/^(ig|tt)_/.test(state)) return;
  try { history.replaceState(null, "", "/#konten"); } catch {}
  if (q.get("error") || !code) { toast("Penyambungan dibatalkan"); return; }
  if (!isAdmin()) return;
  toast("Menyambungkan akun…");
  try { await api("POST", "/api/konten/sambung", { code, state }); toast(`${state.startsWith("ig_") ? "Instagram" : "TikTok"} tersambung ✅`); }
  catch (e) { toast("Gagal menyambungkan: " + e.message); }
  view = "konten"; render();
}
async function vKonten(){
  if (!knMinggu) knMinggu = today();
  $("#main").innerHTML = `<div class="view-head"><h2>🎬 Konten & insentif</h2></div><div id="knIsi"><div class="empty">Memuat…</div></div>`;
  const [a, b] = (() => { const d = new Date(knMinggu + "T00:00:00"), h = (d.getDay() + 6) % 7; const s = new Date(d - h * 864e5), e = new Date(s.getTime() + 6 * 864e5); const f = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; return [f(s), f(e)]; })();
  const D = await api("GET", `/api/konten?dari=${a}&sampai=${b}`).catch(e => { $("#knIsi").innerHTML = `<div class="empty">${esc(e.message)}</div>`; return null; });
  if (!D || view !== "konten") return;
  const hitung = D.daftar.filter(x => x.status === "hitung").length, pen = B.staf.find(u => u.id === D.penerima_id);
  const kartuAkun = (k, p) => `<div class="panel stack" style="gap:6px"><div class="row" style="align-items:center;gap:8px"><b style="font-size:16px">${PF_KONTEN[p].ikon} ${PF_KONTEN[p].nama}</b><span class="sp" style="flex:1"></span>
      ${k.tersambung ? `<span class="pill ok">Tersambung</span>` : `<span class="pill mut">Belum tersambung</span>`}</div>
      ${k.tersambung ? `<div class="small">${esc(k.nama)} · sejak ${esc(k.mulai)}${k.cek ? ` · dicek ${esc(k.cek)}` : ""}</div>` : ""}
      ${k.galat ? `<div class="small" style="color:var(--bad)">⚠️ ${esc(k.galat)}</div>` : ""}
      <div class="row" style="gap:6px;flex-wrap:wrap">${k.tersambung ? `<button class="btn sm ghost" data-putus="${p}" type="button">Putuskan</button>` : `<button class="btn sm pri" data-sambung="${p}" type="button" ${k.app ? "" : "disabled"}>Sambungkan</button>`}
      ${k.app ? "" : `<span class="small muted">Isi kunci aplikasi di ⚙️ Pengaturan konten dulu</span>`}</div></div>`;
  $("#knIsi").innerHTML = `
    <div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="l">Video dihitung minggu ini</div><div class="v num">${hitung} / ${D.maks_minggu}</div></div>
      <div class="kpi"><div class="l">Insentif minggu ini</div><div class="v num">${rp(D.daftar.reduce((s, x) => s + (x.status === "hitung" ? x.nominal || 0 : 0), 0))}</div></div>
      <div class="kpi"><div class="l">Per video · penerima</div><div class="v num" style="font-size:16px">${rp(D.nominal)} · ${pen ? esc(pen.nama) : `<span style="color:var(--warn)">belum dipilih</span>`}</div></div></div>
    <div class="grid2" style="margin-bottom:12px">${kartuAkun(D.ig, "instagram")}${kartuAkun(D.tt, "tiktok")}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px"><button class="btn" id="knCek" type="button">🔄 Cek unggahan sekarang</button><button class="btn" id="knManual" type="button">+ Catat dari link</button><button class="btn" id="knAtur" type="button">⚙️ Pengaturan konten</button></div>
    <div class="row" style="align-items:center;gap:6px;margin-bottom:8px"><button class="btn sm" id="knPrev" type="button">‹</button><b style="flex:1;text-align:center">${tglID(a)} – ${tglID(b)}</b><button class="btn sm" id="knNext" type="button" ${b >= today() ? "disabled" : ""}>›</button></div>
    ${D.daftar.length ? `<div class="list">${D.daftar.map(x => `<div class="li"><div class="main"><div class="t">${PF_KONTEN[x.platform]?.ikon || ""} ${esc(String(x.caption || "(tanpa keterangan)").split("\n")[0].slice(0, 90))}</div>
        <div class="small muted">${esc(tglID(x.tgl))} · ${esc(PF_KONTEN[x.platform]?.nama || x.platform)} · <select class="kn-pb" data-kpb="${x.id}" aria-label="Pembuat" style="width:auto;padding:2px 6px;font-size:12px"><option value="">— pembuat —</option>${B.staf.map(u => `<option value="${u.id}" ${x.user_id === u.id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select>${x.oleh === "manual" ? " · dicatat manual" : ""}${x.url ? ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">lihat</a>` : ""}</div></div>
        <div style="text-align:right"><span class="pill ${ST_KONTEN[x.status]?.[0] || "mut"}">${ST_KONTEN[x.status]?.[1] || esc(x.status)}</span>${x.status === "hitung" && x.nominal ? `<div class="num small" style="margin-top:4px">${rp(x.nominal)}</div>` : ""}
          <div style="margin-top:4px">${x.status === "hitung" ? `<button class="btn sm ghost" data-kst="${x.id}" data-v="batal" type="button">Batalkan</button>` : x.status !== "lama" ? `<button class="btn sm ghost" data-kst="${x.id}" data-v="hitung" type="button">Hitung</button>` : ""}</div></div></div>`).join("")}</div>`
      : `<div class="list"><div class="empty">Belum ada video minggu ini.</div></div>`}
    <p class="small muted">Hanya <b>video</b> yang dihitung (Instagram: video/reels di feed, TikTok: video). Video yang sama diunggah di Instagram & TikTok dihitung <b>1 kali</b>. Maksimal ${D.maks_minggu} video per minggu (Senin–Minggu); insentif masuk ke Gaji sebagai <b>Buat konten</b>.</p>`;
  $("#knPrev").onclick = () => { const d = new Date(a + "T00:00:00"); d.setDate(d.getDate() - 7); knMinggu = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; vKonten(); };
  $("#knNext").onclick = () => { const d = new Date(a + "T00:00:00"); d.setDate(d.getDate() + 7); knMinggu = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; vKonten(); };
  $("#knCek").onclick = e => coba(async () => { const r = await api("POST", "/api/konten/cek", {}); toast(r.baru ? `${r.baru} video baru tercatat` : "Tidak ada video baru"); vKonten(); }, e.target);
  $("#knManual").onclick = () => kontenManual(pen);
  $("#knAtur").onclick = () => aturKonten(D);
  $$("[data-sambung]").forEach(x => x.onclick = () => coba(async () => { const r = await api("POST", "/api/konten/mulai-sambung", { platform: x.dataset.sambung, asal: location.origin }); location.href = r.url; }, x));
  $$("[data-putus]").forEach(x => x.onclick = () => konfirmasi(`Putuskan ${PF_KONTEN[x.dataset.putus].nama}?`, "Unggahan baru tidak akan dicek lagi sampai disambungkan ulang. Catatan lama tetap ada.", "Putuskan", async () => { await api("POST", "/api/konten/putus", { platform: x.dataset.putus }); vKonten(); }));
  $$("[data-kpb]").forEach(x => x.onchange = () => { if (!x.value) return; coba(async () => { const r = await api("POST", `/api/konten/${x.dataset.kpb}/pembuat`, { user_id: +x.value }); toast(`Pembuat: ${r.nama}`); }); });
  $$("[data-kst]").forEach(x => x.onclick = () => coba(async () => { await api("POST", `/api/konten/${x.dataset.kst}/status`, { status: x.dataset.v }); toast(x.dataset.v === "batal" ? "Dibatalkan, insentifnya dihapus" : "Dihitung sebagai video tersendiri"); vKonten(); }, x));
}
function kontenManual(pen){
  modal(`<h3>+ Catat video dari link</h3>
    <label class="f">Link video Instagram / TikTok<input type="url" id="kmU" placeholder="https://www.instagram.com/reel/… atau https://www.tiktok.com/@…/video/…"></label>
    <div class="row"><label class="f grow">Tanggal unggah<input type="date" id="kmT" value="${today()}" max="${today()}"></label>
      <label class="f grow">Pembuat konten<select id="kmP">${B.staf.map(u => `<option value="${u.id}" ${pen && pen.id === u.id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label></div>
    <label class="f">Keterangan / caption (untuk mengenali video yang sama)<input type="text" id="kmK" maxlength="300"></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="kmOk" type="button">Catat</button></div>`, m => {
    $("#kmOk", m).onclick = e => coba(async () => {
      const r = await api("POST", "/api/konten", { url: $("#kmU", m).value.trim(), tgl: $("#kmT", m).value, user_id: +$("#kmP", m).value, ket: $("#kmK", m).value.trim() });
      closeModal(); toast(r.status === "hitung" ? "Dicatat & dihitung insentifnya" : r.status === "kembar" ? "Dicatat — sama dengan video lain, tidak dihitung lagi" : "Dicatat — batas minggu ini sudah tercapai"); vKonten();
    }, e.target);
  });
}
async function aturKonten(D){
  const redirect = location.origin + "/";
  const T = await api("GET", "/api/tugas/setelan").catch(() => ({ wajib_konten: [] }));
  const wajib = Object.fromEntries((T.wajib_konten || []).map(w => [w.user_id, w.min]));
  modal(`<h3>⚙️ Pengaturan konten</h3><div class="stack">
    <div class="row"><label class="f grow">Penerima insentif (pembuat konten)<select id="akP"><option value="">— pilih —</option>${B.staf.map(u => `<option value="${u.id}" ${D.penerima_id === u.id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label></div>
    <div class="f"><span>Wajib buat konten (diingatkan tiap minggu) — isi minimal video per minggu, kosongkan bila tidak wajib</span>
      <div class="stack" style="gap:4px">${B.staf.map(u => `<label class="row small" style="align-items:center;gap:8px"><span style="flex:1">${esc(u.nama)}</span><input type="number" data-wk="${u.id}" value="${wajib[u.id] || ""}" min="0" step="1" inputmode="numeric" placeholder="—" style="width:80px"> / minggu</label>`).join("")}</div></div>
    <div class="row"><label class="f grow">Insentif per video<input type="number" id="akN" value="${D.nominal}" min="0" step="500" inputmode="numeric"></label><label class="f grow">Maks. video / minggu<input type="number" id="akM" value="${D.maks_minggu}" min="1" step="1" inputmode="numeric"></label></div>
    <details class="panel"><summary><b>📸 Kunci aplikasi Instagram</b> ${D.ig.app ? `<span class="pill ok">terisi</span>` : ""}</summary><div class="stack small" style="margin-top:8px">
      <ol style="margin:0;padding-left:18px"><li>Akun Instagram toko harus <b>akun profesional</b> (Bisnis / Kreator): Instagram → Pengaturan → Jenis akun.</li>
        <li>Buka <b>developers.facebook.com</b> → My Apps → <b>Create App</b> → pilih kasus penggunaan <b>Instagram</b> (“Manage messaging & content on Instagram”).</li>
        <li>Di <b>API setup with Instagram login</b>: tambahkan akun Instagram toko sebagai <b>Instagram tester</b> (lalu terima undangannya di Instagram → Pengaturan → Aplikasi & situs web), dan isi <b>OAuth redirect URI</b>: <code>${esc(redirect)}</code></li>
        <li>Salin <b>Instagram app ID</b> & <b>Instagram app secret</b> ke kolom di bawah.</li></ol>
      <label class="f">Instagram app ID<input type="text" id="akIgId" value="${esc(D.ig.app_id)}" autocomplete="off"></label>
      <label class="f">Instagram app secret<input type="password" id="akIgS" placeholder="${D.ig.app ? "(tersimpan — kosongkan bila tidak diubah)" : ""}" autocomplete="off"></label></div></details>
    <details class="panel"><summary><b>🎵 Kunci aplikasi TikTok</b> ${D.tt.app ? `<span class="pill ok">terisi</span>` : ""}</summary><div class="stack small" style="margin-top:8px">
      <ol style="margin:0;padding-left:18px"><li>Buka <b>developers.tiktok.com</b> → Manage apps → <b>Connect an app</b>.</li>
        <li>Tambahkan produk <b>Login Kit</b> (Web) dengan Redirect URI <code>${esc(redirect)}</code>, dan scope <b>user.info.basic</b> & <b>video.list</b>.</li>
        <li>Pakai mode <b>Sandbox</b> dan tambahkan akun TikTok toko sebagai <b>Target user</b> (atau ajukan review aplikasi).</li>
        <li>Salin <b>Client key</b> & <b>Client secret</b> ke kolom di bawah.</li></ol>
      <label class="f">TikTok client key<input type="text" id="akTtK" value="${esc(D.tt.app_key)}" autocomplete="off"></label>
      <label class="f">TikTok client secret<input type="password" id="akTtS" placeholder="${D.tt.app ? "(tersimpan — kosongkan bila tidak diubah)" : ""}" autocomplete="off"></label></div></details>
    <p class="small muted" style="margin:0">Setelah kunci tersimpan, tekan <b>Sambungkan</b> di kartu Instagram / TikTok dan masuk dengan akun toko. Video yang diunggah <b>sebelum</b> tersambung tidak dihitung.</p></div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="akOk" type="button">Simpan</button></div>`, m => {
    $("#akOk", m).onclick = e => coba(async () => {
      const body = { penerima_id: $("#akP", m).value ? +$("#akP", m).value : null, nominal: num($("#akN", m).value), maks_minggu: num($("#akM", m).value) };
      const igId = $("#akIgId", m).value.trim(), igS = $("#akIgS", m).value.trim(), ttK = $("#akTtK", m).value.trim(), ttS = $("#akTtS", m).value.trim();
      if (igId || igS) body.ig_app = { id: igId, secret: igS };
      if (ttK || ttS) body.tt_app = { key: ttK, secret: ttS };
      await api("PUT", "/api/konten/setelan", body);
      await api("PUT", "/api/tugas/setelan", { wajib_konten: $$("[data-wk]", m).filter(x => num(x.value) > 0).map(x => ({ user_id: +x.dataset.wk, min: num(x.value) })) });
      closeModal(); toast("Pengaturan konten disimpan"); vKonten();
    }, e.target);
  });
}
/* ================= PENGINGAT TUGAS: konten mingguan & promosi bulanan ================= */
async function pengingatTugas(){
  try { if (sessionStorage.getItem("rg_tugas") === today()) return; } catch {}
  if ($("#modalRoot .modal")) { setTimeout(pengingatTugas, 3000); return; } // tunggu jendela lain (mis. pengingat pesanan) ditutup
  let L; try { L = await api("GET", "/api/tugas-saya"); } catch { return; }
  const belum = (L || []).filter(t => !t.selesai);
  if ($("#modalRoot .modal")) { setTimeout(pengingatTugas, 3000); return; }
  try { sessionStorage.setItem("rg_tugas", today()); } catch {}
  if (!belum.length) return;
  const baris = t => t.jenis === "jadwal" ? `<div class="li ide-pemicu"><div class="main"><div class="t">💡 ${t.besok ? "Besok" : "Hari ini"} jadwal konten (${esc(t.hari)})</div><div class="small"><b>${esc(t.judul)}</b></div><div class="small muted">“${esc(t.hook)}”</div></div></div>`
    : t.jenis === "konten" ? `<div class="li"><div class="main"><div class="t">🎬 Buat konten minggu ini</div><div class="small muted">Sudah <b>${t.n}</b> dari minimal <b>${t.min}</b> video (Senin–Minggu). Upload di Instagram / TikTok toko.</div></div></div>`
    : t.jenis === "promosi" ? `<div class="li"><div class="main"><div class="t">📣 Promosi bulan ini</div><div class="small muted">Sudah <b>${t.n}</b> dari minimal <b>${t.min}</b> promosi. Rencanakan promosi & dananya di menu Promosi.</div></div></div>`
    : `<div class="li"><div class="main"><div class="t">🎬 Konten ${esc(toTitle(t.nama))}</div><div class="small muted">Baru ${t.n} dari minimal ${t.min} video minggu ini</div></div></div>`;
  modal(`<h3>🔔 Pengingat tugas</h3><div class="list">${belum.map(baris).join("")}</div>
    <div class="actions" style="flex-wrap:wrap"><button class="btn" data-close>Nanti</button>
      ${belum.some(t => t.jenis === "konten") ? `<button class="btn" id="tgKonten" type="button">+ Konten saya (tempel link)</button>` : ""}
      ${belum.some(t => t.jenis === "jadwal" || t.jenis === "konten") ? `<button class="btn pri" id="tgIde" type="button">💡 Lihat ide konten</button>` : ""}
      ${belum.some(t => t.jenis === "promosi") ? `<button class="btn pri" id="tgPromo" type="button">Buka Promosi</button>` : ""}</div>`, m => {
    const k = $("#tgKonten", m); if (k) k.onclick = () => { closeModal(); kontenSaya(); };
    const ig = $("#tgIde", m); if (ig) ig.onclick = () => { closeModal(); pindah("idekonten"); };
    const p = $("#tgPromo", m); if (p) p.onclick = () => { closeModal(); pindah("promosi"); };
  });
}
/** Karyawan: tempel link video yang ia buat → tercatat sebagai kontennya (bila sudah terdeteksi otomatis, pembuatnya diganti). */
function kontenSaya(){
  modal(`<h3>🎬 Konten saya</h3><label class="f">Link video Instagram / TikTok yang kamu buat<input type="url" id="ksU" placeholder="https://www.instagram.com/reel/… atau https://www.tiktok.com/@…/video/…"></label>
    <p class="small muted" style="margin:0">Video yang sama di Instagram & TikTok cukup dicatat sekali.</p>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="ksOk" type="button">Catat</button></div>`, m => {
    $("#ksOk", m).onclick = e => coba(async () => { await api("POST", "/api/konten/klaim", { url: $("#ksU", m).value.trim() }); closeModal(); toast("Konten dicatat atas namamu ✅"); if (view === "idekonten") vIdeKonten(); }, e.target);
  });
}

/* ================= IDE & JADWAL KONTEN (TikTok / Reels) ================= */
let ikTgl = "", ikUser = 0;
async function vIdeKonten(){
  if (!ikTgl) ikTgl = today();
  $("#main").innerHTML = `<div class="view-head"><h2>💡 Ide & jadwal konten</h2></div><div id="ikIsi"><div class="empty">Memuat…</div></div>`;
  const D = await api("GET", `/api/konten/rencana?tgl=${ikTgl}${ikUser ? "&user_id=" + ikUser : ""}`).catch(e => { $("#ikIsi").innerHTML = `<div class="empty">${esc(e.message)}${LOKAL ? " (butuh internet)" : ""}</div>`; return null; });
  if (!D || view !== "idekonten") return;
  const geserMinggu = n => { const d = new Date(D.dari + "T00:00:00"); d.setDate(d.getDate() + 7 * n); ikTgl = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; vIdeKonten(); };
  const pct = Math.min(100, Math.round(D.n / Math.max(1, D.min) * 100));
  const kartu = (x, i) => {
    const st = x.selesai ? ["ok", "✅ Sudah"] : x.tgl === today() ? ["warn", "⏰ Hari ini"] : x.tgl < today() ? ["bad", "Terlewat"] : ["mut", "Nanti"];
    const capt = `${x.ide.caption}\n\n${x.ide.tag}`.trim();
    return `<div class="panel ide-kartu ${x.tgl === today() && !x.selesai ? "hari-ini" : ""}">
      <div class="row" style="align-items:center;gap:8px"><div class="ide-tgl"><b>${esc(x.hari)}</b><span>${esc(tglPendek(x.tgl))}</span></div>
        <div style="flex:1;min-width:0"><div class="small muted">${esc(x.ide.kategori || "")}${x.ide.momen ? ` · 🎉 ${esc(x.ide.momen.nama)} ${esc(tglPendek(x.ide.momen.tgl))}` : ""}${x.ide.sendiri ? " · ide toko" : ""}</div><b>${esc(x.ide.judul)}</b></div>
        <span class="pill ${st[0]}">${st[1]}</span></div>
      ${x.ide.hook ? `<div class="ide-hook">🎬 3 detik pertama: “${esc(x.ide.hook)}”</div>` : ""}
      ${x.ide.langkah && x.ide.langkah.length ? `<details><summary class="small"><b>Urutan shot (${x.ide.langkah.length})</b></summary><ol class="small" style="margin:6px 0 0;padding-left:20px">${x.ide.langkah.map(l => `<li>${esc(l)}</li>`).join("")}</ol></details>` : ""}
      ${capt ? `<div class="ide-capt small">${esc(capt)}</div>` : ""}
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${capt ? `<button class="btn sm" data-salin="${i}" type="button">📋 Salin caption</button>` : ""}
        <a class="btn sm ide-tt" href="${esc(x.ide.ref.tiktok)}" target="_blank" rel="noopener" title="Cari di TikTok: ${esc(x.ide.ref.cari)}">🎵 TikTok: “${esc(x.ide.ref.cari)}”</a>
        <a class="btn sm ide-ig" href="${esc(x.ide.ref.reels)}" target="_blank" rel="noopener">📸 Reels #${esc(x.ide.ref.hashtag)}</a>
        <a class="btn sm" href="${esc(x.ide.ref.tiktok_tag)}" target="_blank" rel="noopener">🎵 #${esc(x.ide.ref.hashtag)}</a>
        ${x.ide.ref.lain ? `<a class="btn sm" href="${esc(x.ide.ref.lain)}" target="_blank" rel="noopener">🔗 Referensi</a>` : ""}
        ${!x.selesai && !D.admin ? `<button class="btn sm pri" data-upload type="button">✅ Sudah upload</button>` : ""}</div></div>`;
  };
  $("#ikIsi").innerHTML = `
    ${D.admin && D.pembuat.length ? `<label class="f" style="max-width:320px">Pembuat konten<select id="ikU">${D.pembuat.map(u => `<option value="${u.id}" ${u.id === D.user_id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label>` : ""}
    <div class="panel ide-target">
      <div class="row" style="align-items:center;gap:10px"><div style="font-size:30px">🎯</div><div style="flex:1">
        <b>Target minggu ini${D.nama ? " · " + esc(toTitle(D.nama)) : ""}</b>
        <div class="small muted">Minimal <b>${D.min}</b> video (Senin–Minggu)${D.target_views ? ` · target <b>${angka(D.target_views)}</b> tayangan per video` : ""} · jadwal ${D.slot.map(x => esc(x.hari)).join(" & ")}</div></div>
        <b class="num" style="font-size:20px">${D.n}/${D.min}</b></div>
      <div class="ide-bar"><span style="width:${pct}%"></span></div></div>
    <div class="row" style="align-items:center;gap:6px;margin:12px 0 8px"><button class="btn sm" id="ikPrev" type="button">‹</button><b style="flex:1;text-align:center">${tglID(D.dari)} – ${tglID(D.sampai)}</b><button class="btn sm" id="ikNext" type="button">›</button></div>
    <div class="stack">${D.slot.map(kartu).join("")}</div>
    <p class="small muted">💡 Tips: tonton 2–3 contoh di TikTok / Reels dulu, pakai <b>audio yang sedang ramai</b>, rekam vertikal (9:16), 15–30 detik, tulisan besar di 3 detik pertama. Setelah upload, tekan <b>Sudah upload</b> & tempel link-nya.</p>
    ${D.admin ? `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" id="ikAtur" type="button">⚙️ Jadwal & target</button><button class="btn" id="ikIde" type="button">+ Ide sendiri</button></div>` : ""}`;
  $("#ikPrev").onclick = () => geserMinggu(-1); $("#ikNext").onclick = () => geserMinggu(1);
  const su = $("#ikU"); if (su) su.onchange = () => { ikUser = +su.value; vIdeKonten(); };
  $$("[data-salin]").forEach(b => b.onclick = async () => { const x = D.slot[+b.dataset.salin]; const t = `${x.ide.caption}\n\n${x.ide.tag}`.trim(); try { await navigator.clipboard.writeText(t); toast("Caption & hashtag disalin"); } catch { toast("Tidak bisa menyalin otomatis — tahan teks caption untuk menyalin"); } });
  $$("[data-upload]").forEach(b => b.onclick = kontenSaya);
  const ia = $("#ikAtur"); if (ia) ia.onclick = aturJadwalKonten;
  const ii = $("#ikIde"); if (ii) ii.onclick = () => ideSendiri();
}
async function aturJadwalKonten(){
  const J = await coba(() => api("GET", "/api/konten/jadwal")); if (!J) return;
  const NAMA = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  modal(`<h3>⚙️ Jadwal & target konten</h3><div class="stack">
    <div class="f"><span>Hari jadwal upload (ide muncul di pengingat pembuat konten pada hari itu & sehari sebelumnya)</span>
      <div class="row" style="gap:6px;flex-wrap:wrap">${NAMA.map((n, i) => `<label class="pill ${J.hari.includes(i + 1) ? "ok" : "mut"}" style="cursor:pointer;padding:6px 10px"><input type="checkbox" data-h="${i + 1}" ${J.hari.includes(i + 1) ? "checked" : ""} style="margin-right:4px">${n}</label>`).join("")}</div></div>
    <label class="f">Target tayangan per video<input type="number" id="ajV" value="${J.target_views}" min="0" step="100" inputmode="numeric"></label>
    <p class="small muted" style="margin:0">Minimal video per minggu diatur di menu Konten → ⚙️ Pengaturan konten (Wajib buat konten).</p>
    ${J.ide.length ? `<div class="f"><span>Ide sendiri (${J.ide.length})</span><div class="list">${J.ide.map((x, i) => `<div class="li"><div class="main"><div class="t">${esc(x.judul)}</div><div class="small muted">${esc(x.hook || "")}</div></div><button class="btn sm ghost" data-ie="${i}" type="button">Ubah</button><button class="btn sm ghost danger-teks" data-ih="${i}" type="button">Hapus</button></div>`).join("")}</div></div>` : ""}</div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="ajOk" type="button">Simpan</button></div>`, m => {
    $$("[data-h]", m).forEach(c => c.onchange = () => c.parentElement.className = "pill " + (c.checked ? "ok" : "mut"));
    $$("[data-ie]", m).forEach(b => b.onclick = () => ideSendiri(J, +b.dataset.ie));
    $$("[data-ih]", m).forEach(b => b.onclick = () => coba(async () => { const ide = J.ide.filter((_, i) => i !== +b.dataset.ih); await api("PUT", "/api/konten/jadwal", { ide }); toast("Ide dihapus"); aturJadwalKonten(); vIdeKonten(); }, b));
    $("#ajOk", m).onclick = e => coba(async () => {
      await api("PUT", "/api/konten/jadwal", { hari: $$("[data-h]:checked", m).map(c => +c.dataset.h), target_views: num($("#ajV", m).value) });
      closeModal(); toast("Jadwal konten disimpan"); vIdeKonten();
    }, e.target);
  });
}
async function ideSendiri(J, idx){
  if (!J) { J = await coba(() => api("GET", "/api/konten/jadwal")); if (!J) return; }
  const x = idx != null ? J.ide[idx] : {};
  modal(`<h3>${idx != null ? "Ubah ide" : "+ Ide konten sendiri"}</h3><div class="stack">
    <label class="f">Judul ide<input type="text" id="isJ" value="${esc(x.judul || "")}" maxlength="120" placeholder="Contoh: Review buket Thumbelina"></label>
    <label class="f">Kalimat pembuka (3 detik pertama)<input type="text" id="isH" value="${esc(x.hook || "")}" maxlength="200"></label>
    <label class="f">Urutan shot (1 baris = 1 shot)<textarea id="isL" rows="4">${esc((x.langkah || []).join("\n"))}</textarea></label>
    <label class="f">Caption<textarea id="isC" rows="2" maxlength="600">${esc(x.caption || "")}</textarea></label>
    <label class="f">Hashtag<input type="text" id="isT" value="${esc(x.tag || "#buketbunga #floristindramayu")}" maxlength="300"></label>
    <label class="f">Link video referensi (TikTok / Reels, boleh kosong)<input type="url" id="isR" value="${esc(x.ref || "")}" placeholder="https://www.tiktok.com/@…/video/…"></label>
    <label class="f">Kata kunci cari contoh<input type="text" id="isK" value="${esc(x.cari || "")}" maxlength="120" placeholder="Contoh: buket bunga aesthetic"></label></div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="isOk" type="button">Simpan ide</button></div>`, m => {
    $("#isOk", m).onclick = e => coba(async () => {
      const baru = { judul: $("#isJ", m).value.trim(), hook: $("#isH", m).value.trim(), langkah: $("#isL", m).value.split("\n").map(l => l.trim()).filter(Boolean), caption: $("#isC", m).value.trim(), tag: $("#isT", m).value.trim(), ref: $("#isR", m).value.trim(), cari: $("#isK", m).value.trim(), kategori: "Ide toko" };
      if (!baru.judul) throw new Error("Isi judul ide");
      const ide = [...J.ide]; if (idx != null) ide[idx] = baru; else ide.unshift(baru);
      await api("PUT", "/api/konten/jadwal", { ide }); closeModal(); toast("Ide disimpan — masuk giliran jadwal berikutnya"); vIdeKonten();
    }, e.target);
  });
}

/* ================= PROMOSI ================= */
let prBulan = "";
const ST_PROMO = { rencana: ["mut", "Rencana"], jalan: ["warn", "Berjalan"], selesai: ["ok", "Selesai"], batal: ["bad", "Batal"] };
async function vPromosi(){
  if (!prBulan) prBulan = today().slice(0, 7);
  $("#main").innerHTML = `<div class="view-head"><h2>📣 Promosi</h2><span class="sp"></span><input type="month" id="prB" value="${prBulan}" style="width:auto" aria-label="Bulan"></div><div id="prIsi"><div class="empty">Memuat…</div></div>`;
  $("#prB").onchange = e => { prBulan = e.target.value || today().slice(0, 7); vPromosi(); };
  const D = await api("GET", `/api/promosi?bulan=${prBulan}`).catch(e => { $("#prIsi").innerHTML = `<div class="empty">${esc(e.message)}</div>`; return null; });
  if (!D || view !== "promosi") return;
  const aktif = D.daftar.filter(p => p.status !== "batal"), dana = aktif.reduce((a, p) => a + (p.dana || 0), 0), keluar = aktif.reduce((a, p) => a + (p.dana_keluar || 0), 0);
  $("#prIsi").innerHTML = `
    <div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="l">Promosi bulan ini</div><div class="v num" style="${D.jumlah < D.min ? "color:var(--warn)" : ""}">${D.jumlah} / min ${D.min}</div></div>
      <div class="kpi"><div class="l">Rencana dana</div><div class="v num">${rp(dana)}</div></div>${D.admin ? `<div class="kpi"><div class="l">Dana sudah keluar</div><div class="v num">${rp(keluar)}</div></div>` : ""}</div>
    ${D.jumlah < D.min ? `<div class="note" style="margin-bottom:10px">⚠️ Bulan ini belum ada promosi${D.pic ? ` — penanggung jawab: <b>${esc(D.pic.nama)}</b>` : ""}. Minimal ${D.min}× per bulan.</div>` : ""}
    <div class="row" style="gap:6px;margin-bottom:10px;flex-wrap:wrap"><button class="btn pri" id="prBaru" type="button">+ Promosi baru</button>${D.admin ? `<button class="btn" id="prAtur" type="button">⚙️ Penanggung jawab</button>` : ""}</div>
    ${D.daftar.length ? `<div class="list">${D.daftar.map(p => `<div class="li click" data-pr="${p.id}"><div class="main"><div class="t">${esc(p.judul)} <span class="pill ${ST_PROMO[p.status]?.[0] || "mut"}">${ST_PROMO[p.status]?.[1] || esc(p.status)}</span></div>
        <div class="small muted">${esc(p.jenis)} · ${esc(tglID(p.mulai))}${p.selesai !== p.mulai ? " – " + esc(tglID(p.selesai)) : ""} · oleh ${esc(p.oleh)}</div>${p.ket ? `<div class="small">${esc(p.ket.slice(0, 120))}</div>` : ""}</div>
        <div style="text-align:right"><div class="num" style="font-weight:700">${rp(p.dana)}</div>${p.expense_id ? `<span class="pill ok">dana keluar ${rp(p.dana_keluar)}</span>` : p.dana ? `<span class="pill mut">belum dicairkan</span>` : ""}</div></div>`).join("")}</div>`
      : `<div class="list"><div class="empty">Belum ada promosi di bulan ini. Tekan <b>+ Promosi baru</b>.</div></div>`}`;
  $("#prBaru").onclick = () => formPromosi(null, D);
  const at = $("#prAtur"); if (at) at.onclick = aturPromosi;
  $$("[data-pr]").forEach(x => x.onclick = () => formPromosi(D.daftar.find(p => p.id === +x.dataset.pr), D));
}
function formPromosi(p, D){
  const d = p || { judul: "", jenis: "Diskon", mulai: today(), selesai: today(), dana: 0, ket: "", status: "rencana" };
  modal(`<h3>${p ? "Ubah promosi" : "📣 Promosi baru"}</h3><div class="stack">
    <label class="f">Nama promosi *<input type="text" id="fpJ" value="${esc(d.judul)}" placeholder="Mis. Diskon 10% buket wisuda" maxlength="120"></label>
    <div class="f"><span>Jenis (bisa ketik sendiri)</span><input type="text" id="fpT" list="fpTL" value="${esc(d.jenis)}"><datalist id="fpTL">${D.jenis.map(j => `<option value="${esc(j)}">`).join("")}</datalist></div>
    <div class="row"><label class="f grow">Mulai<input type="date" id="fpM" value="${d.mulai}"></label><label class="f grow">Selesai<input type="date" id="fpS" value="${d.selesai}"></label></div>
    <label class="f">Dana promosi (Rp)<input type="number" id="fpD" value="${d.dana || ""}" min="0" step="5000" inputmode="numeric" placeholder="0"></label>
    <label class="f">Keterangan / target / mekanisme<textarea id="fpK" rows="3" placeholder="Mis. iklan IG 7 hari, target 30 pesanan; giveaway follow & tag 3 teman">${esc(d.ket)}</textarea></label>
    <div class="seg" id="fpSt" style="display:flex">${Object.entries(ST_PROMO).map(([k, v]) => `<button type="button" data-s="${k}" style="flex:1" class="${d.status === k ? "on" : ""}">${v[1]}</button>`).join("")}</div>
    ${p && D.admin && !p.expense_id && p.status !== "batal" ? `<button class="btn" id="fpDana" type="button">💸 Catat dana keluar (pengeluaran Promosi)</button>` : ""}
    ${p && p.expense_id ? `<p class="small muted" style="margin:0">Dana ${rp(p.dana_keluar)} sudah dicatat sebagai pengeluaran Promosi.</p>` : ""}</div>
    <div class="actions" style="flex-wrap:wrap">${p && !p.expense_id ? `<button class="btn ghost danger-teks" id="fpHapus" type="button">Hapus</button>` : ""}<button class="btn" data-close>Batal</button><button class="btn pri" id="fpOk" type="button">Simpan</button></div>`, m => {
    let st = d.status;
    $$("#fpSt button", m).forEach(b => b.onclick = () => { st = b.dataset.s; $$("#fpSt button", m).forEach(x => x.classList.toggle("on", x === b)); });
    const baca = () => ({ judul: $("#fpJ", m).value.trim(), jenis: $("#fpT", m).value.trim(), mulai: $("#fpM", m).value, selesai: $("#fpS", m).value || $("#fpM", m).value, dana: num($("#fpD", m).value) || 0, ket: $("#fpK", m).value.trim(), status: st });
    $("#fpOk", m).onclick = e => coba(async () => { await api(p ? "PUT" : "POST", p ? `/api/promosi/${p.id}` : "/api/promosi", baca()); closeModal(); toast("Promosi disimpan"); vPromosi(); }, e.target);
    const h = $("#fpHapus", m); if (h) h.onclick = () => konfirmasi("Hapus promosi ini?", p.judul, "Hapus", async () => { await api("DELETE", `/api/promosi/${p.id}`); vPromosi(); });
    const dn = $("#fpDana", m); if (dn) dn.onclick = e => coba(async () => {
      await api("PUT", `/api/promosi/${p.id}`, baca());
      const r = await api("POST", `/api/promosi/${p.id}/dana`, { nominal: num($("#fpD", m).value) || p.dana });
      closeModal(); toast(`Dana promosi ${rp(r.nominal)} dicatat di Pengeluaran`); vPromosi(); }, e.target);
  });
}
async function aturPromosi(){
  const T = await coba(() => api("GET", "/api/tugas/setelan")); if (!T) return;
  modal(`<h3>⚙️ Promosi</h3>
    <label class="f">Penanggung jawab promosi (diingatkan & bisa membuka menu Promosi)<select id="apP"><option value="">— tidak ada —</option>${B.staf.map(u => `<option value="${u.id}" ${T.pic_promosi_id === u.id ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label>
    <label class="f">Minimal promosi per bulan<input type="number" id="apM" value="${T.min_promosi_bulan}" min="1" step="1" inputmode="numeric"></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="apOk" type="button">Simpan</button></div>`, m => {
    $("#apOk", m).onclick = e => coba(async () => { await api("PUT", "/api/tugas/setelan", { pic_promosi_id: $("#apP", m).value ? +$("#apP", m).value : null, min_promosi_bulan: num($("#apM", m).value) || 1 }); await muatUlang(); closeModal(); toast("Disimpan"); vPromosi(); }, e.target);
  });
}
/** Laporan penjualan periode yang dipilih, sebagai teks WA — kirim ke WA atau bagikan ke aplikasi lain. */
async function laporanWA(){
  const data = await coba(() => api("GET", `/api/penjualan?dari=${rDari}&sampai=${rSampai}`)); if (!data) return;
  const L = isAdmin() ? await api("GET", `/api/laporan?dari=${rDari}&sampai=${rSampai}`).catch(() => null) : null;
  const P = await api("GET", `/api/produksi?dari=${rDari}&sampai=${rSampai}`).catch(() => []);
  const susun = denganUang => {
    const ok = data.filter(s => !s.batal_at), batal = data.length - ok.length;
    const omzet = ok.reduce((a, s) => a + s.total, 0), per = m => ok.filter(s => s.metode === m).reduce((a, s) => a + Math.min(s.bayar, s.total), 0);
    const belum = ok.reduce((a, s) => a + sisaTagihan(s), 0), isian = ok.reduce((a, s) => a + isianDibayar(s), 0);
    const kat = {}; ok.forEach(s => s.items.forEach(i => { const k = i.kategori || "LAIN-LAIN"; kat[k] = kat[k] || { q: 0, n: 0 }; kat[k].q += i.qty; kat[k].n += i.harga * i.qty; }));
    const T = [`*LAPORAN PENJUALAN ${String(B.toko.nama_toko || "").toUpperCase()}*`, rDari === rSampai ? tglHari(rDari) : `${tglID(rDari)} s/d ${tglID(rSampai)}`, "",
      `💰 Omzet: *${rp(omzet)}*`, `🧾 Transaksi: ${ok.length}${batal ? ` (batal ${batal})` : ""}`,
      `💵 Tunai diterima: ${rp(per("Tunai"))}`, ...B.metode.filter(m => m !== "Tunai").map(m => `${m === "QRIS" ? "📱" : "🏦"} ${m}: ${rp(per(m))}`),
      ...(belum ? [`⏳ Belum lunas (DP): ${rp(belum)}`] : []),
      ...(isian ? [`💵 Uang isian buket uang (titipan, bukan omzet): ${rp(isian)}`] : [])];
    if (denganUang && L) T.push(`💸 Pengeluaran: ${rp(L.biaya || 0)}`, `📈 Laba bersih: *${rp(L.labaBersih || 0)}*`);
    const K = Object.entries(kat).sort((a, b) => b[1].n - a[1].n);
    if (K.length) T.push("", "*Per kategori*", ...K.map(([k, v]) => `• ${toTitle(k)}: ${fq(v.q)} pcs · ${rp(v.n)}`));
    if (P.length) {
      const g = {}; P.forEach(x => { const k = x.nama; g[k] = g[k] || { q: 0, o: {} }; g[k].q += x.qty; g[k].o[x.pembuat] = (g[k].o[x.pembuat] || 0) + x.qty; });
      T.push("", `*Produksi (dibuat)* — ${fq(P.reduce((a, x) => a + x.qty, 0))} barang`, ...Object.entries(g).sort((a, b) => b[1].q - a[1].q).map(([n, v]) => {
        const st = B.produk.find(p => p.nama === n); return `• ${toTitle(n).replace(/(\d)k\b/g, "$1K")} ×${fq(v.q)} (${Object.entries(v.o).map(([o, q]) => toTitle(o) + " " + fq(q)).join(", ")})${st ? ` · stok ready ${fq(st.stok)}` : ""}`; }));
    }
    if (ok.length) T.push("", "*Daftar transaksi*", ...ok.slice().reverse().map((s, i) => `${i + 1}. ${rDari === rSampai ? "" : tglPendek(s.tgl) + " "}${s.jam} ${toTitle(s.pelanggan)} — ${s.items.map(x => toTitle(x.nama).replace(/(\d)k\b/g, "$1K") + (x.qty != 1 ? " ×" + fq(x.qty) : "")).join(", ")} — ${rp(s.total)} (${s.metode}${sisaTagihan(s) ? ", DP" : ""})`));
    T.push("", `_Dikirim dari aplikasi ${toTitle(B.toko.nama_toko || "Rich Gallery")} · ${toTitle(B.me?.nama || "")}_`);
    return T.join("\n");
  };
  modal(`<h3>📤 Laporan penjualan</h3>
    ${L ? `<label class="row small"><input type="checkbox" id="lwUang"> Sertakan pengeluaran & laba (khusus admin)</label>` : ""}
    <textarea id="lwT" rows="14" style="font-size:13px"></textarea>
    <p class="small muted" style="margin:0">Teks bisa diedit dulu sebelum dikirim.</p>
    <div class="actions" style="flex-wrap:wrap"><button class="btn" data-close>Tutup</button><button class="btn" id="lwSalin" type="button">Salin</button>
      ${navigator.share ? `<button class="btn" id="lwShare" type="button">Bagikan…</button>` : ""}<button class="btn pri" id="lwWa" type="button">Kirim WA</button></div>`, m => {
    const isi = () => { $("#lwT", m).value = susun(!!$("#lwUang", m)?.checked); };
    isi(); const u = $("#lwUang", m); if (u) u.onchange = isi;
    $("#lwSalin", m).onclick = () => salinTeks($("#lwT", m).value, "Laporan disalin");
    const sh = $("#lwShare", m); if (sh) sh.onclick = () => navigator.share({ text: $("#lwT", m).value }).catch(() => {});
    $("#lwWa", m).onclick = () => bukaWA("", $("#lwT", m).value);
  });
}
/** Pelanggan reorder (admin): nama + no HP sama, diurutkan dari yang paling sering order. */
const baruReorder = p => `<div class="li rr-li"><span class="rr-no">${p.no}</span><div class="main"><div class="t">${esc(p.nama || "TANPA NAMA")} <span class="rr-x">${p.transaksi}×</span></div>
  <div class="small muted">${esc(p.hp ? samarHp(p.hp) : "tanpa no HP")} · terakhir ${tglPendek(p.terakhir)}${p.jarak_hari >= 1 ? ` · order tiap ±${p.jarak_hari} hari` : ""}${p.favorit ? `<br>❤️ ${esc(p.favorit)}` : ""}</div></div>
  <div style="text-align:right"><div class="num" style="font-weight:700">${rp(p.total)}</div>${nomorWA(p.hp) ? `<a class="btn sm" href="https://wa.me/${nomorWA(p.hp)}" target="_blank" rel="noopener">WA</a>` : ""}</div></div>`;
async function isiReorderLaporan(){
  const el = $("#lReorder"); if (!el) return;
  const R = await api("GET", "/api/pelanggan/reorder").catch(() => null);
  if (!R || !document.body.contains(el)) return;
  R.daftar.forEach((p, i) => p.no = i + 1);
  el.innerHTML = `<h3 style="font-size:16px;margin-bottom:6px">🔁 Pelanggan reorder <span class="small muted">semua waktu</span></h3>
    <div class="rr-ringkas"><div><b>${R.reorder}</b><small>pelanggan order ulang</small></div><div><b>${R.persen}%</b><small>dari ${R.pelanggan} pelanggan</small></div><div><b>${R.persenOmzet}%</b><small>omzet dari mereka</small></div></div>
    <div class="list">${R.daftar.slice(0, 10).map(baruReorder).join("") || `<div class="empty">Belum ada pelanggan yang order lebih dari sekali.</div>`}</div>
    ${R.daftar.length ? `<button class="btn sm" id="lRrSemua" type="button" style="margin-top:8px">Lihat semua (${R.daftar.length}) · cari · unduh</button>` : ""}
    <p class="small muted" style="margin:8px 0 0">Dihitung dari transaksi dengan <b>nama &amp; nomor HP yang sama</b> (tanpa no HP: nama saja). Transaksi atas nama pemilik &amp; karyawan tidak dihitung. Isi nama &amp; no HP pelanggan di kasir supaya terhitung.</p>`;
  const t = $("#lRrSemua"); if (t) t.onclick = () => daftarReorder(R);
}
function daftarReorder(R){
  const [a, b] = rangeLap();
  modal(`<div class="modal-kepala"><h3>🔁 Pelanggan reorder</h3>${tombolTutup()}</div>
    <div class="seg" id="rrM" style="margin-bottom:8px"><button type="button" data-m="semua" class="on">Semua waktu</button><button type="button" data-m="periode">Periode laporan (${tglPendek(a)}–${tglPendek(b)})</button></div>
    <input type="search" id="rrQ" placeholder="Cari nama / no HP…" autocomplete="off">
    <div class="small muted" id="rrInfo" style="margin:6px 0"></div>
    <div class="list" id="rrList" style="max-height:55vh;overflow:auto"></div>
    <div class="actions"><button class="btn" id="rrCsv" type="button">Unduh CSV</button><button class="btn" data-close>Tutup</button></div>`, m => {
    let D = R;
    const gambar = () => {
      const q = $("#rrQ", m).value.trim().toUpperCase(), qd = q.replace(/\D/g, "");
      const c = D.daftar.filter(p => !q || p.nama.includes(q) || (qd.length >= 3 && String(p.hp).replace(/\D/g, "").includes(qd)));
      $("#rrInfo", m).textContent = `${D.reorder} dari ${D.pelanggan} pelanggan order ulang (${D.persen}%) · ${D.persenOmzet}% omzet`;
      $("#rrList", m).innerHTML = c.slice(0, 300).map(baruReorder).join("") || `<div class="empty">Tidak ada.</div>`;
    };
    $$("#rrM button", m).forEach(btn => btn.onclick = () => coba(async () => {
      $$("#rrM button", m).forEach(x => x.classList.toggle("on", x === btn));
      D = btn.dataset.m === "semua" ? R : await api("GET", `/api/pelanggan/reorder?dari=${a}&sampai=${b}`);
      D.daftar.forEach((p, i) => p.no = i + 1); gambar();
    }));
    $("#rrQ", m).oninput = gambar; gambar();
    $("#rrCsv", m).onclick = () => unduhCSV(`pelanggan-reorder-${today()}.csv`, [["Peringkat", "Nama", "No HP", "Jumlah order", "Total belanja", "Rata-rata", "Order pertama", "Order terakhir", "Jarak rata-rata (hari)", "Barang favorit"],
      ...D.daftar.map(p => [p.no, p.nama, p.hp, p.transaksi, p.total, p.rata, p.pertama, p.terakhir, p.jarak_hari ?? "", p.favorit])]);
  });
}
/** Data pelanggan (admin): dari seluruh riwayat transaksi. */
async function dataPelanggan(){
  const semua = await coba(() => api("GET", "/api/pelanggan?semua=1")); if (!semua) return;
  modal(`<h3>Data pelanggan <span class="muted small">${semua.length} orang</span></h3>
    <input type="search" id="dpQ" placeholder="Cari nama / no HP…" autocomplete="off">
    <div class="list" id="dpList" style="max-height:55vh;overflow:auto"></div>
    <p class="small muted" style="margin:0">Pelanggan tersimpan otomatis dari transaksi yang diberi nama atau no HP${LOKAL && B.cabang ? " (di perangkat ini: transaksi 40 hari terakhir dari server + transaksi perangkat ini)" : ""}.</p>
    <div class="actions"><button class="btn" id="dpCsv" type="button">Unduh CSV</button><button class="btn" data-close>Tutup</button></div>`, m => {
    const gambar = () => {
      const q = $("#dpQ", m).value.trim().toUpperCase(), qd = q.replace(/\D/g, "");
      const c = semua.filter(p => !q || p.nama.includes(q) || (qd.length >= 3 && String(p.hp).replace(/\D/g, "").includes(qd))).slice(0, 300);
      $("#dpList", m).innerHTML = c.length ? c.map(p => `<div class="li"><div class="main"><div class="t">${esc(p.nama || "TANPA NAMA")}</div><div class="small muted">${esc(p.hp ? samarHp(p.hp) : "tanpa no HP")} · ${p.transaksi}× · terakhir ${tglPendek(p.terakhir)}</div></div>
        <div style="text-align:right"><div class="num" style="font-weight:700">${rp(p.total || 0)}</div>${nomorWA(p.hp) ? `<a class="btn sm" href="https://wa.me/${nomorWA(p.hp)}" target="_blank" rel="noopener">WA</a>` : ""}</div></div>`).join("") : `<div class="empty">Tidak ada.</div>`;
    };
    $("#dpQ", m).oninput = gambar; gambar();
    $("#dpCsv", m).onclick = () => unduhCSV(`pelanggan-${today()}.csv`, [["Nama", "No HP", "Jumlah belanja", "Total belanja", "Terakhir"], ...semua.map(p => [p.nama, p.hp, p.transaksi, p.total || 0, p.terakhir])]);
  });
}

/** Bersihkan data uji coba: hapus semua transaksi pada rentang tanggal yang sedang dilihat. */
async function hapusRentang(){
  const semua = await coba(() => api("GET", `/api/penjualan?dari=${rDari}&sampai=${rSampai}`));
  if (!semua) return;
  if (!semua.length) return toast("Tidak ada transaksi pada tanggal ini");
  const aktif = semua.filter(x => !x.batal_at), total = aktif.reduce((a, x) => a + x.total, 0);
  const rentang = tglID(rDari) + (rDari !== rSampai ? " – " + tglID(rSampai) : "");
  modal(`<h3>Hapus semua transaksi?</h3>
    <p><b>${semua.length} transaksi</b> pada ${esc(rentang)} (omzet ${rp(total)}) akan dihapus sepenuhnya dari daftar &amp; laporan. Stok produk READY dikembalikan. Cocok untuk membersihkan data uji coba.</p>
    <p class="small muted" style="margin:0">Tidak bisa dibatalkan. Simpan cadangan dulu bila ragu (Pengaturan → Cadangan).</p>
    <label class="f"><span>Ketik <b>HAPUS</b> untuk konfirmasi</span><input type="text" id="hk" autocomplete="off" autocapitalize="characters"></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn danger" id="hok" type="button" disabled>Hapus ${semua.length} transaksi</button></div>`, m => {
    $("#hk", m).oninput = e => { $("#hok", m).disabled = e.target.value.trim().toUpperCase() !== "HAPUS"; };
    $("#hok", m).onclick = e => coba(async () => {
      const r = await api("POST", "/api/penjualan/hapus-rentang", { dari: rDari, sampai: rSampai, konfirmasi: $("#hk", m).value });
      closeModal(); toast(`${r.jumlah} transaksi dihapus`); await muatUlang(); render();
    }, e.target);
  });
}

/* ================= PESANAN (diambil / diantar nanti) ================= */
let psStatus = "aktif", psJenis = "*", psUnit = "";
const besok = () => { const d = new Date(today() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
function labelAmbil(s){
  const t = today(), b = besok();
  if (s.ambil_tgl < t) return { teks: "Terlambat " + tglPendek(s.ambil_tgl), kelas: "bad" };
  if (s.ambil_tgl === t) return { teks: "Hari ini", kelas: "warn" };
  if (s.ambil_tgl === b) return { teks: "Besok", kelas: "ok" };
  return { teks: tglID(s.ambil_tgl), kelas: "mut" };
}
/* ================= KURIR: pesan kurir toko / offline (WhatsApp) / online (GoSend, GrabExpress, Maxim) =================
   Data pesanan → pesan kurir otomatis (alamat ambil = alamat toko). Kurir toko dicatat sebagai insentif kurir karyawan. */
const IKON_KURIR = {
  toko: '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>',
  wa: '<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.3-1.8-1-1 .8a4 4 0 0 1-2.4-2.4l.8-1-1-1.8z"/>',
  motor: '<circle cx="6" cy="16.5" r="2.8"/><circle cx="18" cy="16.5" r="2.8"/><path d="M8.8 16.5h5.4l2.3-5H12l-2 3"/><path d="M14.5 7.5h2.2l1.3 4"/><path d="M5 11.5h4"/>',
  paket: '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4"/><path d="M12 11v10"/><path d="M8 5l8 4"/>',
  mobil: '<path d="M4 15l1.6-5A2 2 0 0 1 7.5 8.6h9a2 2 0 0 1 1.9 1.4L20 15"/><rect x="3" y="15" width="18" height="3.5" rx="1"/><circle cx="7.5" cy="18.5" r="1.6"/><circle cx="16.5" cy="18.5" r="1.6"/>',
};
/* Kurir online: warna & ikon berbeda supaya mudah dibedakan (bukan logo resmi). */
const KURIR_ONLINE = {
  gojek: { nama: "GoSend", sub: "Gojek", ikon: "motor", kelas: "k-gojek", paket: "com.gojek.app", ios: "gojek://", web: "https://www.gojek.com/id-id/gosend/" },
  grab: { nama: "GrabExpress", sub: "Grab", ikon: "paket", kelas: "k-grab", paket: "com.grabtaxi.passenger", ios: "grab://", web: "https://www.grab.com/id/express/" },
  maxim: { nama: "Maxim", sub: "Pengiriman Maxim", ikon: "mobil", kelas: "k-maxim", paket: "com.taxsee.taxsee", ios: "taximaxim://", web: "https://taximaxim.com/id/" },
};
const lencanaKurir = (ikon, kelas, isi = "") => `<span class="k-lencana ${kelas}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IKON_KURIR[ikon]}</svg>${isi}</span>`;
const inisial = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase();

let krSaleId = null, krData = null;
const alamatTersimpan = () => { try { return JSON.parse(localStorage.getItem("rg_alamat_kirim") || "{}"); } catch { return {}; } };
function simpanAlamat(hp, alamat, patokan){
  const k = String(hp || "").replace(/\D/g, ""); if (k.length < 8 || !alamat) return;
  try { const a = alamatTersimpan(); a[k] = { alamat, patokan }; localStorage.setItem("rg_alamat_kirim", JSON.stringify(a)); } catch {}
}
/** Isi formulir dari transaksi / pesanan. */
function dariTransaksi(s){
  const sisa = Math.max(0, s.total - (s.bayar || 0));
  const lama = alamatTersimpan()[String(s.hp || "").replace(/\D/g, "")] || {};
  return { no: s.no, penerima: s.pelanggan && s.pelanggan !== "CUSTOMER" ? toTitle(s.pelanggan) : "", hp: s.hp || "",
    alamat: (s.jenis === "dekorasi" && s.detail?.lokasi) || lama.alamat || "", patokan: lama.patokan || "", tgl: s.ambil_tgl || today(), jam: s.ambil_jam || "",
    barang: s.items.map(i => `${toTitle(i.nama)}${i.qty != 1 ? " ×" + fq(i.qty) : ""}`).join("\n"), tagih: sisa, ongkir: s.ongkir || 0, ongkirOleh: "toko",
    catatan: [s.request, s.kartu ? "Ada kartu ucapan" : ""].filter(Boolean).join(" · ") };
}
const linkPeta = (lat, lng) => isFinite(parseFloat(lat)) && isFinite(parseFloat(lng)) ? `https://maps.google.com/?q=${parseFloat(lat)},${parseFloat(lng)}` : "";
/** Pesan kurir dengan format tetap (alamat ambil = toko). */
function pesanKurir(d){
  const t = B.toko, petaToko = linkPeta(t.absen_lat, t.absen_lng);
  const L = [`*ORDER ANTAR — ${toTitle(t.nama_toko)}*`];
  if (d.no) L.push(`No. order: ${d.no}`);
  L.push(`Waktu antar: ${d.tgl ? tglHari(d.tgl) : "secepatnya"}${d.jam ? " jam " + d.jam : ""}`);
  L.push("", `📍 *AMBIL DI*`, toTitle(t.nama_toko), t.alamat || "", t.wa_nomor || t.telp ? `Telp: ${t.wa_nomor || t.telp}` : "", petaToko ? `Peta: ${petaToko}` : "");
  L.push("", `🏠 *ANTAR KE*`, `${d.penerima || "-"}${d.hp ? " (" + d.hp + ")" : ""}`, d.alamat || "-", d.patokan ? `Patokan/peta: ${d.patokan}` : "");
  L.push("", `📦 *BARANG*`, d.barang || "-");
  L.push("", +d.tagih > 0 ? `💰 *Tagih ke penerima (COD): ${rp(+d.tagih)}*` : `💰 Sudah lunas — tidak ada tagihan ke penerima`);
  if (+d.ongkir > 0) L.push(`🛵 Ongkir: ${rp(+d.ongkir)} (${d.ongkirOleh === "penerima" ? "dibayar penerima" : "dibayar toko"})`);
  if (d.catatan) L.push(`📝 Catatan: ${d.catatan}`);
  L.push("", "Mohon kabari bila sudah diambil & sudah sampai. Terima kasih 🙏");
  return L.filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0)).join("\n").replace(/\n{3,}/g, "\n\n");
}
/** Buka aplikasi kurir online. Pesan sudah disalin: tempel di catatan untuk driver. */
function bukaKurirOnline(k){
  const j = KURIR_ONLINE[k];
  if (NATIVE && NATIVE.bukaAplikasi) return NATIVE.bukaAplikasi(j.paket);
  if (NATIVE) return bukaLink(`https://play.google.com/store/apps/details?id=${j.paket}`);
  if (/Android/i.test(navigator.userAgent)) { location.href = `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${j.paket};S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=" + j.paket)};end`; return; }
  if (apakahIOS()) { location.href = j.ios; setTimeout(() => { if (!document.hidden) location.href = j.web; }, 1600); return; }
  bukaLink(j.web);
}

async function vKurir(){
  $("#main").innerHTML = `<div class="view-head"><h2>Kirim kurir</h2></div><div id="krIsi"><div class="empty">Memuat…</div></div>`;
  const hari = today();
  const [ps, tr] = await Promise.all([api("GET", "/api/pesanan").catch(() => []), api("GET", `/api/penjualan?dari=${hari}&sampai=${hari}`).catch(() => [])]);
  const el = $("#krIsi"); if (view !== "kurir" || !el) return;
  const semua = new Map(); [...ps, ...tr].forEach(s => { if (!s.batal_at) semua.set(s.id, s); });
  if (krSaleId && !semua.has(krSaleId)) { const s = await api("GET", `/api/penjualan/${krSaleId}`).catch(() => null); if (s) semua.set(s.id, s); }
  const antar = ps.filter(s => s.ambil_cara === "antar"), lain = ps.filter(s => s.ambil_cara !== "antar"), trLain = tr.filter(s => !s.ambil_tgl && !s.batal_at);
  if (krSaleId && semua.has(krSaleId)) krData = dariTransaksi(semua.get(krSaleId));
  if (!krData) krData = { no: "", penerima: "", hp: "", alamat: "", patokan: "", tgl: hari, jam: "", barang: "", tagih: 0, ongkir: 0, ongkirOleh: "toko", catatan: "" };
  const opsi = (L, judul) => L.length ? `<optgroup label="${judul}">${L.map(s => `<option value="${s.id}" ${s.id === krSaleId ? "selected" : ""}>${esc(s.pelanggan)} · ${esc(s.no)} · ${s.ambil_tgl ? tglPendek(s.ambil_tgl) + (s.ambil_jam ? " " + s.ambil_jam : "") : s.jam.slice(0, 5)} · ${rp(s.total)}</option>`).join("")}</optgroup>` : "";
  const d = krData, t = B.toko, kurirWA = Array.isArray(t.kurir_offline) ? t.kurir_offline : [];
  el.innerHTML = `<div class="kurir-grid">
    <section class="panel stack">
      <label class="f">Pesanan / transaksi<select id="krSel"><option value="">— Isi manual —</option>${opsi(antar, "Pesanan diantar")}${opsi(lain, "Pesanan diambil")}${opsi(trLain, "Transaksi hari ini")}</select></label>
      <div class="kr-ambil small"><b>📍 Ambil di (otomatis):</b> ${esc(toTitle(t.nama_toko))} — ${esc(t.alamat || "alamat toko belum diisi (Pengaturan → Toko)")}${t.wa_nomor || t.telp ? " · " + esc(t.wa_nomor || t.telp) : ""}</div>
      <div class="row"><label class="f grow">Nama penerima<input type="text" id="krPen" value="${esc(d.penerima)}"></label><label class="f grow">HP penerima<input type="tel" id="krHp" value="${esc(d.hp)}" inputmode="tel"></label></div>
      <label class="f">Alamat antar<textarea id="krAl" rows="2" placeholder="Jalan, nomor rumah, RT/RW, desa/kelurahan">${esc(d.alamat)}</textarea></label>
      <label class="f">Patokan / link Google Maps (opsional)<input type="text" id="krPat" value="${esc(d.patokan)}" placeholder="Mis. depan masjid, pagar hijau, atau tempel link peta"></label>
      <div class="row"><label class="f grow">Tanggal antar<input type="date" id="krTgl" value="${esc(d.tgl)}"></label><label class="f grow">Jam<input type="time" id="krJam" value="${esc(d.jam)}"></label></div>
      <label class="f">Barang<textarea id="krBrg" rows="2">${esc(d.barang)}</textarea></label>
      <div class="row"><label class="f grow">Tagih ke penerima (COD)<input type="number" id="krTag" min="0" step="1000" value="${+d.tagih || 0}"></label><label class="f grow">Ongkir<input type="number" id="krOng" min="0" step="1000" value="${+d.ongkir || 0}"></label></div>
      <div class="seg" id="krOO" style="display:flex"><button type="button" data-o="toko" style="flex:1" class="${d.ongkirOleh !== "penerima" ? "on" : ""}">Ongkir dibayar toko</button><button type="button" data-o="penerima" style="flex:1" class="${d.ongkirOleh === "penerima" ? "on" : ""}">Dibayar penerima</button></div>
      <label class="f">Catatan untuk kurir<textarea id="krCat" rows="2" placeholder="Mis. hati-hati bunga, jangan ditekuk">${esc(d.catatan)}</textarea></label>
    </section>
    <section class="stack">
      <div class="panel stack"><div class="row" style="align-items:center"><b style="flex:1">Pesan untuk kurir</b><button class="btn sm" id="krSalin" type="button">Salin</button></div><pre class="kr-pesan" id="krPesan"></pre></div>
      <div class="panel stack">
        <b>Pilih kurir</b>
        <button class="k-kartu" id="krToko" type="button">${lencanaKurir("toko", "k-toko")}<span><b>Kurir toko</b><small>Karyawan Rich Gallery · dicatat insentif kurir${t.ins_kurir ? " " + rp(t.ins_kurir) : ""}</small></span></button>
        <div class="small muted" style="margin-top:4px">Kurir offline (WhatsApp)</div>
        ${kurirWA.length ? kurirWA.map((k, i) => `<button class="k-kartu" data-wa="${i}" type="button">${lencanaKurir("wa", "k-wa", `<i>${esc(inisial(k.nama))}</i>`)}<span><b>${esc(k.nama)}</b><small>Kirim pesan WA · ${esc(String(k.hp).replace(/^62/, "0"))}</small></span></button>`).join("") : `<p class="small muted" style="margin:0">Belum ada kurir offline.${isAdmin() ? "" : " Minta admin menambahkan."}</p>`}
        ${isAdmin() ? `<button class="btn sm" id="krKelola" type="button">+ Tambah / ubah kurir offline</button>` : ""}
        <div class="small muted" style="margin-top:4px">Kurir online — pesan disalin, lalu aplikasinya dibuka</div>
        <div class="k-online">${Object.entries(KURIR_ONLINE).map(([k, j]) => `<button class="k-kartu k-kecil" data-on="${k}" type="button">${lencanaKurir(j.ikon, j.kelas)}<span><b>${j.nama}</b><small>${j.sub}</small></span></button>`).join("")}</div>
      </div>
    </section></div>`;
  const baca = () => {
    krData = { ...krData, penerima: $("#krPen").value.trim(), hp: $("#krHp").value.trim(), alamat: $("#krAl").value.trim(), patokan: $("#krPat").value.trim(),
      tgl: $("#krTgl").value, jam: $("#krJam").value, barang: $("#krBrg").value.trim(), tagih: num($("#krTag").value) || 0, ongkir: num($("#krOng").value) || 0, catatan: $("#krCat").value.trim() };
    $("#krPesan").textContent = pesanKurir(krData);
    return krData;
  };
  $$("#krIsi input, #krIsi textarea").forEach(i => i.oninput = baca);
  $$("#krOO button").forEach(b => b.onclick = () => { krData.ongkirOleh = b.dataset.o; $$("#krOO button").forEach(x => x.classList.toggle("on", x === b)); baca(); });
  $("#krSel").onchange = e => { krSaleId = +e.target.value || null; krData = krSaleId && semua.has(krSaleId) ? dariTransaksi(semua.get(krSaleId)) : null; vKurir(); };
  baca();
  const siap = () => { const x = baca(); if (!x.alamat) { toast("Isi alamat antar dulu"); $("#krAl").focus(); return null; } simpanAlamat(x.hp, x.alamat, x.patokan); return pesanKurir(x); };
  $("#krSalin").onclick = () => salinTeks(pesanKurir(baca()), "Pesan kurir disalin");
  $$("[data-wa]", el).forEach(b => b.onclick = () => { const p = siap(); if (!p) return; const k = kurirWA[+b.dataset.wa]; bukaWA(k.hp, p); });
  $$("[data-on]", el).forEach(b => b.onclick = () => {
    const p = siap(); if (!p) return;
    const ok = salinSinkron(p), j = KURIR_ONLINE[b.dataset.on];
    toast(ok ? `Pesan disalin. Di ${j.nama}: isi alamat ambil = toko, alamat antar, lalu tempel pesan di catatan untuk driver.` : "Salin pesan dengan tombol Salin, lalu buka aplikasinya.");
    bukaKurirOnline(b.dataset.on);
  });
  $("#krToko").onclick = () => {
    const p = siap(); if (!p) return;
    const staf = (B.staf || []);
    modal(`<h3>🏪 Kurir toko</h3>
      <label class="f">Karyawan yang mengantar<select id="ktU"><option value="">— pilih —</option>${staf.map(u => `<option value="${u.id}">${esc(u.nama)}</option>`).join("")}</select></label>
      <label class="row"><input type="checkbox" id="ktIns" checked> Catat insentif kurir${t.ins_kurir ? " (" + rp(t.ins_kurir) + ")" : ""} untuk karyawan ini</label>
      <p class="small muted" style="margin:0">Pesan kurir ikut disalin, bisa ditempel ke WA karyawan.</p>
      <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="ktOk" type="button">Simpan</button></div>`, m => {
      $("#ktOk", m).onclick = e => coba(async () => {
        const uid = +$("#ktU", m).value; if (!uid) throw new Error("Pilih karyawan yang mengantar");
        const ok = salinSinkron(p);
        if ($("#ktIns", m).checked) await api("POST", "/api/insentif-lain", { user_id: uid, jenis: "kurir", ket: `Antar ${krData.no || ""} ke ${krData.penerima || "-"}`.replace(/\s+/g, " ").slice(0, 200) });
        const ins = $("#ktIns", m).checked;
        closeModal(); toast(`${ins ? "Insentif kurir dicatat. " : ""}${ok ? "Pesan kurir disalin — tempel di WA karyawan." : "Salin pesan dengan tombol Salin."}`);
      }, e.target);
    });
  };
  const kl = $("#krKelola"); if (kl) kl.onclick = kelolaKurir;
}
/** Admin: tambah / ubah / hapus kurir offline (nama + nomor WA). */
function kelolaKurir(){
  let L = (Array.isArray(B.toko.kurir_offline) ? B.toko.kurir_offline : []).map(k => ({ ...k }));
  modal(`<h3>Kurir offline (WhatsApp)</h3><div class="stack" id="kkL"></div>
    <button class="btn sm" id="kkTambah" type="button">+ Tambah kurir</button>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="kkSimpan" type="button">Simpan</button></div>`, m => {
    const gambar = () => {
      $("#kkL", m).innerHTML = L.length ? L.map((k, i) => `<div class="row" style="align-items:flex-end"><label class="f grow">Nama<input type="text" data-i="${i}" data-f="nama" value="${esc(k.nama)}" maxlength="40"></label><label class="f grow">No WA<input type="tel" data-i="${i}" data-f="hp" value="${esc(String(k.hp || "").replace(/^62/, "0"))}" inputmode="tel" placeholder="0812…"></label><button class="btn sm ghost" data-hps="${i}" type="button" aria-label="Hapus">✕</button></div>`).join("") : `<p class="small muted" style="margin:0">Belum ada kurir.</p>`;
      $$("#kkL input", m).forEach(x => x.oninput = () => { L[+x.dataset.i][x.dataset.f] = x.value; });
      $$("[data-hps]", m).forEach(b => b.onclick = () => { L.splice(+b.dataset.hps, 1); gambar(); });
    };
    gambar();
    $("#kkTambah", m).onclick = () => { L.push({ nama: "", hp: "" }); gambar(); const ins = $$("#kkL input", m); if (ins.length) ins[ins.length - 2].focus(); };
    $("#kkSimpan", m).onclick = e => coba(async () => {
      await api("PUT", "/api/kurir", { daftar: L.filter(k => k.nama.trim() || k.hp.trim()) });
      await muatUlang(); closeModal(); toast("Daftar kurir disimpan"); if (view === "kurir") vKurir();
    }, e.target);
  });
}

/* ================= MITRA BISNIS: buku kontak per kategori + pesan WA dengan format otomatis ================= */
const KAT_MITRA = [
  { nama: "Cutting stiker", ikon: '<path d="M6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/><path d="M8 8l12 9M8 16l12-9"/>', kelas: "m-cutting" },
  { nama: "Standing papan ucapan", ikon: '<rect x="4" y="3" width="16" height="11" rx="1.5"/><path d="M8 7h8M8 10h5"/><path d="M8 14l-2 7M16 14l2 7"/>', kelas: "m-papan" },
  { nama: "Karangan bunga", ikon: '<circle cx="12" cy="9" r="3"/><path d="M12 3.5v2M12 12.5v2M6.5 9h2M15.5 9h2M8.2 5.2l1.4 1.4M14.4 11.4l1.4 1.4M8.2 12.8l1.4-1.4M14.4 6.6l1.4-1.4"/><path d="M12 15v6M9 21h6"/>', kelas: "m-karangan" },
  { nama: "Toko mitra", ikon: '<path d="M4 10h16l-1.5-5h-13z"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>', kelas: "m-toko" },
  { nama: "Distributor bunga", ikon: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>', kelas: "m-distributor" },
  { nama: "Lainnya", ikon: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 14.3c2.2.3 3.8 1.8 4.5 4.7"/>', kelas: "m-lain" },
];
const katMitra = n => KAT_MITRA.find(k => k.nama.toLowerCase() === String(n || "").toLowerCase()) || { ...KAT_MITRA[KAT_MITRA.length - 1], nama: n || "Lainnya" };
const ikonMitra = n => { const k = katMitra(n); return `<span class="k-lencana ${k.kelas}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${k.ikon}</svg></span>`; };
const daftarMitra = () => Array.isArray(B.toko.mitra) ? B.toko.mitra : [];
const mitraKhususAdmin = m => m && (m.admin_saja != null ? !!m.admin_saja : /distributor/i.test(String(m.kategori || "")));
let mtCari = "", mtKat = "";

function pesanMitra(m, d){
  const t = B.toko, L = [`*PESANAN — ${toTitle(t.nama_toko)}*`, `Halo ${m.nama}, kami mau pesan:`, ""];
  if (d.barang) L.push(`• Barang / jasa: ${d.barang}`);
  if (d.jumlah) L.push(`• Jumlah: ${d.jumlah}`);
  if (d.ukuran) L.push(`• Ukuran / tulisan: ${d.ukuran}`);
  if (d.tgl) L.push(`• Dibutuhkan: ${tglHari(d.tgl)}${d.jam ? " jam " + d.jam : ""}`);
  L.push(d.kirim === "toko" ? `• Dikirim ke: ${toTitle(t.nama_toko)}, ${t.alamat || "-"}${linkPeta(t.absen_lat, t.absen_lng) ? "\n  Peta: " + linkPeta(t.absen_lat, t.absen_lng) : ""}`
    : d.kirim === "alamat" && d.alamat ? `• Dikirim ke: ${d.alamat}` : "• Diambil sendiri oleh kami");
  if (d.catatan) L.push(`• Catatan: ${d.catatan}`);
  L.push("", "Mohon konfirmasi harga & ketersediaannya ya. Terima kasih 🙏", `${toTitle(t.nama_toko)}${t.wa_nomor || t.telp ? " · " + (t.wa_nomor || t.telp) : ""}`);
  return L.join("\n");
}
function pesanKeMitra(m){
  if (/cutting|stiker|sticker/i.test(`${m.kategori} ${m.nama}`)) return pilihPesananStiker(m);
  return pesanKeMitraManual(m);
}
function pesanKeMitraManual(m){
  const d = { barang: "", jumlah: "", ukuran: "", tgl: today(), jam: "", kirim: "toko", alamat: "", catatan: "" };
  modal(`<h3>${ikonMitra(m.kategori)} Pesan ke ${esc(m.nama)}</h3>
    <div class="stack">
      <label class="f">Barang / jasa<input type="text" id="mpB" placeholder="${/cutting/i.test(m.kategori) ? "Mis. stiker nama 'Happy Wedding' vinyl emas" : /papan/i.test(m.kategori) ? "Mis. papan ucapan selamat & sukses 2 m" : /distributor/i.test(m.kategori) ? "Mis. mawar merah 5 ikat, baby breath 2 ikat" : "Barang / jasa yang dipesan"}"></label>
      <div class="row"><label class="f grow">Jumlah<input type="text" id="mpJ" placeholder="Mis. 2 pcs"></label><label class="f grow">Ukuran / tulisan<input type="text" id="mpU" placeholder="Opsional"></label></div>
      <div class="row"><label class="f grow">Dibutuhkan tanggal<input type="date" id="mpT" value="${d.tgl}"></label><label class="f grow">Jam<input type="time" id="mpH"></label></div>
      <div class="seg" id="mpK" style="display:flex"><button type="button" data-k="toko" class="on" style="flex:1">Kirim ke toko</button><button type="button" data-k="alamat" style="flex:1">Kirim ke alamat</button><button type="button" data-k="ambil" style="flex:1">Diambil</button></div>
      <label class="f" id="mpAw" hidden>Alamat kirim<textarea id="mpA" rows="2"></textarea></label>
      <label class="f">Catatan<textarea id="mpC" rows="2"></textarea></label>
      <pre class="kr-pesan" id="mpP"></pre>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn" id="mpSalin" type="button">Salin</button>${m.hp ? `<button class="btn pri" id="mpWa" type="button">Kirim WA</button>` : ""}</div>`, x => {
    const baca = () => { Object.assign(d, { barang: $("#mpB", x).value.trim(), jumlah: $("#mpJ", x).value.trim(), ukuran: $("#mpU", x).value.trim(), tgl: $("#mpT", x).value, jam: $("#mpH", x).value, alamat: $("#mpA", x).value.trim(), catatan: $("#mpC", x).value.trim() }); $("#mpP", x).textContent = pesanMitra(m, d); };
    $$("input, textarea", x).forEach(i => i.oninput = baca);
    $$("#mpK button", x).forEach(b => b.onclick = () => { d.kirim = b.dataset.k; $$("#mpK button", x).forEach(y => y.classList.toggle("on", y === b)); $("#mpAw", x).hidden = d.kirim !== "alamat"; baca(); });
    baca(); $("#mpB", x).focus();
    $("#mpSalin", x).onclick = () => { baca(); salinTeks(pesanMitra(m, d), "Pesan disalin"); };
    const w = $("#mpWa", x); if (w) w.onclick = () => { baca(); if (!d.barang) return toast("Isi barang / jasa yang dipesan"); closeModal(); bukaWA(m.hp, pesanMitra(m, d)); };
  });
}
async function vMitra(){
  const L = daftarMitra(), q = mtCari.trim().toLowerCase();
  const kats = [...new Set([...KAT_MITRA.slice(0, -1).map(k => k.nama), ...L.map(m => m.kategori)])].filter(k => k !== "Lainnya").concat("Lainnya");
  const cocok = L.map((m, i) => ({ ...m, i })).filter(m => (!mtKat || m.kategori === mtKat) && (!q || `${m.nama} ${m.kategori} ${m.kota} ${m.catatan}`.toLowerCase().includes(q)));
  $("#main").innerHTML = `<div class="view-head"><h2>Mitra bisnis</h2><span class="sp"></span>${isAdmin() ? `<button class="btn sm pri" id="mtTambah" type="button">+ Tambah mitra</button>` : ""}</div>
    <input type="search" id="mtQ" placeholder="Cari mitra, kota, atau catatan…" value="${esc(mtCari)}" style="margin-bottom:10px">
    <div class="jenis-saring" id="mtK"><button type="button" data-k="" class="${mtKat ? "" : "on"}">Semua <b>${L.length}</b></button>${kats.map(k => `<button type="button" data-k="${esc(k)}" class="${mtKat === k ? "on" : ""}">${esc(k)} <b>${L.filter(m => m.kategori === k).length}</b></button>`).join("")}</div>
    ${cocok.length ? kats.filter(k => cocok.some(m => m.kategori === k)).map(k => `<h3 class="mt-judul">${ikonMitra(k)} ${esc(k)}</h3><div class="mt-grid">${cocok.filter(m => m.kategori === k).map(m => `<div class="panel mt-kartu">
        <div class="t"><b>${esc(m.nama)}</b>${m.kota ? ` <span class="pill mut">${esc(m.kota)}</span>` : ""}${mitraKhususAdmin(m) ? ` <span class="pill warn" title="Tidak terlihat oleh karyawan">🔒 khusus admin</span>` : ""}</div>
        ${m.catatan ? `<div class="small muted">${esc(m.catatan)}</div>` : ""}
        <div class="small">${m.hp ? "📱 " + esc(String(m.hp).replace(/^62/, "0")) : `<span class="muted">Nomor WA belum diisi</span>`}</div>
        <div class="row" style="gap:6px;flex-wrap:wrap">${m.hp ? `<button class="btn sm pri" data-pesan="${m.i}" type="button">💬 Pesan WA</button><a class="btn sm" href="tel:+${esc(m.hp)}">📞 Telepon</a>` : ""}${isAdmin() ? `<button class="btn sm ghost" data-ubah="${m.i}" type="button">Ubah</button>` : ""}</div>
      </div>`).join("")}</div>`).join("")
      : `<div class="list"><div class="empty">${L.length ? "Tidak ada mitra yang cocok." : `Belum ada mitra.${isAdmin() ? " Tekan <b>+ Tambah mitra</b>." : " Minta admin menambahkan."}`}</div></div>`}`;
  let t; $("#mtQ").oninput = e => { mtCari = e.target.value; clearTimeout(t); t = setTimeout(() => { vMitra(); const i = $("#mtQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $$("#mtK button").forEach(b => b.onclick = () => { mtKat = b.dataset.k; vMitra(); });
  $$("[data-pesan]").forEach(b => b.onclick = () => pesanKeMitra(L[+b.dataset.pesan]));
  $$("[data-ubah]").forEach(b => b.onclick = () => ubahMitra(+b.dataset.ubah));
  const tb = $("#mtTambah"); if (tb) tb.onclick = () => ubahMitra(-1);
}
/** Admin: tambah / ubah / hapus satu mitra. */
function ubahMitra(i){
  const L = daftarMitra().map(m => ({ ...m })), m = i >= 0 ? L[i] : { kategori: mtKat || "Cutting stiker", nama: "", hp: "", kota: "", catatan: "" };
  modal(`<h3>${i >= 0 ? "Ubah mitra" : "Tambah mitra"}</h3>
    <div class="stack">
      <label class="f">Kategori (pilih atau ketik baru)<input type="text" id="umK" list="umKL" value="${esc(m.kategori)}"><datalist id="umKL">${[...new Set([...KAT_MITRA.map(k => k.nama), ...L.map(x => x.kategori)])].map(k => `<option value="${esc(k)}">`).join("")}</datalist></label>
      <label class="f">Nama mitra<input type="text" id="umN" value="${esc(m.nama)}" maxlength="60" placeholder="Mis. You n Me"></label>
      <div class="row"><label class="f grow">No WA<input type="tel" id="umH" value="${esc(String(m.hp || "").replace(/^62/, "0"))}" inputmode="tel" placeholder="0812…"></label><label class="f grow">Kota<input type="text" id="umKo" value="${esc(m.kota || "")}" maxlength="40" placeholder="Mis. Jakarta"></label></div>
      <label class="f">Catatan (harga, jam buka, rekening, dll)<textarea id="umC" rows="2" maxlength="300">${esc(m.catatan || "")}</textarea></label>
      <label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="umA" style="margin-top:4px;flex:none" ${mitraKhususAdmin(m) ? "checked" : ""}> <span><b>🔒 Khusus admin</b><br><span class="small muted">Tidak terlihat & tidak bisa dipakai karyawan (mis. distributor bunga luar kota, harga modal).</span></span></label>
    </div>
    <div class="actions">${i >= 0 ? `<button class="btn danger" id="umHapus" type="button">Hapus</button>` : ""}<button class="btn" data-close>Batal</button><button class="btn pri" id="umOk" type="button">Simpan</button></div>`, x => {
    const simpan = async daftar => { await api("PUT", "/api/mitra", { daftar }); await muatUlang(); closeModal(); vMitra(); };
    if (i < 0) $("#umK", x).onchange = e => { if (/distributor/i.test(e.target.value)) $("#umA", x).checked = true; };
    $("#umOk", x).onclick = e => coba(async () => {
      const baru = { kategori: $("#umK", x).value.trim() || "Lainnya", nama: $("#umN", x).value.trim(), hp: $("#umH", x).value.trim(), kota: $("#umKo", x).value.trim(), catatan: $("#umC", x).value.trim(), admin_saja: $("#umA", x).checked };
      if (!baru.nama) throw new Error("Isi nama mitra");
      if (i >= 0) L[i] = baru; else L.push(baru);
      await simpan(L); toast("Mitra disimpan");
    }, e.target);
    const h = $("#umHapus", x); if (h) h.onclick = e => coba(async () => { L.splice(i, 1); await simpan(L); toast("Mitra dihapus"); }, e.target);
  });
}

/* ================= JASA RICH GALLERY: dekorasi, hantaran/seserahan, hias mahar, parcel, penyewaan =================
   Satu ruang khusus per jasa: daftar pesanan jasa itu + formulir pesanan baru dengan kolomnya sendiri. */
let jsJenis = "dekorasi", jsStatus = "aktif";
const NAMA_JASA_BAWAAN = { buket_uang: "Buket uang", dekorasi: "Dekorasi", seserahan: "Hantaran seserahan", mahar: "Hias mahar", standing: "Standing", parcel: "Parcel", sewa: "Sewa" };
const KAT_JASA = { buket_uang: "BUKET UANG", dekorasi: "HOT BALON", seserahan: "SEWA SESERAHAN", mahar: "MAHAR", standing: "STANDING FLOWER", parcel: "HAMPERS", sewa: "SEWA STANDING UCAPAN" };
const NAMA_JASA_STANDING = n => /papan|acrylic|ucapan/i.test(n) ? "STANDING UCAPAN" : "STANDING FLOWER";
/* Buket uang: paket jasa diambil dari produk "BUKET UANG …" di katalog (bila belum diatur sendiri di Kelola paket). */
const paketJasa = j => (B.toko.paket_jasa && Array.isArray(B.toko.paket_jasa[j]) && B.toko.paket_jasa[j].length) ? B.toko.paket_jasa[j]
  : j === "buket_uang" ? B.produk.filter(p => p.aktif && (p.kategori === "BUKET UANG" || /^BUKET UANG/.test(p.nama))).sort((a, b) => a.harga - b.harga)
    .map(p => ({ nama: toTitle(p.nama).replace(/k$/i, "K"), harga: p.harga, satuan: "pcs", rincian: "Harga jasa buket — belum termasuk uang isian", product_id: p.id })) : [];
const ulangJasa = () => view === "buketuang" ? vBuketUang() : vJasa();
function vBuketUang(){ jsJenis = "buket_uang"; return vJasa(); }
async function vJasa(){
  if (view === "jasa" && !URUT_JASA.includes(jsJenis)) jsJenis = URUT_JASA[0];
  const J = JENIS_PS[jsJenis], khusus = view === "buketuang";
  $("#main").innerHTML = `<div class="view-head"><h2>${khusus ? "💵 Buket uang" : "Jasa Rich Gallery"}</h2></div>
    ${khusus ? `<p class="note small" style="margin:0 0 4px">Harga di sini hanya <b>jasa</b> buket (masuk omzet). <b>Uang isian</b> dicatat terpisah sebagai titipan pelanggan dan <b>tidak masuk omzet</b>.</p>` : ""}
    <div class="jasa-tab" id="jsT"${khusus ? " hidden" : ""}>${URUT_JASA.map(k => `<button type="button" data-j="${k}" class="${k === jsJenis ? "on " + JENIS_PS[k].warna : ""}"><span>${JENIS_PS[k].ikon}</span>${esc(JENIS_PS[k].pendek || JENIS_PS[k].label)}</button>`).join("")}</div>
    <div class="row" style="margin:12px 0;align-items:center">
      <button class="btn pri big" id="jsBaru" type="button" style="flex:1;white-space:normal">+ Pesanan ${esc((J.pendek || J.label).toLowerCase())} baru</button></div>
    ${paketJasa(jsJenis).length || isAdmin() ? `<details class="panel daftar-harga"${paketJasa(jsJenis).length > 8 ? "" : " open"}><summary><b>📋 Daftar harga ${esc(J.label.toLowerCase())}</b> <span class="small muted">${paketJasa(jsJenis).length} paket · ketuk paket untuk langsung pesan</span></summary>
      <div class="stack" style="margin-top:8px">${paketJasa(jsJenis).map((p, i) => `<button type="button" class="paket-kartu" data-pk="${i}"><span class="t"><b>${esc(p.nama)}</b><b class="num" style="white-space:nowrap">${rp(p.harga)}${p.satuan && !["paket", "pcs"].includes(p.satuan) ? ` <small>/${esc(p.satuan)}</small>` : ""}</b></span>${p.rincian ? `<small>${esc(p.rincian)}</small>` : ""}</button>`).join("") || `<p class="small muted" style="margin:0">Belum ada paket.</p>`}
      ${isAdmin() ? `<button class="btn sm" id="jsPaket" type="button">✏️ Kelola paket & harga</button>` : ""}</div></details>` : ""}
    <div class="seg" id="jsS" style="display:flex;margin-bottom:10px"><button type="button" data-s="aktif" style="flex:1" class="${jsStatus === "aktif" ? "on" : ""}">${jsJenis === "sewa" ? "Belum kembali" : "Berjalan"}</button><button type="button" data-s="selesai" style="flex:1" class="${jsStatus === "selesai" ? "on" : ""}">Selesai</button></div>
    <div id="jsL"><div class="empty">Memuat…</div></div>`;
  $$("#jsT button").forEach(b => b.onclick = () => { jsJenis = b.dataset.j; vJasa(); });
  $$("#jsS button").forEach(b => b.onclick = () => { jsStatus = b.dataset.s; ulangJasa(); });
  $("#jsBaru").onclick = () => formJasa(jsJenis);
  $$("[data-pk]").forEach(b => b.onclick = () => formJasa(jsJenis, paketJasa(jsJenis)[+b.dataset.pk]));
  const kp = $("#jsPaket"); if (kp) kp.onclick = () => kelolaPaket(jsJenis);
  const jenisSaatIni = jsJenis, statusSaatIni = jsStatus;
  const semua = await api("GET", `/api/pesanan?status=${jsStatus}`).catch(() => null);
  if ((view !== "jasa" && view !== "buketuang") || jsJenis !== jenisSaatIni || jsStatus !== statusSaatIni || !$("#jsL")) return;
  if (!semua) { $("#jsL").innerHTML = `<div class="empty">Daftar belum bisa dimuat.</div>`; return; }
  const L = semua.filter(s => s.jenis === jsJenis), sisaTotal = L.reduce((a, s) => a + sisaTagihan(s), 0);
  $("#jsL").innerHTML = (jsStatus === "aktif" && L.length ? `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="l">${esc(J.label)} berjalan</div><div class="v num">${L.length}</div></div><div class="kpi"><div class="l">Sisa belum dibayar</div><div class="v num" style="color:var(--warn)">${rp(sisaTotal)}</div></div>${jsJenis === "sewa" ? `<div class="kpi"><div class="l">Jaminan dipegang</div><div class="v num">${rp(L.reduce((a, s) => a + (s.detail?.jaminan || 0), 0))}</div></div>` : ""}${jsJenis === "buket_uang" ? `<div class="kpi"><div class="l">Uang isian dipegang (titipan)</div><div class="v num">${rp(L.reduce((a, s) => a + isianDibayar(s), 0))}</div></div>` : ""}</div>` : "")
    + (L.length ? `<div class="list">${L.map(s => { const sisa = sisaTagihan(s), lb = labelAmbil(s), telatSewa = s.jenis === "sewa" && s.diambil_at && s.detail?.kembali_tgl && s.detail.kembali_tgl < today() && !s.detail?.kembali_at;
      return `<div class="li click" data-id="${s.id}"><div class="main"><div class="t">${esc(s.pelanggan)} <span class="code">${esc(s.no)}</span></div>
        <div class="small">${ringkasDetail(s).map(esc).join(" · ") || esc(s.items.map(i => i.nama).join(", "))}</div>
        <div class="small muted">${J.ikon} ${tglPendek(s.ambil_tgl)}${s.ambil_jam ? " " + s.ambil_jam : ""}${s.request ? " · 📝 " + esc(s.request.slice(0, 60)) : ""}</div></div>
        <div style="text-align:right"><div class="num" style="font-weight:700">${rp(tagihanTotal(s))}</div>
          ${jsStatus === "aktif" ? (telatSewa ? `<span class="pill bad">telat kembali</span>` : s.jenis === "sewa" && s.diambil_at ? `<span class="pill warn">sedang disewa</span>` : `<span class="pill ${lb.kelas}">${esc(lb.teks)}</span>`) : `<span class="pill ok">selesai</span>`}
          <div class="small ${sisa ? "" : "muted"}" style="margin-top:4px">${sisa ? `<b style="color:var(--warn)">sisa ${rp(sisa)}</b>` : "Lunas"}</div></div></div>`; }).join("")}</div>`
      : `<div class="list"><div class="empty">${jsStatus === "aktif" ? `Belum ada pesanan ${esc(J.label.toLowerCase())} berjalan. Tekan <b>+ Pesanan ${esc(J.label.toLowerCase())} baru</b>.` : "Belum ada yang selesai."}</div></div>`);
  $$("#jsL .li").forEach(r => r.onclick = () => { const s = L.find(x => x.id === +r.dataset.id); if (s) detailPesanan(s, ulangJasa); });
}
/** Admin: ubah daftar paket & harga satu jasa (nama, harga, satuan, minimal, rincian). */
function kelolaPaket(jenis){
  const J = JENIS_PS[jenis], semua = JSON.parse(JSON.stringify(B.toko.paket_jasa || {}));
  let L = Array.isArray(semua[jenis]) ? semua[jenis] : [];
  modal(`<h3>${J.ikon} Paket & harga ${esc(J.label.toLowerCase())}</h3><div class="stack" id="kpL"></div>
    <button class="btn sm" id="kpTambah" type="button">+ Tambah paket</button>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="kpOk" type="button">Simpan</button></div>`, m => {
    const gambar = () => {
      $("#kpL", m).innerHTML = L.length ? L.map((p, i) => `<div class="panel stack paket-ubah">
        <div class="row"><label class="f grow">Nama paket<input data-i="${i}" data-f="nama" value="${esc(p.nama || "")}" maxlength="60"></label><button class="btn sm ghost" data-hps="${i}" type="button" aria-label="Hapus">✕</button></div>
        <div class="row"><label class="f grow">Harga<input data-i="${i}" data-f="harga" type="number" min="0" step="5000" inputmode="numeric" value="${p.harga ?? ""}"></label>
          <label class="f" style="width:96px">Per<input data-i="${i}" data-f="satuan" value="${esc(p.satuan || "paket")}" maxlength="20"></label>
          <label class="f" style="width:96px">Minimal<input data-i="${i}" data-f="min" type="number" min="0" step="1" inputmode="numeric" value="${p.min || ""}"></label></div>
        <label class="f">Rincian / isi paket<textarea data-i="${i}" data-f="rincian" rows="2" maxlength="600">${esc(p.rincian || "")}</textarea></label></div>`).join("") : `<p class="small muted" style="margin:0">Belum ada paket.</p>`;
      $$("#kpL [data-f]", m).forEach(x => x.oninput = () => { const v = x.value; L[+x.dataset.i][x.dataset.f] = ["harga", "min"].includes(x.dataset.f) ? (v === "" ? undefined : num(v)) : v; });
      $$("[data-hps]", m).forEach(b => b.onclick = () => { L.splice(+b.dataset.hps, 1); gambar(); });
    };
    gambar();
    $("#kpTambah", m).onclick = () => { L.push({ nama: "", harga: 0, satuan: "paket", rincian: "" }); gambar(); const x = $$("#kpL [data-f=nama]", m); x[x.length - 1].focus(); };
    $("#kpOk", m).onclick = e => coba(async () => {
      semua[jenis] = L.filter(p => String(p.nama || "").trim());
      await api("PUT", "/api/paket-jasa", { paket: semua }); await muatUlang(); closeModal(); toast("Paket & harga disimpan"); ulangJasa();
    }, e.target);
  });
}
/** Formulir pesanan jasa baru: pelanggan, jadwal, kolom khusus jasa, harga & pembayaran — langsung tersimpan (tanpa lewat keranjang). */
function formJasa(jenis, paketAwal){
  const J = JENIS_PS[jenis], d = { musim: jenis === "parcel" ? (new Date().getMonth() < 6 ? "Ramadan" : "Lebaran") : undefined }, PK = paketJasa(jenis);
  let paket = null;
  let bayarMode = "dp50", metode = "Tunai", cara = jenis === "dekorasi" || jenis === "seserahan" ? "antar" : "ambil";
  modal(`<h3>${J.ikon} Pesanan ${esc(J.label.toLowerCase())} baru</h3>
    <div class="stack form-jasa">
      <div class="row"><label class="f grow">Nama pelanggan *<input type="text" id="fjN" autocomplete="off"></label><label class="f grow">No HP / WA *<input type="tel" id="fjH" inputmode="tel" placeholder="08…"></label></div>
      ${PK.length ? `<div class="f"><span>Pilih paket (harga otomatis)</span><div class="chip-pilih paket-pilih" id="fjPk">${PK.map((p, i) => `<button type="button" data-i="${i}">${esc(p.nama)} · ${rp(p.harga)}${p.satuan && !["paket", "pcs"].includes(p.satuan) ? "/" + esc(p.satuan) : ""}</button>`).join("")}<button type="button" data-i="-1">Custom</button></div><small class="muted" id="fjPkR"></small></div>` : ""}
      <label class="f">Nama paket / jasa (tercetak di nota)<input type="text" id="fjP" placeholder="${jenis === "dekorasi" ? "Mis. Dekorasi balon ulang tahun paket A" : jenis === "seserahan" ? "Mis. Hias hantaran 7 tray" : jenis === "mahar" ? "Mis. Hias mahar bingkai" : jenis === "parcel" ? "Mis. Parcel Lebaran paket B" : jenis === "buket_uang" ? "Mis. Buket uang 100K" : "Mis. Sewa standing ucapan"}"></label>
      <div class="row"><label class="f grow">Harga${jenis === "buket_uang" ? " jasa" : ""}<span id="fjSat"></span> *<input type="number" id="fjR" min="0" step="5000" inputmode="numeric" placeholder="0"></label><label class="f" style="width:96px">Jumlah<input type="number" id="fjQ" min="1" step="1" value="1" inputmode="numeric"></label></div>
      <div class="row"><label class="f grow">${esc(J.tgl)} *<input type="date" id="fjT" value="${today()}" min="${today()}"></label><label class="f grow">Jam<input type="time" id="fjJ"></label></div>
      ${jenis === "dekorasi" ? "" : `<div class="seg" id="fjC" style="display:flex"><button type="button" data-c="ambil" style="flex:1" class="${cara === "ambil" ? "on" : ""}">Diambil</button><button type="button" data-c="antar" style="flex:1" class="${cara === "antar" ? "on" : ""}">Diantar</button></div>`}
      <div class="pesanan-isi stack">${isianJenis(jenis, d)}</div>
      <label class="f">Catatan / request<textarea id="fjCat" rows="2"></textarea></label>
      <div class="seg" id="fjM" style="display:flex">${B.metode.map(m => `<button type="button" data-m="${m}" style="flex:1" class="${m === metode ? "on" : ""}">${m}</button>`).join("")}</div>
      <div class="seg" id="fjB" style="display:flex">${[["lunas", "Lunas"], ["dp50", "DP 50%"], ["dp", "DP custom"]].map(([k, l]) => `<button type="button" data-b="${k}" style="flex:1" class="${k === bayarMode ? "on" : ""}">${l}</button>`).join("")}</div>
      <label class="f" id="fjDw" hidden>Nominal DP<input type="number" id="fjD" min="0" step="10000" inputmode="numeric"></label>
      <p class="note small" id="fjTot" style="margin:0"></p>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="fjOk" type="button">Simpan pesanan</button></div>`, m => {
    pasangIsianJenis(m, d, () => { try { ringkas(); } catch { /* belum siap */ } });
    const total = () => Math.round((num($("#fjR", m).value) || 0) * Math.max(1, num($("#fjQ", m).value) || 1));
    const isianF = () => jenis === "buket_uang" && !d.isi_sendiri ? (num(d.isian) || 0) : 0, tagih = () => total() + isianF();
    const dp = () => bayarMode === "lunas" ? tagih() : bayarMode === "dp50" ? Math.round(tagih() / 2) : Math.min(tagih(), num($("#fjD", m).value) || 0);
    const ringkas = () => { const t = total(), q = Math.max(1, num($("#fjQ", m).value) || 1);
      const bonus = paket && paket.min ? (q >= paket.min ? ` · 🎁 FREE 1 box perhiasan / ring box` : ` · minimal ${paket.min} ${paket.satuan || ""} untuk FREE ring box`) : "";
      const g = tagih();
      $("#fjTot", m).innerHTML = t ? `${isianF() ? `Jasa ${rp(t)} + uang isian ${rp(isianF())} = ` : ""}Total${isianF() ? " tagihan" : ""} <b>${rp(g)}</b> · dibayar sekarang <b>${rp(dp())}</b>${g - dp() > 0 ? ` · ${isianF() ? "kurang" : "sisa"} <b style="color:var(--warn)">${rp(g - dp())}</b>` : ""}${jenis === "sewa" && d.jaminan ? ` · jaminan ${rp(d.jaminan)} (terpisah)` : ""}${isianF() ? `<br><span class="muted">Omzet hanya jasa ${rp(t)}; uang isian dicatat sebagai titipan.</span>` : ""}${bonus}` : "Pilih paket atau isi harga untuk melihat total."; };
    const pilihPaket = i => {
      paket = i >= 0 ? PK[i] : null;
      $$("#fjPk button", m).forEach(b => b.classList.toggle("on", +b.dataset.i === i));
      $("#fjPkR", m).textContent = paket ? paket.rincian : "";
      $("#fjSat", m).textContent = paket && paket.satuan && paket.satuan !== "paket" ? ` per ${paket.satuan}` : "";
      if (paket) {
        $("#fjP", m).value = paket.nama; $("#fjR", m).value = paket.harga;
        if (paket.min && (num($("#fjQ", m).value) || 1) < paket.min) $("#fjQ", m).value = paket.min;
        const x = jenis === "dekorasi" ? $("#jdMacam", m) : jenis === "mahar" ? $("#jmIsi", m) : null;
        if (x && !x.value.trim()) { x.value = jenis === "mahar" ? paket.rincian : paket.nama; x.dispatchEvent(new Event("input")); }
        if (jenis === "seserahan") { const t = $("#jhTray", m); t.value = $("#fjQ", m).value; t.dispatchEvent(new Event("input")); }
      }
      ringkas();
    };
    $$("#fjPk button", m).forEach(b => b.onclick = () => pilihPaket(+b.dataset.i));
    $("#fjQ", m).addEventListener("input", () => { if (jenis === "seserahan" && paket) { const t = $("#jhTray", m); t.value = $("#fjQ", m).value; t.dispatchEvent(new Event("input")); } });
    $$("input, textarea", m).forEach(i => i.addEventListener("input", ringkas));
    $$("#fjM button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#fjM button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $$("#fjB button", m).forEach(b => b.onclick = () => { bayarMode = b.dataset.b; $$("#fjB button", m).forEach(x => x.classList.toggle("on", x === b)); $("#fjDw", m).hidden = bayarMode !== "dp"; ringkas(); });
    $$("#fjC button", m).forEach(b => b.onclick = () => { cara = b.dataset.c; $$("#fjC button", m).forEach(x => x.classList.toggle("on", x === b)); });
    if (paketAwal) { const i = PK.findIndex(p => p.nama === paketAwal.nama && p.harga === paketAwal.harga); if (i >= 0) pilihPaket(i); } else ringkas();
    $("#fjN", m).focus();
    $("#fjOk", m).onclick = e => coba(async () => {
      const salah = (id, pesan) => { const x = $("#" + id, m); if (x) { x.focus(); x.classList.add("salah"); setTimeout(() => x.classList.remove("salah"), 2500); } throw new Error(pesan); };
      const nama = $("#fjN", m).value.trim(), hp = $("#fjH", m).value.trim(), harga = num($("#fjR", m).value) || 0, qty = Math.max(1, num($("#fjQ", m).value) || 1);
      if (!nama) salah("fjN", "Isi nama pelanggan");
      const dh = hp.replace(/\D/g, "").length; if (dh < 9 || dh > 15) salah("fjH", "Isi nomor HP pelanggan yang benar");
      if (!(harga > 0)) salah("fjR", "Isi harga");
      if (!$("#fjT", m).value) salah("fjT", "Isi tanggal");
      if (jenis === "dekorasi" && !String(d.macam || "").trim()) salah("jdMacam", "Isi macam dekorasi");
      if (jenis === "dekorasi" && !String(d.lokasi || "").trim()) salah("jdLok", "Isi lokasi acara");
      if (jenis === "sewa" && !d.kembali_tgl) salah("jsKem", "Isi tanggal barang kembali");
      if (jenis === "buket_uang" && !d.isi_sendiri && !(num(d.isian) > 0)) salah("juIsi", "Isi total uang isian, atau pilih \"Pelanggan isi sendiri\"");
      if (bayarMode === "dp" && !(dp() > 0)) salah("fjD", "Isi nominal DP");
      const timIds = jenis === "dekorasi" && Array.isArray(d.tim_id) ? d.tim_id.filter(id => B.staf.some(u => u.id === id)) : [];
      const insentif = timIds.length ? (isAdmin() ? (d.insentif ?? B.toko.ins_dekorasi) : B.toko.ins_dekorasi) : undefined;
      const namaPaket = $("#fjP", m).value.trim() || [NAMA_JASA_BAWAAN[jenis], d.macam || d.musim || d.barang || ""].filter(Boolean).join(" ");
      if (jenis === "standing" && !String(d.tulisan || "").trim() && /papan|acrylic/i.test(paket ? paket.nama : $("#fjP", m).value)) salah("jtTul", "Isi tulisan untuk papan ucapan");
      const detail = Object.fromEntries(Object.entries({ ...d, tim_id: undefined, tim: timIds.map(id => B.staf.find(u => u.id === id).nama), insentif,
        paket: paket ? paket.nama : undefined, rincian: paket ? paket.rincian : undefined,
        bonus: paket && paket.min && qty >= paket.min ? "FREE 1 box perhiasan / ring box" : undefined,
        barang: jenis === "sewa" ? (String(d.barang || "").trim() || namaPaket) : d.barang }).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
      const bg = bagiBayar(total(), isianF(), dp());
      if (d.isi_sendiri) ["isian", "pecahan", "lembar", "isian_ket"].forEach(k => delete detail[k]);
      if (isianF()) Object.assign(detail, { isian_dibayar: bg.isian, isian_terima: bg.isian >= isianF(), isian_metode: bg.isian ? metode : undefined });
      const s = await api("POST", "/api/penjualan", { pelanggan: nama, hp, metode, bayar: isianF() ? bg.jasa : dp(), catatan: "",
        pesanan: { tgl: $("#fjT", m).value, jam: $("#fjJ", m).value || "", cara: jenis === "dekorasi" ? "antar" : cara, request: $("#fjCat", m).value.trim() },
        jenis, detail, items: [{ product_id: paket && paket.product_id && $("#fjP", m).value.trim() === paket.nama ? paket.product_id : undefined, nama: namaPaket, kategori: jenis === "standing" ? NAMA_JASA_STANDING(namaPaket) : KAT_JASA[jenis], harga, qty }] });
      for (const id of timIds) await api("POST", "/api/insentif-lain", { user_id: id, jenis: "dekorasi", nominal: isAdmin() ? insentif : undefined, ket: `Dekorasi ${s.no} · ${toTitle(s.pelanggan)}`.slice(0, 200) })
        .catch(er => toast(`Insentif ${B.staf.find(u => u.id === id)?.nama || ""} gagal dicatat: ${er.message}`));
      if (jenis === "dekorasi") ingatMacam("dekor", d.macam); if (jenis === "mahar") ingatMacam("mahar", d.isi);
      closeModal(); toast(`Tersimpan: ${s.no}${timIds.length ? ` · insentif dekorasi ${rp(insentif)} × ${timIds.length} orang` : ""}`);
      await muatUlang(); ulangJasa(); setTimeout(() => pilihCetak(s), 250);
    }, e.target);
  });
}

/* ================= BELANJA ONLINE: Shopee (otomatis dari email) & catatan manual → konfirmasi barang datang ================= */
const totalBelanja = b => b.total || (b.items || []).reduce((a, i) => a + (i.harga || 0) * (i.qty || 1), 0);
let blStatus = "kirim", blPanelBuka = false, blSuratBuka = false; // diingat agar tidak tertutup saat layar diperbarui otomatis
const ALAMAT_BELANJA = "belanja@richgallery.my.id";
async function vBelanja(){
  const st = blStatus;
  $("#main").innerHTML = `<div class="view-head"><h2>Belanja online</h2><span class="sp"></span>
      <button class="btn sm pri" id="blOffline" type="button">🧾 Belanja offline (nota)</button><button class="btn sm bl-tt" id="blTiktok" type="button">🎵 TikTok Shop</button><button class="btn sm" id="blManual" type="button">+ Catat belanja</button>${isAdmin() ? `<button class="btn sm" id="blTempel" type="button">📋 Tempel email Shopee</button>` : ""}</div>
    <div class="seg" id="blS" style="display:flex;margin-bottom:10px">${[["kirim", "🚚 Dikirim"], ["datang", "📦 Datang"], ...(isAdmin() ? [["abaikan", "Diabaikan"], ["batal", "Batal"]] : [])]
      .map(([k, l]) => `<button type="button" data-s="${k}" style="flex:1" class="${st === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div id="blL"><div class="empty">Memuat…</div></div>
    ${isAdmin() ? `<details class="panel" id="blPanel" style="margin-top:14px"${blPanelBuka ? " open" : ""}><summary><b>⚙️ Otomatis dari email Shopee</b></summary><div class="stack small" style="margin-top:8px">
      <p style="margin:0">Email pesanan Shopee yang masuk ke <b>${ALAMAT_BELANJA}</b> langsung tercatat di sini sebagai <b>Dalam pengiriman</b>. Hanya barang yang berhubungan dengan barang toko (bunga, kertas, pita, balon, boneka, akrilik, box, dll.) yang dicatat — email lain diabaikan.</p>
      <ol style="margin:0;padding-left:18px"><li>Cloudflare → domain richgallery.my.id → <b>Email → Email Routing</b> → aktifkan → <b>Routing rules</b> → Custom address <b>belanja</b> → Action <b>Send to a Worker</b> → <b>rich-gallery-pos</b>.</li>
        <li>Gmail akun Shopee → Setelan → <b>Penerusan dan POP/IMAP</b> → Tambahkan alamat penerusan <b>${ALAMAT_BELANJA}</b>. Kode konfirmasi Gmail akan muncul di bawah ini.</li>
        <li>Gmail → buat <b>filter</b>: Dari <b>info@mail.shopee.co.id</b> → Teruskan ke ${ALAMAT_BELANJA}.</li></ol>
      <button class="btn sm" id="blSurat" type="button" style="align-self:flex-start">📧 Lihat email masuk lain (kode konfirmasi Gmail)</button><div id="blSuratL"></div></div></details>` : ""}`;
  $$("#blS button").forEach(b => b.onclick = () => { blStatus = b.dataset.s; vBelanja(); });
  $("#blManual").onclick = belanjaManual;
  $("#blOffline").onclick = () => belanjaOffline();
  $("#blTiktok").onclick = () => belanjaOffline("tiktok");
  const tp = $("#blTempel"); if (tp) tp.onclick = tempelEmail;
  const pn = $("#blPanel"); if (pn) pn.ontoggle = () => { blPanelBuka = pn.open; };
  const muatSurat = async () => {
    const S = await api("GET", "/api/belanja/surat");
    if (!$("#blSuratL")) return;
    $("#blSuratL").innerHTML = S.length ? S.map(x => `<div class="panel stack" style="gap:4px;margin-top:6px"><b>${esc(x.subjek || "(tanpa judul)")}</b><span class="muted">${esc(x.dari)} · ${esc(waktuLokal(x.waktu.replace(" ", "T") + "Z"))}</span><div style="white-space:pre-wrap;max-height:200px;overflow:auto">${esc(x.isi.slice(0, 3000)).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')}</div></div>`).join("") : `<p class="muted" style="margin:6px 0 0">Belum ada email lain.</p>`;
  };
  const su = $("#blSurat"); if (su) {
    su.onclick = e => coba(async () => { blSuratBuka = true; await muatSurat(); }, e.target);
    if (blPanelBuka && blSuratBuka) muatSurat().catch(() => {});
  }
  const L = await api("GET", `/api/belanja?status=${st}`).catch(e => { toast(e.message); return null; });
  if (view !== "belanja" || blStatus !== st || !$("#blL")) return;
  if (!L) { $("#blL").innerHTML = `<div class="empty">Belum bisa dimuat${LOKAL ? " (butuh internet)" : ""}.</div>`; return; }
  $("#blL").innerHTML = L.length ? `<div class="stack">${L.map(b => {
    const lama = st === "kirim" && (Date.parse(today()) - Date.parse(b.tgl)) / 864e5;
    return `<div class="panel stack bl-kartu" style="gap:6px">
      <div class="row" style="align-items:center;gap:6px"><span class="pill ${b.sumber === "shopee" ? "bl-shopee" : b.sumber === "tiktok" ? "bl-tiktok" : b.sumber === "offline" ? "ok" : "mut"}">${b.sumber === "shopee" ? "🛒 Shopee" : b.sumber === "tiktok" ? "🎵 TikTok Shop" : b.sumber === "offline" ? "🧾 Offline" : "✍️ Manual"}</span><b style="flex:1">${b.sumber === "shopee" ? "Belanja Shopee" : b.sumber === "tiktok" ? "Belanja TikTok Shop" : b.sumber === "offline" ? "Belanja offline" : "Belanja online"}${isAdmin() && (b.toko || b.no_pesanan) ? ` <button class="btn sm ghost bl-intip" type="button" title="Lihat nama toko (admin)" aria-label="Lihat nama toko">👁</button><span class="bl-rahasia muted" hidden> · ${esc(b.toko || "")}${b.no_pesanan && b.sumber !== "manual" ? " #" + esc(b.no_pesanan) : ""}</span>` : ""}</b>${totalBelanja(b) ? `<b class="num">${rp(totalBelanja(b))}</b>` : ""}</div>
      <div class="small muted">dipesan ${esc(tglID(b.tgl))}${b.metode ? " · " + esc(b.metode) : ""}${lama >= 5 ? ` · <b style="color:var(--warn)">sudah ${Math.round(lama)} hari</b>` : ""}${b.alasan ? " · " + esc(b.alasan) : ""}</div>
      <div class="stack" style="gap:4px">${b.items.map(i => `<div class="small bl-item ${i.toko ? "" : "bukan"}"><b>${esc(i.nama)}</b>${i.variasi ? ` <span class="pill mut">${esc(i.variasi)}</span>` : ""} ×${fq(i.qty)}${i.harga != null && i.harga ? ` · ${rp(i.harga)}` : ""}
        ${i.masuk ? `<div class="ok-teks">✅ masuk stok: ${esc(i.masuk.nama)} +${fq(i.masuk.qty)}${i.datang !== i.qty ? ` (datang ${fq(i.datang)} dari ${fq(i.qty)})` : ""}</div>` : st === "datang" ? `<div class="muted">tidak masuk stok${i.datang != null && i.datang !== i.qty ? ` · datang ${fq(i.datang)} dari ${fq(i.qty)}` : ""}</div>`
          : i.barang ? `<div class="muted">↔ ${esc(i.barang.nama)} (${esc(i.barang.kode)})</div>` : i.toko ? `<div class="muted">barang toko${i.kata ? " (" + esc(i.kata.toLowerCase()) + ")" : ""} · pilih barangnya saat datang</div>` : `<div class="muted">bukan barang toko</div>`}</div>`).join("")}</div>
      ${b.ada_nota && isAdmin() ? `<button class="btn sm" data-nota="${b.id}" type="button">🧾 Lihat nota</button>` : ""}
      ${b.catatan ? `<div class="small">📝 ${esc(b.catatan)}</div>` : ""}${b.datang_at ? `<div class="small muted">Datang ${esc(b.datang_at)} · dicek ${esc(b.datang_oleh || "")}${b.nominal_bayar ? " · pengeluaran " + rp(b.nominal_bayar) : ""}</div>` : ""}
      <div class="row" style="gap:6px;flex-wrap:wrap">${st === "kirim" ? `<button class="btn pri" data-datang="${b.id}" type="button">📦 Barang datang</button>` : ""}
        ${isAdmin() && st !== "datang" ? `${st !== "kirim" ? `<button class="btn sm" data-st="${b.id}" data-v="kirim" type="button">Pindah ke dalam pengiriman</button>` : `<button class="btn sm ghost" data-st="${b.id}" data-v="abaikan" type="button">Abaikan</button><button class="btn sm ghost" data-st="${b.id}" data-v="batal" type="button">Batal</button>`}<button class="btn sm ghost danger-teks" data-hapus="${b.id}" type="button">Hapus</button>` : ""}</div></div>`; }).join("")}</div>`
    : `<div class="list"><div class="empty">${st === "kirim" ? "Tidak ada belanja yang sedang dikirim." : "Belum ada."}</div></div>`;
  $$(".bl-intip").forEach(x => x.onclick = () => { const r = x.nextElementSibling; r.hidden = !r.hidden; x.textContent = r.hidden ? "👁" : "🙈"; });
  $$("[data-datang]").forEach(x => x.onclick = () => barangDatang(L.find(b => b.id === +x.dataset.datang)));
  $$("[data-nota]").forEach(x => x.onclick = () => lihatNotaBelanja(+x.dataset.nota, x));
  $$("[data-st]").forEach(x => x.onclick = () => coba(async () => { await api("POST", `/api/belanja/${x.dataset.st}/status`, { status: x.dataset.v }); vBelanja(); }, x));
  $$("[data-hapus]").forEach(x => x.onclick = () => konfirmasi("Hapus catatan belanja ini?", "Hanya catatannya yang dihapus.", "Hapus", async () => { await api("DELETE", `/api/belanja/${x.dataset.hapus}`); vBelanja(); }));
}
/** Konfirmasi ulang saat paket datang: jumlah yang datang, masuk ke stok barang apa & berapa (mis. 5 ikat × 7 tangkai = 35). */
function barangDatang(b){
  const semua = [...B.bahan.map(x => ({ ...x, jenis: "bahan" })), ...B.produk.map(x => ({ ...x, jenis: "produk" }))];
  const opsi = it => `<option value="">— tidak masuk stok —</option>${["bahan", "produk"].map(j => `<optgroup label="${j === "bahan" ? "Bahan baku" : "Produk jadi"}">${semua.filter(x => x.jenis === j).map(x => `<option value="${j}|${esc(x.kode)}" ${it.barang && it.barang.kode === x.kode && it.barang.jenis === j ? "selected" : ""}>${esc(x.nama)} (${esc(x.kode)})${x.satuan ? " · " + esc(x.satuan) : ""}</option>`).join("")}</optgroup>`).join("")}`;
  modal(`<h3>📦 Barang datang</h3>
    <p class="small muted" style="margin:0">Cek paketnya. Isi jumlah yang <b>benar-benar datang</b>, lalu pilih masuk ke stok barang apa. Bila satuannya beda (mis. 1 ikat = 7 tangkai), ubah jumlah masuk stok.</p>
    <div class="stack">${b.items.map((it, i) => `<div class="panel stack bl-cek" data-i="${i}" style="gap:6px">
      <b class="small">${esc(it.nama)}${it.variasi ? " · " + esc(it.variasi) : ""}</b>
      <div class="row" style="flex-wrap:nowrap;gap:8px"><label class="f" style="flex:1">Dipesan<input value="${fq(it.qty)}" disabled></label><label class="f" style="flex:1">Datang<input type="number" class="bcD" value="${it.qty}" min="0" step="1" inputmode="decimal"></label><label class="f" style="flex:1">Masuk stok<input type="number" class="bcS" value="${it.qty}" min="0" step="1" inputmode="decimal"></label></div>
      <label class="f">Masuk ke stok<select class="bcB">${opsi(it)}</select></label></div>`).join("")}</div>
    ${isAdmin() ? `<label class="row"><input type="checkbox" id="bcBiaya" checked> Catat pengeluaran "Belanja Bahan"</label><label class="f">Nominal<input type="number" id="bcN" value="${totalBelanja(b)}" min="0" step="1000" inputmode="numeric"></label>` : `<p class="small muted" style="margin:0">Pengeluaran belanja dicatat otomatis sesuai total pesanan.</p>`}
    <label class="f">Catatan (rusak / kurang / lebih)<input type="text" id="bcC" maxlength="300" placeholder="Opsional"></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="bcOk" type="button">Konfirmasi barang datang</button></div>`, m => {
    $$(".bl-cek", m).forEach(r => { const d = $(".bcD", r), s = $(".bcS", r); let ubah = false; s.oninput = () => { ubah = true; }; d.oninput = () => { if (!ubah) s.value = d.value; }; });
    $("#bcOk", m).onclick = e => coba(async () => {
      const items = $$(".bl-cek", m).map(r => { const [jenis, kode] = ($(".bcB", r).value || "|").split("|"); return { i: +r.dataset.i, datang: num($(".bcD", r).value) || 0, stok: num($(".bcS", r).value) || 0, jenis: jenis || undefined, kode: kode || undefined }; });
      if (items.some(x => x.kode && !(x.stok > 0) && x.datang > 0)) throw new Error("Isi jumlah masuk stok");
      const biaya = $("#bcBiaya", m);
      const r = await api("POST", `/api/belanja/${b.id}/datang`, { items, catatan: $("#bcC", m).value.trim(), catat_biaya: biaya ? biaya.checked : true, nominal: $("#bcN", m) ? num($("#bcN", m).value) : undefined });
      closeModal(); await muatUlang(); toast(`Dikonfirmasi: ${r.masuk} barang masuk stok${r.nominal ? " · pengeluaran " + rp(r.nominal) : ""}`); vBelanja();
    }, e.target);
  });
}
/** Admin: tempel isi email / rincian pesanan Shopee. */
function tempelEmail(){
  modal(`<h3>📋 Tempel email Shopee</h3>
    <p class="small muted" style="margin:0">Buka email pesanan Shopee, salin seluruh isinya (dari "No. Pesanan" sampai "Total Pembayaran"), lalu tempel di sini.</p>
    <textarea id="teI" rows="10" placeholder="Tempel di sini…"></textarea>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="teOk" type="button">Baca</button></div>`, m => {
    $("#teOk", m).onclick = e => coba(async () => {
      const r = await api("POST", "/api/belanja/tempel", { isi: $("#teI", m).value });
      closeModal(); toast(!r.baru ? "Pesanan ini sudah tercatat sebelumnya" : r.status === "kirim" ? `Tercatat: ${r.barang} barang · dalam pengiriman` : "Pesanan diabaikan: tidak ada barang toko");
      blStatus = r.status === "abaikan" ? "abaikan" : "kirim"; vBelanja();
    }, e.target);
  });
}
/** Belanja offline (beli langsung di toko / pasar): foto atau PDF nota + daftar barang. Bisa langsung "sudah diterima" → masuk stok. */
async function bacaNota(file){
  if (!file) return "";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    if (file.size > 1_400_000) throw new Error("PDF terlalu besar (maks. ±1,4 MB). Foto notanya saja.");
    return await new Promise((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^;]*;/, "data:application/pdf;")); r.onerror = () => gagal(new Error("PDF tidak bisa dibaca")); r.readAsDataURL(file); });
  }
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error("Foto tidak bisa dibaca"); }
  URL.revokeObjectURL(url);
  const sk = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * sk); c.height = Math.round(img.naturalHeight * sk); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  let q = 0.75, d = c.toDataURL("image/jpeg", q); while (d.length > 1_300_000 && q > 0.35) { q -= 0.1; d = c.toDataURL("image/jpeg", q); }
  return d;
}
/** OCR nota di perangkat: rapikan foto (potong ke kertas, hitam-putih) lalu baca dengan Tesseract di Web Worker. */
let ocrWorker = null, ocrId = 0;
async function ocrNota(file, { layar = false } = {}){
  const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode(); URL.revokeObjectURL(url);
  const sk = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), W0 = Math.round(img.naturalWidth * sk), H0 = Math.round(img.naturalHeight * sk);
  const c = document.createElement("canvas"); c.width = W0; c.height = H0; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, W0, H0);
  const d = g.getImageData(0, 0, W0, H0).data, lum = new Float32Array(W0 * H0), kertasR = new Float32Array(H0), kertasK = new Float32Array(W0);
  for (let y = 0, i = 0; y < H0; y++) for (let x = 0; x < W0; x++, i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], l = 0.299 * r + 0.587 * gg + 0.114 * b; lum[i] = l;
    if (l > 150 && Math.max(r, gg, b) - Math.min(r, gg, b) < 45) { kertasR[y]++; kertasK[x]++; }
  }
  // batas kertas nota (baris / kolom yang ≥25% putih); bila tidak jelas pakai seluruh foto
  let y0 = 0, y1 = H0 - 1, x0 = 0, x1 = W0 - 1;
  if (layar) { // screenshot HP: pakai seluruh layar; tema gelap (teks putih) dibalik jadi teks hitam
    let rata = 0; for (let i = 0; i < lum.length; i++) rata += lum[i]; rata /= lum.length;
    if (rata < 110) for (let i = 0; i < lum.length; i++) lum[i] = 255 - lum[i];
  } else {
    const rs = [...kertasR].map((v, y) => v / W0 > 0.25 ? y : -1).filter(v => v >= 0), ks = [...kertasK].map((v, x) => v / H0 > 0.25 ? x : -1).filter(v => v >= 0);
    if (rs.length > H0 * 0.15 && ks.length > W0 * 0.15) { y0 = rs[0]; y1 = rs[rs.length - 1]; x0 = ks[0]; x1 = ks[ks.length - 1]; }
  }
  const W = x1 - x0 + 1, H = y1 - y0 + 1, k = 35, h = k >> 1;
  // ambang adaptif (rata-rata lokal) memakai citra integral → teks hitam di kertas putih
  const II = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += lum[(y + y0) * W0 + x + x0]; II[(y + 1) * (W + 1) + x + 1] = II[y * (W + 1) + x + 1] + s; } }
  const out = document.createElement("canvas"); out.width = W; out.height = H; const go = out.getContext("2d"), od = go.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ya = Math.max(0, y - h), yb = Math.min(H, y + h + 1), xa = Math.max(0, x - h), xb = Math.min(W, x + h + 1);
    const rata = (II[yb * (W + 1) + xb] - II[ya * (W + 1) + xb] - II[yb * (W + 1) + xa] + II[ya * (W + 1) + xa]) / ((yb - ya) * (xb - xa));
    const v = lum[(y + y0) * W0 + x + x0] < rata - 12 ? 0 : 255, j = (y * W + x) * 4; od.data[j] = od.data[j + 1] = od.data[j + 2] = v; od.data[j + 3] = 255;
  }
  go.putImageData(od, 0, 0);
  const buf = await (await new Promise(ok => out.toBlob(ok, "image/png"))).arrayBuffer();
  if (!ocrWorker) ocrWorker = new Worker("/vendor/ocr/ocr-worker.js");
  const id = ++ocrId;
  return await new Promise((ok, gagal) => {
    const t = setTimeout(() => gagal(new Error("waktu habis")), 120_000);
    const dengar = e => { if (e.data.id !== id) return; clearTimeout(t); ocrWorker.removeEventListener("message", dengar); e.data.galat ? gagal(new Error(e.data.galat)) : ok(e.data.teks); };
    ocrWorker.addEventListener("message", dengar); ocrWorker.onerror = e => { clearTimeout(t); ocrWorker = null; gagal(new Error(e.message || "pembaca gagal dimuat")); };
    ocrWorker.postMessage({ id, gambar: buf }, [buf]);
  });
}
/** Nama toko hasil OCR dicocokkan ke daftar Mitra (mis. "YOU N HEL" → "You n Me"). */
function cocokMitra(t){
  const a = String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""); if (a.length < 3) return "";
  const jarak = (p, q) => { const D = Array.from({ length: p.length + 1 }, (_, i) => [i]); for (let j = 1; j <= q.length; j++) D[0][j] = j;
    for (let i = 1; i <= p.length; i++) for (let j = 1; j <= q.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (p[i - 1] === q[j - 1] ? 0 : 1)); return D[p.length][q.length]; };
  let terbaik = null;
  for (const mt of daftarMitra()) { const b = String(mt.nama || "").toLowerCase().replace(/[^a-z0-9]/g, ""); if (!b) continue; const d = jarak(a, b) / Math.max(a.length, b.length); if (d <= 0.34 && (!terbaik || d < terbaik.d)) terbaik = { d, nama: mt.nama }; }
  return terbaik ? terbaik.nama : "";
}
/** Belanja offline (foto nota) atau TikTok Shop (screenshot "Rincian pesanan" → dibaca otomatis). */
function belanjaOffline(jenis = "offline", berkasAwal = null){
  const tt = jenis === "tiktok";
  let nota = "";
  const baris = (x = {}) => `<div class="row bm-b" style="flex-wrap:nowrap;gap:6px;align-items:flex-end"><label class="f" style="flex:2;min-width:0">Barang${x.kode ? ` <span class="pill mut" style="font-size:10px">${esc(x.kode)}</span>` : ""}<input type="text" class="bmN" list="bmL" placeholder="${x.kode ? "Barang apa? (pilih dari daftar)" : "Nama barang di nota"}" value="${esc(x.nama || "")}" data-kode="${esc(x.kode || "")}"></label><label class="f" style="width:64px">Jml<input class="bmQ" type="number" value="${x.qty || 1}" min="0.01" step="any" inputmode="decimal"></label>${isAdmin() ? `<label class="f" style="width:96px">Harga/pcs<input class="bmH" type="number" min="0" step="500" inputmode="numeric" value="${x.harga || ""}"></label>` : ""}<button class="btn sm ghost" data-hps type="button" aria-label="Hapus baris">✕</button></div>`;
  const kosongIsi = tt ? `🎵 <b>Pilih screenshot rincian pesanan</b><br><span class="small muted">Boleh 2–3 gambar bila panjang · disimpan 30 hari</span>` : `📷 <b>Foto / pilih nota</b><br><span class="small muted">JPG, PNG, atau PDF · foto disimpan 30 hari</span>`;
  modal(`<div class="modal-kepala"><h3>${tt ? "🎵 Belanja TikTok Shop" : "🧾 Belanja offline"}</h3>${tombolTutup()}</div>
    <p class="small muted" style="margin:0 0 6px">${tt ? `Di TikTok: <b>Profil → Pesanan</b> → buka pesanannya → <b>screenshot</b> sampai terlihat barang, total &amp; ID pesanan. Pilih screenshot-nya di sini: barang, harga, ongkir &amp; total terisi otomatis.` : "Untuk belanja langsung di toko / pasar. Foto atau unggah PDF notanya sebagai bukti, lalu tulis barangnya."}</p>
    <label class="nota-unggah" id="noBox"><input type="file" id="noF" accept="${tt ? "image/*" : "image/*,application/pdf"}" ${tt ? "multiple" : ""} hidden><span id="noIsi">${kosongIsi}</span></label>
    <div id="noOcr"></div>
    ${tt ? `<details class="small" id="ttTempelBox"><summary>📋 Atau tempel teks rincian pesanan</summary><textarea id="ttTempel" rows="5" placeholder="Tempel teks pesanan (mis. dari email TikTok Shop)…" style="width:100%;margin-top:6px"></textarea><button class="btn sm" id="ttBaca" type="button">Baca teks</button></details>` : ""}
    <div class="row"><label class="f grow">Nama toko${tt ? " penjual" : ""}<input type="text" id="bmT" placeholder="${tt ? "Nama toko di TikTok" : "Mis. Toko Pita Jaya, Pasar Baru"}"></label><label class="f" style="width:150px">Tanggal<input id="bmD" type="date" value="${today()}" max="${today()}"></label></div>
    <datalist id="bmL">${[...B.bahan, ...B.produk].map(x => `<option value="${esc(x.nama)}">`).join("")}</datalist>
    <div class="stack" id="bmI">${baris()}</div><button class="btn sm" id="bmTambah" type="button">+ Barang</button>
    ${isAdmin() ? `<div class="row"><label class="f grow">${tt ? "ID pesanan" : "No. nota"}<input type="text" id="bmNo" placeholder="Opsional"></label><label class="f grow">${tt ? "Ongkir + biaya" : "Ongkos / biaya lain"}<input id="bmO" type="number" min="0" step="1000" inputmode="numeric"></label>${tt ? `<label class="f grow">Diskon / voucher<input id="bmDs" type="number" min="0" step="500" inputmode="numeric"></label>` : ""}</div><div class="small" id="bmTot"></div>` : ""}
    <label class="row small" style="gap:8px;flex-wrap:nowrap;align-items:flex-start;margin-bottom:6px"><input type="checkbox" id="bmLangsung" ${tt ? "" : "checked"} style="margin-top:2px"><span>Barang sudah diterima — langsung cek &amp; masukkan ke stok</span></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="bmOk" type="button">Simpan</button></div>`, m => {
    const hitung = () => { const t = $("#bmTot", m); if (!t) return; const sub = $$(".bm-b", m).reduce((a, r) => a + (num($(".bmQ", r).value) || 0) * (num($(".bmH", r)?.value) || 0), 0) + (num($("#bmO", m)?.value) || 0) - (num($("#bmDs", m)?.value) || 0); t.innerHTML = sub ? `Total: <b>${rp(sub)}</b>` : ""; };
    const pasang = () => { $$("[data-hps]", m).forEach(b => b.onclick = () => { if ($$(".bm-b", m).length > 1) b.closest(".bm-b").remove(); hitung(); }); $$(".bmQ,.bmH", m).forEach(x => x.oninput = hitung); };
    pasang(); if ($("#bmO", m)) $("#bmO", m).oninput = hitung; if ($("#bmDs", m)) $("#bmDs", m).oninput = hitung;
    $("#bmTambah", m).onclick = () => { $("#bmI", m).insertAdjacentHTML("beforeend", baris()); pasang(); };
    // Baca otomatis isi nota dari foto (OCR di HP) → toko, tanggal, no nota, barang, jumlah & harga terisi; tinggal cocokkan nama barang.
    // TikTok Shop: hasil baca screenshot / teks tempelan → isi formulir
    const isiPesanan = R => {
      const kotak = $("#noOcr", m);
      if (!R.items.length) { kotak.innerHTML = `<div class="note small">⚠️ Barang belum terbaca. Pastikan screenshot memperlihatkan nama barang &amp; harganya (tidak terpotong) — atau isi manual di bawah.</div>`; return; }
      if (R.toko && !$("#bmT", m).value) $("#bmT", m).value = R.toko;
      if (R.tgl) $("#bmD", m).value = R.tgl > today() ? today() : R.tgl;
      if (R.no && $("#bmNo", m)) $("#bmNo", m).value = R.no;
      if ($("#bmO", m)) $("#bmO", m).value = (R.ongkir + R.biaya) || "";
      if ($("#bmDs", m)) $("#bmDs", m).value = R.diskon || "";
      $("#bmI", m).innerHTML = R.items.map(x => baris({ nama: x.nama + (x.variasi ? " · " + x.variasi : ""), qty: x.qty, harga: x.harga })).join(""); pasang(); hitung();
      const jml = R.items.reduce((a, x) => a + x.harga * x.qty, 0);
      kotak.innerHTML = `<div class="note small ${R.cocok ? "ok-note" : ""}">${R.cocok ? "✅" : "⚠️"} Terbaca <b>${R.items.length} barang</b> · ${rp(jml)}${R.adaTotal ? ` · total pesanan ${rp(R.total)}` : ""}${R.cocok ? " — cocok." : " — <b>cek lagi</b> jumlah &amp; harganya."}${R.no ? "" : " ID pesanan tidak terbaca (boleh dikosongkan)."}</div>`;
    };
    const bacaLayar = async files => {
      const kotak = $("#noOcr", m);
      kotak.innerHTML = `<div class="note small">🔍 Membaca screenshot… <span class="muted">(pertama kali memuat pembaca ±7 MB)</span></div>`;
      try { let teks = ""; for (const f of files) teks += (await ocrNota(f, { layar: true })) + "\n"; window.__rgOcrTeks = teks; isiPesanan(bacaPesananOnline(teks, today())); }
      catch (err) { kotak.innerHTML = `<div class="note small">⚠️ Baca otomatis belum bisa di perangkat ini (${esc(err.message || err)}). Isi manual di bawah.</div>`; }
    };
    const tb = $("#ttBaca", m); if (tb) tb.onclick = () => { const t = $("#ttTempel", m).value.trim(); if (!t) return toast("Tempel teks pesanannya dulu"); isiPesanan(bacaPesananOnline(t, today())); };
    const bacaOtomatis = async f => {
      const kotak = $("#noOcr", m);
      kotak.innerHTML = `<div class="note small">🔍 Membaca isi nota… <span class="muted">(pertama kali memuat pembaca ±7 MB)</span></div>`;
      try {
        const teks = await ocrNota(f); window.__rgOcrTeks = teks; // untuk pemeriksaan bila hasil baca keliru
        const R = bacaStruk(teks, today());
        if (!R.items.length) { kotak.innerHTML = `<div class="note small">⚠️ Barang di nota belum terbaca. Foto ulang lebih dekat, lurus & terang — atau isi manual di bawah.</div>`; return; }
        const mitra = cocokMitra(R.toko);
        if (!$("#bmT", m).value) $("#bmT", m).value = mitra || toTitle(R.toko);
        if (R.tgl) $("#bmD", m).value = R.tgl;
        if (R.no && $("#bmNo", m) && !$("#bmNo", m).value) $("#bmNo", m).value = R.no;
        $("#bmI", m).innerHTML = R.items.map(x => baris({ nama: x.nama ? toTitle(x.nama) : "", kode: x.kode || "", qty: x.qty, harga: x.harga })).join(""); pasang(); hitung();
        const jml = R.items.reduce((a, x) => a + x.jumlah, 0);
        kotak.innerHTML = `<div class="note small ${R.cocok ? "ok-note" : ""}">${R.cocok ? "✅" : "⚠️"} Terbaca <b>${R.items.length} barang</b> · jumlah ${rp(jml)}${!R.adaTotal ? " · total nota tidak terbaca — <b>cek lagi</b> jumlah & harganya" : !R.cocok ? ` · total di nota ${rp(R.total)} — <b>cek lagi</b> jumlah & harganya` : " · sama dengan total nota"}.${R.items.some(x => !x.nama) ? " Nota ini tidak mencantumkan nama barang: <b>pilih nama barangnya</b> di tiap baris." : " Cek nama barangnya."}</div>`;
      } catch (err) { kotak.innerHTML = `<div class="note small">⚠️ Baca otomatis belum bisa di perangkat ini (${esc(err.message || err)}). Isi manual di bawah.</div>`; }
    };
    const pakaiBerkas = files => coba(async () => {
      const f = files[0]; if (!f) return;
      $("#noIsi", m).innerHTML = "Memproses…";
      nota = await bacaNota(f);
      if (tt) { const n = files.length; $("#noIsi", m).innerHTML = `<img src="${nota}" alt="Screenshot pesanan"><span class="small muted">${n > 1 ? n + " screenshot · " : ""}ketuk untuk ganti</span>`; bacaLayar([...files]); return; }
      $("#noIsi", m).innerHTML = nota.startsWith("data:application/pdf") ? `📄 <b>${esc(f.name)}</b><br><span class="small muted">PDF siap · ketuk untuk ganti</span>` : `<img src="${nota}" alt="Nota"><span class="small muted">ketuk untuk ganti</span>`;
      if (!nota.startsWith("data:application/pdf")) bacaOtomatis(f);
      else $("#noOcr", m).innerHTML = `<div class="note small">PDF disimpan sebagai bukti. Baca otomatis hanya untuk <b>foto</b> nota — isi barangnya di bawah.</div>`;
    }).then(() => { if (!nota) $("#noIsi", m).innerHTML = kosongIsi; });
    $("#noF", m).onchange = e => pakaiBerkas([...e.target.files]);
    if (berkasAwal?.length) pakaiBerkas(berkasAwal); // dibagikan dari aplikasi lain (Bagikan → Rich Gallery)
    $("#bmOk", m).onclick = e => coba(async () => {
      const kosong = $$(".bm-b", m).filter(r => !$(".bmN", r).value.trim() && $(".bmN", r).dataset.kode);
      if (kosong.length) { $(".bmN", kosong[0]).focus(); throw new Error(`Pilih nama barang untuk ${kosong.length} baris yang belum diisi`); }
      const items = $$(".bm-b", m).map(r => ({ nama: $(".bmN", r).value.trim(), variasi: $(".bmN", r).dataset.kode || "", qty: num($(".bmQ", r).value) || 1, harga: $(".bmH", r) ? num($(".bmH", r).value) || 0 : 0 })).filter(x => x.nama);
      if (!items.length) throw new Error(tt ? "Isi minimal satu barang" : "Tulis minimal satu barang dari nota");
      if (!nota && !tt && !confirm("Belum ada foto nota. Simpan tanpa nota?")) return;
      const r = await api("POST", "/api/belanja", { offline: !tt, sumber: tt ? "tiktok" : undefined, diskon: $("#bmDs", m) ? num($("#bmDs", m).value) || 0 : undefined, nota: nota || undefined, toko: $("#bmT", m).value.trim(), tgl: $("#bmD", m).value, no: $("#bmNo", m) ? $("#bmNo", m).value.trim() : "", ongkir: $("#bmO", m) ? num($("#bmO", m).value) : 0, items });
      const langsung = $("#bmLangsung", m).checked; closeModal(); blStatus = "kirim";
      if (langsung) { const L = await api("GET", "/api/belanja?status=kirim").catch(() => []); const b = L.find(x => x.id === r.id); if (b) { await vBelanja(); return barangDatang(b); } }
      toast(tt ? "Belanja TikTok Shop dicatat · dalam pengiriman" : "Belanja offline dicatat"); vBelanja();
    }, e.target);
  });
}
async function lihatNotaBelanja(id, el){
  const r = await coba(() => api("GET", `/api/belanja/${id}/nota`), el); if (!r) return;
  if (r.nota.startsWith("data:application/pdf")) {
    const bin = atob(r.nota.split(",")[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: "application/pdf" })); window.open(url, "_blank"); setTimeout(() => URL.revokeObjectURL(url), 60_000); return;
  }
  modal(`<div class="modal-kepala"><h3>🧾 Nota belanja</h3>${tombolTutup()}</div><img src="${r.nota}" alt="Nota belanja" style="width:100%;border-radius:10px">
    <div class="actions"><a class="btn" href="${r.nota}" download="nota-belanja-${id}.jpg">⬇️ Unduh</a></div>`);
}
/** Catat belanja online manual (Tokopedia, Lazada, WA, dll.). */
function belanjaManual(){
  const baris = () => `<div class="row bm-b" style="flex-wrap:nowrap;gap:6px;align-items:flex-end"><label class="f" style="flex:2;min-width:0">Barang<input type="text" class="bmN" list="bmL" placeholder="Nama barang"></label><label class="f" style="width:70px">Jml<input class="bmQ" type="number" min="1" value="1" inputmode="decimal"></label>${isAdmin() ? `<label class="f" style="width:100px">Harga<input class="bmH" type="number" min="0" step="1000" inputmode="numeric"></label>` : ""}</div>`;
  modal(`<h3>+ Catat belanja online</h3>
    <div class="row"><label class="f grow">Toko / marketplace<input type="text" id="bmT" placeholder="Mis. Tokopedia · Toko Pita Jaya"></label><label class="f grow">No. pesanan<input type="text" id="bmNo" placeholder="Opsional"></label></div>
    <datalist id="bmL">${[...B.bahan, ...B.produk].map(x => `<option value="${esc(x.nama)}">`).join("")}</datalist>
    <div class="stack" id="bmI">${baris()}</div><button class="btn sm" id="bmTambah" type="button">+ Barang</button>
    ${isAdmin() ? `<label class="f">Ongkir<input id="bmO" type="number" min="0" step="1000" inputmode="numeric"></label>` : ""}
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="bmOk" type="button">Simpan</button></div>`, m => {
    $("#bmTambah", m).onclick = () => $("#bmI", m).insertAdjacentHTML("beforeend", baris());
    $("#bmOk", m).onclick = e => coba(async () => {
      const items = $$(".bm-b", m).map(r => ({ nama: $(".bmN", r).value.trim(), qty: num($(".bmQ", r).value) || 1, harga: $(".bmH", r) ? num($(".bmH", r).value) || 0 : 0 })).filter(x => x.nama);
      await api("POST", "/api/belanja", { toko: $("#bmT", m).value.trim(), no: $("#bmNo", m).value.trim(), ongkir: $("#bmO", m) ? num($("#bmO", m).value) : 0, items });
      closeModal(); toast("Belanja dicatat · dalam pengiriman"); blStatus = "kirim"; vBelanja();
    }, e.target);
  });
}

/* ================= PESAN CUTTING STIKER ke mitra (hot balon, standing / papan ucapan) =================
   Ucapan, nama, dan pengirim diambil dari pesanan (kartu ucapan / tulisan papan) → format pesan otomatis, tidak mengetik ulang. */
const perluStiker = s => !s.batal_at && (s.jenis === "standing" || (s.items || []).some(i => ["HOT BALON", "STANDING UCAPAN", "STANDING FLOWER", "SEWA STANDING UCAPAN"].includes(i.kategori) || /balon|balloon|standing|papan|acrylic|akrilik/i.test(i.nama)));
const mitraStiker = () => daftarMitra().filter(m => m.hp && /cutting|stiker|sticker/i.test(`${m.kategori} ${m.nama}`));
/** Pecah teks ucapan jadi judul / nama / isi / pengirim. Baris "From:" / "Dari:" (atau sesudahnya) = pengirim. */
function pecahUcapan(teks){
  const L = String(teks || "").replace(/\r/g, "").split("\n").map(x => x.trim());
  let dari = "", isi = [];
  for (let i = 0; i < L.length; i++) {
    const m = L[i].match(/^(from|dari)\s*:?\s*(.*)$/i);
    if (m) { dari = (m[2] || L.slice(i + 1).filter(Boolean).join(" ")).trim(); break; }
    isi.push(L[i]);
  }
  while (isi.length && !isi[isi.length - 1]) isi.pop();
  return { tulisan: isi.join("\n").trim(), dari };
}
/** Dari menu Mitra (mitra cutting stiker): pilih pesanan dulu → ucapan & nama terisi otomatis. */
async function pilihPesananStiker(m){
  const hari = today(), dari = new Date(Date.parse(hari) - 7 * 864e5).toISOString().slice(0, 10);
  const [ps, tr] = await Promise.all([api("GET", "/api/pesanan").catch(() => []), api("GET", `/api/penjualan?dari=${dari}&sampai=${hari}`).catch(() => [])]);
  const peta = new Map(); [...ps, ...tr].forEach(x => { if (perluStiker(x)) peta.set(x.id, x); });
  const L = [...peta.values()].sort((a, b) => (a.ambil_tgl || a.tgl).localeCompare(b.ambil_tgl || b.tgl));
  modal(`<h3>✂️ Pesan stiker ke ${esc(m.nama)}</h3>
    <p class="small muted" style="margin:0">Pilih pesanannya — ucapan, nama & pengirim langsung terisi. Hanya pesanan hot balon & standing / papan ucapan.</p>
    <input type="search" id="ppQ" placeholder="Cari nama pelanggan / nomor order…">
    <div class="list" id="ppL" style="max-height:52vh;overflow:auto"></div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn" id="ppManual" type="button">Pesan manual (tanpa pesanan)</button></div>`, x => {
    const gambar = () => { const q = $("#ppQ", x).value.trim().toLowerCase();
      const C = L.filter(s => !q || `${s.pelanggan} ${s.no} ${s.kartu || ""} ${(s.detail && s.detail.tulisan) || ""}`.toLowerCase().includes(q));
      $("#ppL", x).innerHTML = C.length ? C.map(s => `<div class="li click" data-id="${s.id}"><div class="main"><div class="t">${esc(s.pelanggan)} <span class="code">${esc(s.no)}</span></div>
        <div class="small muted">${esc(s.items.map(i => i.nama).join(", ").slice(0, 70))} · ${s.ambil_tgl ? tglPendek(s.ambil_tgl) + (s.ambil_jam ? " " + s.ambil_jam : "") : tglPendek(s.tgl)}</div>
        <div class="small">${esc(String(s.kartu || (s.detail && s.detail.tulisan) || "— belum ada ucapan —").split("\n").filter(Boolean).slice(0, 2).join(" · ").slice(0, 80))}</div></div></div>`).join("")
        : `<div class="empty">Tidak ada pesanan hot balon / standing ${q ? "yang cocok" : "minggu ini"}.</div>`;
      $$("#ppL .li", x).forEach(r => r.onclick = () => { const s = peta.get(+r.dataset.id); closeModal(); pesanStiker(s, m); });
    };
    $("#ppQ", x).oninput = gambar; gambar();
    $("#ppManual", x).onclick = () => { closeModal(); pesanKeMitraManual(m); };
  });
}
function pesanStiker(s, mitraTujuan){
  const ada = s.detail || {}, untukBalon = (s.items || []).some(i => i.kategori === "HOT BALON" || /balon|balloon/i.test(i.nama));
  const sumber = s.jenis === "standing" ? { tulisan: ada.tulisan || "", dari: ada.dari || "" } : pecahUcapan(s.kartu || s.request || "");
  const ingat = (() => { try { return JSON.parse(localStorage.getItem("rg_stiker_akhir") || "{}"); } catch { return {}; } })();
  const papan = (s.items || []).map(i => i.nama).find(n => /papan|acrylic|akrilik|standing/i.test(n)) || "";
  const ukuranPapan = (ada.rincian || "").match(/(\d+\s*[x×]\s*\d+)/) || papan.match(/(\d+\s*[x×]\s*\d+)/);
  const d = { untuk: untukBalon ? "Hot balon" : papan ? toTitle(papan) : "Standing / papan ucapan",
    ukuran: untukBalon ? (ingat.balon || "d 24 cm") : ukuranPapan ? ukuranPapan[1].replace(/\s*[x×]\s*/, " x ") + " cm" : (ingat.papan || ""),
    warna: ingat.warna || "Hitam", jumlah: 1, judul: "", nama: "", tulisan: sumber.tulisan, dari: sumber.dari,
    tgl: s.ambil_tgl || today(), jam: s.ambil_jam || "", catatan: "" };
  // Baris pertama sering judul ("Happy Graduation"), baris kedua nama penerima — dipisah supaya rapi di pesan
  const bar = d.tulisan.split("\n").filter(Boolean);
  if (bar.length >= 2 && bar[0].length <= 40) { d.judul = bar[0]; if (bar[1].length <= 40) { d.nama = bar[1]; d.tulisan = bar.slice(2).join("\n"); } else d.tulisan = bar.slice(1).join("\n"); }
  const teksPesan = () => {
    const t = B.toko, L = [`*PESAN CUTTING STIKER — ${toTitle(t.nama_toko)}*`, `Untuk: ${d.untuk}`];
    if (d.ukuran) L.push(`Ukuran: ${d.ukuran}`); L.push(`Warna: ${d.warna || "-"}`, `Jumlah: ${d.jumlah || 1}`, "", "*Tulisan:*");
    if (d.judul) L.push(d.judul); if (d.nama) L.push(d.nama); if (d.tulisan) L.push(d.tulisan);
    if (d.dari) L.push("", "From:", d.dari);
    L.push("", `Dibutuhkan: ${tglHari(d.tgl)}${d.jam ? " jam " + d.jam : ""}`, `No. order: ${s.no}`);
    if (d.catatan) L.push(`Catatan: ${d.catatan}`);
    L.push("", "Contoh desain / font menyusul (foto). Terima kasih 🙏");
    return L.join("\n");
  };
  const mitra = mitraTujuan && mitraTujuan.hp ? [mitraTujuan] : mitraStiker();
  modal(`<h3>✂️ Pesan cutting stiker</h3>
    <p class="small muted" style="margin:0">Ucapan & nama diambil dari pesanan ${esc(s.no)} · ${esc(s.pelanggan)}. Ubah bila perlu.</p>
    <div class="row"><label class="f grow">Untuk<input id="ckU" value="${esc(d.untuk)}"></label><label class="f grow">Ukuran<input id="ckZ" value="${esc(d.ukuran)}" placeholder="Mis. d 24 cm / 70 x 60 cm"></label></div>
    <div class="row"><label class="f grow">Warna stiker<input id="ckW" value="${esc(d.warna)}" list="ckWL"><datalist id="ckWL">${["Hitam", "Putih", "Gold", "Silver", "Rose gold", "Pink", "Merah", "Maroon"].map(x => `<option value="${x}">`).join("")}</datalist></label><label class="f" style="width:90px">Jumlah<input id="ckJ" type="number" min="1" value="1" inputmode="numeric"></label></div>
    <label class="f">Judul<input id="ckT" value="${esc(d.judul)}" placeholder="Mis. Happy Graduation"></label>
    <label class="f">Nama (penerima)<input id="ckN" value="${esc(d.nama)}" placeholder="Mis. Suwanti, S.Sos"></label>
    <label class="f">Ucapan<textarea id="ckI" rows="3">${esc(d.tulisan)}</textarea></label>
    <label class="f">From (pengirim)<input id="ckD" value="${esc(d.dari)}" placeholder="Mis. ♥ Lovina ♥"></label>
    <div class="row"><label class="f grow">Dibutuhkan<input id="ckTg" type="date" value="${esc(d.tgl)}"></label><label class="f grow">Jam<input id="ckJm" type="time" value="${esc(d.jam)}"></label></div>
    <label class="f">Catatan<input id="ckC" placeholder="Mis. font sambung seperti contoh"></label>
    <pre class="kr-pesan" id="ckP"></pre>
    ${mitra.length ? `<div class="small muted">Kirim ke mitra cutting stiker:</div><div class="stack" style="gap:6px">${mitra.map((m, i) => `<button class="k-kartu" data-ck="${i}" type="button">${ikonMitra(m.kategori)}<span><b>${esc(m.nama)}</b><small>Kirim WA · ${esc(String(m.hp).replace(/^62/, "0"))}</small></span></button>`).join("")}</div>`
      : `<p class="note small" style="margin:0">Belum ada mitra cutting stiker dengan nomor WA. ${isAdmin() ? "Tambahkan di menu <b>Mitra</b> (kategori Cutting stiker)." : "Minta admin menambahkannya di menu Mitra."}</p>`}
    <div class="actions"><button class="btn" data-close>Tutup</button><button class="btn" id="ckSalin" type="button">Salin pesan</button></div>`, m => {
    const baca = () => { Object.assign(d, { untuk: $("#ckU", m).value.trim(), ukuran: $("#ckZ", m).value.trim(), warna: $("#ckW", m).value.trim(), jumlah: num($("#ckJ", m).value) || 1,
      judul: $("#ckT", m).value.trim(), nama: $("#ckN", m).value.trim(), tulisan: $("#ckI", m).value.trim(), dari: $("#ckD", m).value.trim(), tgl: $("#ckTg", m).value, jam: $("#ckJm", m).value, catatan: $("#ckC", m).value.trim() });
      $("#ckP", m).textContent = teksPesan(); };
    const simpanIngat = () => { try { localStorage.setItem("rg_stiker_akhir", JSON.stringify({ ...ingat, warna: d.warna, [untukBalon ? "balon" : "papan"]: d.ukuran })); } catch {} };
    $$("input, textarea", m).forEach(x => x.oninput = baca); baca();
    $("#ckSalin", m).onclick = () => { baca(); simpanIngat(); salinTeks(teksPesan(), "Pesan cutting stiker disalin"); };
    $$("[data-ck]", m).forEach(b => b.onclick = () => { baca(); if (!d.judul && !d.nama && !d.tulisan) return toast("Isi tulisan stiker dulu"); simpanIngat(); closeModal(); bukaWA(mitra[+b.dataset.ck].hp, teksPesan()); });
  });
}

async function vPesanan(){
  $("#main").innerHTML = `
    <div class="view-head"><h2>Pesanan</h2><span class="sp"></span>
      <div class="seg" id="psS"><button type="button" data-s="aktif" class="${psStatus === "aktif" ? "on" : ""}">Belum diambil</button><button type="button" data-s="selesai" class="${psStatus === "selesai" ? "on" : ""}">Selesai</button></div></div>
    <div id="psList"><div class="empty">Memuat…</div></div>`;
  $$("#psS button").forEach(b => b.onclick = () => { psStatus = b.dataset.s; vPesanan(); });
  const Lsemua = await coba(() => api("GET", `/api/pesanan?status=${psStatus}`)); if (!Lsemua || view !== "pesanan") return;
  // Saring per jenis: dekorasi, penyewaan, hias mahar, parcel, atau pesanan biasa
  const hit = j => Lsemua.filter(s => j === "*" || (j === "" ? !s.jenis : s.jenis === j)).length;
  const L = Lsemua.filter(s => (psJenis === "*" || (psJenis === "" ? !s.jenis : s.jenis === psJenis)) && (!psUnit || unitTrx(s).includes(psUnit)));
  $("#psList").insertAdjacentHTML("beforebegin", saringUnit("psU", Lsemua, psUnit));
  $$("#psU button").forEach(b => b.onclick = () => { psUnit = b.dataset.u; vPesanan(); });
  $("#psList").insertAdjacentHTML("beforebegin", `<div class="jenis-saring" id="psJ">${[["*", "", "Semua"], ["", "📦", "Biasa"], ...Object.entries(JENIS_PS).map(([k, v]) => [k, v.ikon, v.label])]
    .map(([k, ik, l]) => `<button type="button" data-j="${k}" class="${psJenis === k ? "on " + (JENIS_PS[k]?.warna || "") : ""}">${ik} ${l} <b>${hit(k)}</b></button>`).join("")}</div>`);
  $$("#psJ button").forEach(b => b.onclick = () => { psJenis = b.dataset.j; vPesanan(); });
  const sisaTotal = L.reduce((a, s) => a + sisaTagihan(s), 0);
  $("#psList").innerHTML = (psStatus === "aktif" && L.length ? `<div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="l">Pesanan aktif</div><div class="v num">${L.length}</div></div><div class="kpi"><div class="l">Hari ini / terlambat</div><div class="v num">${L.filter(s => s.ambil_tgl <= today()).length}</div></div><div class="kpi"><div class="l">Sisa belum dibayar</div><div class="v num">${rp(sisaTotal)}</div></div></div>` : "")
    + (L.length ? `<div class="list">${L.map(s => { const lb = labelAmbil(s), sisa = sisaTagihan(s); return `<div class="li click" data-id="${s.id}">
      <div class="main"><div class="t">${lencanaJenis(s.jenis)} ${esc(s.pelanggan)} <span class="code">${esc(s.no)}</span></div>
        ${s.jenis ? `<div class="small">${ringkasDetail(s).map(esc).join(" · ")}${s.jenis === "sewa" && s.diambil_at && !s.detail?.kembali_at ? ` <span class="pill ${s.detail?.kembali_tgl && s.detail.kembali_tgl < today() ? "bad" : "warn"}">${s.detail?.kembali_tgl && s.detail.kembali_tgl < today() ? "telat kembali" : "sedang disewa"}</span>` : ""}</div>` : ""}
        <div class="small muted">${JENIS_PS[s.jenis] ? JENIS_PS[s.jenis].ikon + " " : ""}${s.jenis === "dekorasi" ? "Acara" : s.ambil_cara === "antar" ? "Diantar" : "Diambil"} ${tglPendek(s.ambil_tgl)}${s.ambil_jam ? " " + s.ambil_jam : ""} · ${s.items.map(i => esc(i.nama) + (i.qty != 1 ? " ×" + fq(i.qty) : "")).join(", ")}</div>
        ${s.request ? `<div class="small" style="margin-top:2px">📝 ${esc(s.request.length > 120 ? s.request.slice(0, 120) + "…" : s.request)}</div>` : ""}</div>
      <div style="text-align:right"><div class="num" style="font-weight:700">${rp(s.total)}</div>
        ${psStatus === "aktif" ? `<span class="pill ${lb.kelas}">${esc(lb.teks)}</span><div class="small ${sisa ? "" : "muted"}" style="margin-top:4px">${sisa ? `DP ${rp(s.bayar)} · <b style="color:var(--warn)">sisa ${rp(sisa)}</b>` : "Lunas"}</div>` : `<span class="pill ok">Selesai</span><div class="small muted">${esc(s.diambil_at || "")}</div>`}</div></div>`; }).join("")}</div>`
      : `<div class="list"><div class="empty">${psStatus === "aktif" ? "Tidak ada pesanan yang menunggu. Buat pesanan dari Kasir: centang <b>Pesanan</b> di keranjang." : "Belum ada pesanan selesai."}</div></div>`);
  $$("#psList .li").forEach(r => r.onclick = () => { const s = L.find(x => x.id === +r.dataset.id); if (s) detailPesanan(s); });
}
/** Barang sewaan kembali: catat denda (telat / rusak) & jaminan yang dikembalikan. Denda masuk pendapatan sebagai transaksi sendiri. */
function sewaKembali(s, setelah = () => render()){
  const dt = s.detail || {}, telat = dt.kembali_tgl && today() > dt.kembali_tgl ? Math.round((Date.parse(today()) - Date.parse(dt.kembali_tgl)) / 864e5) : 0;
  modal(`<h3>🔑 Barang sewaan kembali</h3>
    <p class="small" style="margin:0">${esc(dt.barang || s.items.map(i => i.nama).join(", "))} · ${esc(s.pelanggan)}<br>Jadwal kembali: <b>${dt.kembali_tgl ? esc(tglID(dt.kembali_tgl)) : "-"}</b>${telat ? ` · <b style="color:var(--bad)">telat ${telat} hari</b>` : " · tepat waktu"}</p>
    <label class="f">Denda telat / rusak (Rp)<input type="number" id="skD" min="0" step="5000" value="0" inputmode="numeric"></label>
    <label class="f">Keterangan denda<input type="text" id="skK" maxlength="120" placeholder="Mis. telat 2 hari, balon pecah 3"></label>
    <p class="small" style="margin:0">Uang jaminan: <b>${rp(dt.jaminan || 0)}</b> · dikembalikan ke pelanggan: <b id="skJ">${rp(dt.jaminan || 0)}</b></p>
    <div class="seg" id="skM" style="display:flex">${B.metode.map(m => `<button type="button" data-m="${m}" class="${m === "Tunai" ? "on" : ""}" style="flex:1">${m}</button>`).join("")}</div>
    <p class="small muted" style="margin:0">Denda dipotong dari jaminan bila cukup, lalu dicatat sebagai transaksi <b>DENDA SEWA</b> (masuk pendapatan).</p>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="skOk" type="button">Simpan</button></div>`, m => {
    let metode = "Tunai";
    $$("#skM button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#skM button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#skD", m).oninput = e => { $("#skJ", m).textContent = rp(Math.max(0, (dt.jaminan || 0) - num(e.target.value))); };
    $("#skOk", m).onclick = e => coba(async () => {
      const denda = Math.max(0, num($("#skD", m).value) || 0), ket = $("#skK", m).value.trim();
      if (denda > 0) await api("POST", "/api/penjualan", { pelanggan: s.pelanggan, hp: s.hp || "0800000000", metode: denda <= (dt.jaminan || 0) ? "Tunai" : metode,
        catatan: `Denda sewa ${s.no}${ket ? " · " + ket : ""}${denda <= (dt.jaminan || 0) ? " · dipotong dari jaminan" : ""}`, items: [{ nama: `DENDA SEWA ${s.no}`, kategori: "ADDITIONAL", harga: denda, qty: 1 }] });
      await api("POST", `/api/penjualan/${s.id}/detail`, { detail: { kembali_at: `${today()} ${jamSekarang()}`, denda: denda || null, denda_ket: ket || null, jaminan_kembali: Math.max(0, (dt.jaminan || 0) - denda) } });
      closeModal(); toast(`Barang kembali dicatat${denda ? ` · denda ${rp(denda)}` : ""}. Jaminan dikembalikan ${rp(Math.max(0, (dt.jaminan || 0) - denda))}`); setelah();
    }, e.target);
  });
}
function detailPesanan(s, setelah = () => render()){
  const sisa = sisaTagihan(s), lb = labelAmbil(s), bu = isianUang(s) > 0;
  const dt = s.detail || {}, sewaJalan = (s.jenis === "sewa" || (s.jenis === "seserahan" && dt.kembali_tgl)) && !dt.kembali_at;
  modal(`<div class="modal-kepala"><h3>${JENIS_PS[s.jenis] ? JENIS_PS[s.jenis].ikon + " " + JENIS_PS[s.jenis].label : "Pesanan"} ${esc(s.pelanggan)}</h3>${tombolTutup()}</div>
    <div class="stack">
      ${s.jenis ? `<div class="pesanan-isi stack" style="gap:4px">${lencanaJenis(s.jenis)}${ringkasDetail(s).map(x => `<div>${esc(x)}</div>`).join("")}${s.jenis === "dekorasi" && dt.insentif && dt.tim?.length ? `<div class="small muted">Insentif ${rp(dt.insentif)} × ${dt.tim.length} orang sudah dicatat</div>` : ""}</div>` : ""}
      <p style="margin:0"><span class="pill ${s.diambil_at ? "ok" : lb.kelas}">${s.diambil_at ? "Selesai" : esc(lb.teks)}</span> <b>${s.ambil_cara === "antar" ? "Diantar" : "Diambil"} ${esc(tglID(s.ambil_tgl))}${s.ambil_jam ? " jam " + esc(s.ambil_jam) : ""}</b></p>
      ${s.request ? `<div class="note" style="margin:0;white-space:pre-wrap">📝 ${esc(s.request)}</div>` : ""}
      ${s.kartu ? `<div class="pesanan-isi stack"><b>💌 Kartu ucapan</b><div style="white-space:pre-wrap">${esc(s.kartu)}</div>${tombolKartu(s.id)}</div>` : ""}
      <p class="small" style="margin:0">${s.items.map(i => esc(i.nama) + " ×" + fq(i.qty)).join("<br>")}</p>
      ${bu ? `<p class="small" style="margin:0">Jasa ${rp(s.total)} + 💵 uang isian ${rp(dt.isian)}</p>` : ""}
      <p style="margin:0">${bu ? "Total tagihan" : "Total"} <b>${rp(tagihanTotal(s))}</b> · Dibayar ${rp(bu ? dibayarGab(s) : s.bayar)} ${sisa ? `· <b style="color:var(--warn)">${bu ? "Kurang" : "Sisa"} ${rp(sisa)}</b>` : `· <span class="pill ok">Lunas</span>`}</p>
      ${s.hp ? `<p class="small muted" style="margin:0">📱 ${esc(samarHp(s.hp))}</p>` : ""}
      ${s.diambil_at ? `<p class="small muted" style="margin:0">Selesai ${esc(s.diambil_at)} oleh ${esc(s.diambil_oleh || "-")}</p>` : ""}
      ${bu && sisa && !s.diambil_at ? `<label class="f">Nominal yang dibayar sekarang<input type="number" id="lsNom" value="${sisa}" min="1" max="${sisa}" step="1000" inputmode="numeric"></label>` : ""}
      ${sisa && !s.diambil_at ? `<div class="seg" id="lsM" style="display:flex">${B.metode.map(m => `<button type="button" data-m="${m}" class="${m === "Tunai" ? "on" : ""}" style="flex:1">${m}</button>`).join("")}</div>` : ""}
    </div>
    <div class="aksi-grid">
      ${tileAksi({ id: "psStruk", warna: "#0f766e", gambar: "struk", label: "Struk" })}
      ${nomorWA(s.hp) && !s.diambil_at ? tileAksi({ id: "psWa", warna: "#15803d", gambar: "wa", label: "WA ingatkan", href: `https://wa.me/${nomorWA(s.hp)}?text=${encodeURIComponent(`Halo ${toTitle(s.pelanggan)}, pesanan Anda di ${toTitle(B.toko.nama_toko)} (${s.no}) ${s.ambil_cara === "antar" ? "akan diantar" : "siap diambil"} ${tglID(s.ambil_tgl)}${s.ambil_jam ? " jam " + s.ambil_jam : ""}.${sisa ? ` Sisa pembayaran ${rp(sisa)}.` : ""} Terima kasih 🌸`)}` }) : ""}
      ${!s.diambil_at ? tileAksi({ id: "psKurir", warna: "#0369a1", gambar: "kurir", label: "Kurir" }) : ""}
      ${perluStiker(s) && !s.diambil_at ? tileAksi({ id: "psStiker", warna: "#7c3aed", gambar: "✂️", label: "Stiker" }) : ""}
      ${s.diambil_at ? tileAksi({ id: "psBuka", warna: "#b45309", gambar: "riwayat", label: "Belum diambil" }) : ""}
    </div>
    <div class="stack" style="gap:8px;margin-top:12px">
      ${sewaJalan && s.diambil_at ? `<button class="btn pri" id="psKembali" type="button" style="width:100%">🔑 ${s.jenis === "seserahan" ? "Box / tray sudah kembali" : "Barang sewaan kembali"}</button>` : ""}
      ${s.diambil_at ? "" : sisa ? `<button class="btn" id="psLunas" type="button" style="width:100%">💵 ${bu ? "Terima pembayaran" : "Lunasi " + rp(sisa)}</button><button class="btn pri" id="psSelesai" type="button" style="width:100%">✅ Lunasi &amp; ${s.ambil_cara === "antar" ? "sudah diantar" : "sudah diambil"}</button>`
        : `<button class="btn pri" id="psSelesai" type="button" style="width:100%">✅ ${s.ambil_cara === "antar" ? "Sudah diantar" : "Sudah diambil"}</button>`}
    </div>`, m => {
    let metode = "Tunai";
    $$("#lsM button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#lsM button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#psStruk", m).onclick = () => lihatStruk(s, () => setelah());
    const pst = $("#psStiker", m); if (pst) pst.onclick = () => pesanStiker(s);
    const pk = $("#psKurir", m); if (pk) pk.onclick = () => { krSaleId = s.id; krData = null; closeModal(); pindah("kurir"); };
    if (s.kartu) pasangTombolKartu(m, s.kartu);
    // Buket uang: bayaran dibagi — jasa dulu (lunasi), sisanya menambah uang isian yang sudah dibayar.
    const lunasi = (nominal = sisa) => bayarSisa(s, nominal, metode);
    const ls = $("#psLunas", m); if (ls) ls.onclick = e => coba(async () => {
      const n = bu ? Math.min(sisa, num($("#lsNom", m).value) || 0) : sisa;
      if (!(n > 0)) throw new Error("Isi nominal yang dibayar");
      await lunasi(n); closeModal(); toast(n >= sisa ? `Lunas (${metode})` : `Diterima ${rp(n)} · kurang ${rp(sisa - n)}`); setelah(); }, e.target);
    const sl = $("#psSelesai", m); if (sl) sl.onclick = e => coba(async () => { if (sisa) await lunasi(); await api("POST", `/api/penjualan/${s.id}/diambil`, {}); closeModal(); toast("Pesanan selesai"); setelah(); }, e.target);
    const bk = $("#psBuka", m); if (bk) bk.onclick = e => coba(async () => { await api("POST", `/api/penjualan/${s.id}/diambil`, { batal: true }); closeModal(); setelah(); }, e.target);
    const kb = $("#psKembali", m); if (kb) kb.onclick = () => sewaKembali(s, setelah);
  });
}
/** Pengingat saat aplikasi dibuka: pesanan terlambat, hari ini, dan besok (sekali per sesi). */
async function pengingatPesanan(){
  try { if (sessionStorage.getItem("rg_pengingat") === today()) return; } catch {}
  let L; try { L = await api("GET", "/api/pesanan?status=aktif"); } catch { return; }
  const dekat = (L || []).filter(s => s.ambil_tgl <= besok());
  try { sessionStorage.setItem("rg_pengingat", today()); } catch {}
  if (!dekat.length || $("#modalRoot .modal")) return;
  modal(`<h3>🔔 Pengingat pesanan</h3>
    <p class="small muted" style="margin:0">${dekat.length} pesanan perlu disiapkan (terlambat, hari ini, dan besok).</p>
    <div class="list" style="max-height:55vh;overflow:auto">${dekat.map(s => { const lb = labelAmbil(s), sisa = sisaTagihan(s); return `<div class="li">
      <div class="main"><div class="t">${esc(s.pelanggan)} <span class="pill ${lb.kelas}">${esc(lb.teks)}${s.ambil_jam ? " " + esc(s.ambil_jam) : ""}</span></div>
        <div class="small muted">${s.ambil_cara === "antar" ? "Diantar" : "Diambil"} · ${s.items.map(i => esc(i.nama)).join(", ")}</div>
        ${s.request ? `<div class="small">📝 ${esc(s.request.length > 90 ? s.request.slice(0, 90) + "…" : s.request)}</div>` : ""}</div>
      <div style="text-align:right" class="small">${sisa ? `DP ${rp(s.bayar)}<br><b style="color:var(--warn)">sisa ${rp(sisa)}</b>` : `<span class="pill ok">Lunas</span>`}</div></div>`; }).join("")}</div>
    <div class="actions"><button class="btn" data-close>Tutup</button><button class="btn pri" id="pgBuka" type="button">Buka daftar pesanan</button></div>`, m => {
    $("#pgBuka", m).onclick = () => { closeModal(); psStatus = "aktif"; pindah("pesanan"); };
  });
}

/* ================= ABSENSI (mesin sidik jari) ================= */
let aDari = "", aSampai = "";
async function vAbsen(){
  if (!aDari) aDari = aSampai = today();
  $("#main").innerHTML = `
    <div class="view-head"><h2>Absensi</h2><span class="sp"></span>
      <input type="date" id="aD" value="${aDari}" style="width:auto" aria-label="Dari"><span class="muted">s/d</span><input type="date" id="aS" value="${aSampai}" style="width:auto" aria-label="Sampai">
      <button class="btn sm" id="aHari" type="button">Hari ini</button><button class="btn sm" id="aBulan" type="button">Bulan ini</button></div>
    <div id="aIsi"><div class="empty">Memuat…</div></div>`;
  $("#aD").onchange = e => { aDari = e.target.value; if (aSampai < aDari) aSampai = aDari; vAbsen(); };
  $("#aS").onchange = e => { aSampai = e.target.value; if (aSampai < aDari) aDari = aSampai; vAbsen(); };
  $("#aHari").onclick = () => { aDari = aSampai = today(); vAbsen(); };
  $("#aBulan").onclick = () => { aDari = today().slice(0, 8) + "01"; aSampai = today(); vAbsen(); };
  const R = await coba(() => api("GET", `/api/absen?dari=${aDari}&sampai=${aSampai}`));
  if (!R || view !== "absen") { if (view === "absen" && !R) $("#aIsi").innerHTML = `<div class="empty">Data absensi belum bisa dimuat${LOKAL ? " (perangkat ini mengambilnya dari server pusat, butuh internet)" : ""}.</div>`; return; }
  const satuHari = aDari === aSampai;
  $("#aIsi").innerHTML = `
    ${satuHari ? `<div class="note" style="margin:0 0 12px"><b>${esc(R.hari || "")}</b>: ${R.jam_khusus ? `toko buka <b>${esc(R.jam_khusus.buka)}–${esc(R.jam_khusus.tutup)}</b> (jam kerja semua karyawan hari ini)` : `jam toko biasa ${esc(R.jam_buka || "")}–${esc(R.jam_tutup || "")}, shift biasa`}${(R.libur || []).length ? ` · 🏖️ Libur: <b>${R.libur.map(x => esc(x.nama)).join(", ")}</b>` : ""}</div>` : ""}
    <p class="small muted" style="margin:0 0 12px">${(R.shifts || []).map(x => `${esc(x.nama)} ${esc(x.masuk)}–${esc(x.pulang)}`).join(" · ")}${Object.entries(R.jam_hari || {}).map(([h, x]) => ` · ${["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][+h]} ${esc(x.buka)}–${esc(x.tutup)}`).join("")}. Masuk = absen masuk pertama, pulang = absen pulang terakhir. Datang sebelum jam masuk shift & pulang setelah jam pulang shift dihitung <b>lembur</b>${R.lembur_bulat > 1 ? ` (dibulatkan per ${R.lembur_bulat} menit)` : ""}.</p>
    ${R.takDikenal.length ? `<p class="note" style="margin:0 0 12px">Ada scan dari PIN mesin yang belum dihubungkan ke karyawan: <b>${R.takDikenal.map(t => esc(t.pin) + " (" + t.jumlah + "×)").join(", ")}</b>. Hubungkan di Pengaturan → Absensi sidik jari.</p>` : ""}
    ${(R.keterangan || []).length ? `<section class="panel" style="margin-bottom:12px"><h3 style="font-size:16px;margin:0 0 8px">📝 Keterangan karyawan</h3><div class="list">${R.keterangan.map(k => `<div class="li"><div class="main">
        <div class="t">${esc(k.nama)} · ${esc(JENIS_KET[k.jenis] || k.jenis)}${k.jam ? ` <span class="small">(${esc(k.arah)} ${esc(k.jam)})</span>` : ""} <span class="pill ${k.status === "diterima" ? "ok" : k.status === "ditolak" ? "bad" : "warn"}">${esc(k.status)}</span></div>
        <div class="small">${esc(k.alasan)}</div><div class="small muted">${esc(tglID(k.tgl))} · diajukan ${esc(k.oleh)}${k.putus_oleh ? " · diputus " + esc(k.putus_oleh) : ""}</div></div>
        ${k.status === "menunggu" ? `<div class="row" style="gap:6px"><button class="btn sm pri" data-kput="${k.id}" data-v="diterima" type="button">Terima</button><button class="btn sm ghost" data-kput="${k.id}" data-v="ditolak" type="button">Tolak</button></div>`
          : `<button class="btn sm ghost" data-kput="${k.id}" data-v="menunggu" type="button">Ubah</button>`}</div>`).join("")}</div></section>` : ""}
    ${!satuHari ? `<section class="panel" style="margin-bottom:12px"><h3 style="font-size:16px;margin:0 0 8px">Ringkasan ${esc(tglID(aDari))} – ${esc(tglID(aSampai))}</h3>
      ${R.ringkas.length ? `<div class="list">${R.ringkas.map(r => `<div class="li"><div class="main"><div class="t">${esc(r.nama)}</div><div class="small muted">${r.tanpaPulang ? r.tanpaPulang + " hari tanpa absen pulang" : "Lengkap"}${r.lembur ? ` · lembur <b>${jamMenit(r.lembur)}</b>${r.lembur_rp ? " = " + rp(r.lembur_rp) : ""}` : ""}</div></div>
        <div style="text-align:right"><div class="num" style="font-weight:700">${r.hadir} hari</div>${r.terlambat ? `<span class="pill warn">${r.terlambat}× terlambat</span>` : `<span class="pill ok">tepat waktu</span>`}${r.masukLibur ? ` <span class="pill">${r.masukLibur}× masuk hari libur</span>` : ""}</div></div>`).join("")}</div>` : `<div class="empty">Belum ada data.</div>`}</section>` : ""}
    <div class="row" style="margin-bottom:8px"><h3 style="font-size:16px;margin:0;flex:1">${satuHari ? "Kehadiran " + esc(tglID(aDari)) : "Per hari"}</h3>
      ${LOKAL && B.me ? "" : `<button class="btn sm" id="aManual" type="button">+ Absen oleh admin</button>`}<button class="btn sm" id="aCsv" type="button">Unduh CSV</button></div>
    ${R.harian.length ? `<div class="list">${R.harian.map(h => `<div class="li click" data-k="${h.tgl}|${h.user_id}">
      <div class="main"><div class="t">${esc(h.nama)}${satuHari ? "" : ` <span class="small muted">${tglPendek(h.tgl)}</span>`}</div>
        <div class="small muted">${esc(h.shift || "")}${h.shift ? " · " : ""}${h.scan.length} scan${h.scan.some(x => x.sumber === "pin") ? " · 📷 selfie" : ""}${h.scan.some(x => x.wajah_ok === 0) ? ` · <b style="color:var(--bad)">⚠️ wajah tidak cocok</b>` : ""}${h.scan.some(x => x.sumber === "manual") ? " · ada manual" : ""}${h.hari_libur ? ` · <b style="color:var(--warn)">masuk di hari libur</b>` : ""}</div></div>
      <div style="text-align:right"><div class="num" style="font-weight:700">${h.masuk} – ${h.pulang || "…"}</div>
        ${h.terlambat ? `<span class="pill warn">terlambat</span>` : `<span class="pill ok">tepat</span>`}${h.pulangCepat ? ` <span class="pill mut">pulang cepat</span>` : ""}${h.lembur ? ` <span class="pill">lembur ${jamMenit(h.lembur)}</span>` : ""}</div></div>`).join("")}</div>`
      : `<div class="list"><div class="empty">Belum ada scan pada ${satuHari ? "tanggal" : "periode"} ini.</div></div>`}`;
  $("#aCsv").onclick = () => unduhCSV(`absensi-${aDari}_${aSampai}.csv`, [["Tanggal", "Nama", "Shift", "Masuk", "Pulang", "Jumlah scan", "Terlambat", "Pulang cepat", "Lembur (menit)"],
    ...R.harian.slice().reverse().map(h => [h.tgl, h.nama, h.shift || "", h.masuk, h.pulang, h.scan.length, h.terlambat ? "YA" : "", h.pulangCepat ? "YA" : "", h.lembur || 0])]);
  const man = $("#aManual"); if (man) man.onclick = () => absenManual();
  $$("[data-kput]").forEach(b => b.onclick = () => coba(async () => { await api("POST", `/api/absen/keterangan/${b.dataset.kput}/putus`, { status: b.dataset.v });
    toast(b.dataset.v === "diterima" ? "Keterangan diterima" : b.dataset.v === "ditolak" ? "Keterangan ditolak" : "Dikembalikan ke menunggu"); vAbsen(); }, b));
  $$("#aIsi .li.click").forEach(el => el.onclick = () => {
    const h = R.harian.find(x => `${x.tgl}|${x.user_id}` === el.dataset.k); if (!h) return;
    modal(`<h3>${esc(h.nama)} · ${esc(tglID(h.tgl))}</h3>
      <p class="small muted" style="margin:0">${esc(h.shift || "")} ${esc(h.shift_masuk || "")}–${esc(h.shift_pulang || "")}${h.lembur ? ` · lembur <b>${jamMenit(h.lembur)}</b> (datang awal ${h.lembur_awal} mnt, pulang lewat ${h.lembur_akhir} mnt)` : ""}</p>
      <div class="list">${h.scan.map(x => `<div class="li"><div class="main"><div class="t num">${x.jam}${x.jenis ? ` <span class="pill ${x.jenis === "masuk" ? "ok" : "mut"}">${x.jenis}</span>` : ""}</div><div class="small muted">${x.sumber === "manual" ? "Manual oleh " + esc(x.oleh) + (x.ket ? " · " + esc(x.ket) : "") : x.sumber === "pin" ? `PIN + selfie di ${esc(x.perangkat || "perangkat kasir")}${x.jarak != null ? ` · ±${Math.round(x.jarak)} m dari toko` : ""}${x.wajah_ok === 1 ? ` · <b style="color:var(--ok)">😊 wajah cocok</b>` : x.wajah_ok === 0 ? ` · <b style="color:var(--bad)">⚠️ wajah tidak cocok</b>` : ""}` : "Mesin sidik jari"}</div></div>
        ${x.foto ? `<button class="btn sm" data-foto="${x.id}" type="button">📷 Foto</button>` : ""}${LOKAL ? "" : `<button class="btn sm danger" data-hapus="${x.id}" type="button">Hapus</button>`}</div>`).join("")}</div>
      <div class="actions"><button class="btn" data-close>Tutup</button></div>`, m => {
      m.querySelectorAll("[data-foto]").forEach(b => b.onclick = () => coba(async () => {
        const f = await api("GET", `/api/absen/${b.dataset.foto}/foto`);
        modal(`<h3>Foto absen ${esc(h.nama)}</h3><img src="${f.foto}" alt="Foto selfie absen" style="width:100%;border-radius:10px"><div class="actions"><button class="btn" data-close>Tutup</button></div>`);
      }, b));
      m.querySelectorAll("[data-hapus]").forEach(b => b.onclick = () => konfirmasi("Hapus scan ini?", "Scan dihapus dari rekap absensi.", "Hapus", () => coba(async () => { await api("DELETE", `/api/absen/${b.dataset.hapus}`); toast("Scan dihapus"); vAbsen(); })));
    });
  });
}
function absenManual(){
  let jenis = new Date().getHours() < 13 ? "masuk" : "pulang";
  modal(`<h3>Absen oleh admin</h3><p class="small muted" style="margin:0">Untuk karyawan yang tidak bisa absen sendiri (mis. HP/mesin bermasalah). Jam absen otomatis <b>jam sekarang</b> dan tidak bisa diubah.</p>
    <div class="stack">
      <div class="seg" id="amJ" style="display:flex"><button type="button" data-j="masuk" style="flex:1" class="${jenis === "masuk" ? "on" : ""}">Masuk</button><button type="button" data-j="pulang" style="flex:1" class="${jenis === "pulang" ? "on" : ""}">Pulang</button></div>
      <label class="f">Karyawan<select id="amU">${B.staf.map(s => `<option value="${s.id}">${esc(s.nama)}</option>`).join("")}</select></label>
      <label class="f">Keterangan<input type="text" id="amK" placeholder="Contoh: HP mati"></label>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="amOk" type="button">Absen sekarang</button></div>`, m => {
    $$("#amJ button", m).forEach(b => b.onclick = () => { jenis = b.dataset.j; $$("#amJ button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#amOk", m).onclick = e => coba(async () => { const r = await api("POST", "/api/absen/manual", { user_id: +$("#amU", m).value, jenis, ket: $("#amK", m).value }); closeModal(); toast(`Absen ${r.jenis} jam ${r.jam} disimpan`); aDari = aSampai = r.tgl; vAbsen(); }, e.target);
  });
}

/** Pengaturan: aktifkan absensi, alamat untuk mesin, jam kerja, dan PIN mesin tiap karyawan. */
async function aturAbsen(){
  const el = $("#aAbsen"); if (!el) return;
  if (LOKAL && cabangAktifDiSini()) {
    // Perangkat kasir: status absen di perangkat ini & tombol ambil lokasi toko
    const K = await api("GET", "/api/absen/kiosk").catch(() => null); if (!$("#aAbsen")) return;
    el.innerHTML = `<h3 style="font-size:17px">Absensi</h3>
      <p class="small" style="margin:0">Absen PIN + selfie di perangkat ini: ${K && K.boleh ? `<b style="color:var(--ok)">siap dipakai</b> (tombol <b>Masuk</b> / <b>Pulang</b> di atas & di layar masuk)` : `<b>belum bisa</b> — ${esc(K ? K.alasan : "status tidak terbaca")}`}.</p>
      <p class="small muted" style="margin:0">Aktifkan absen, atur shift & lembur, dan izinkan perangkat ini dari server (browser) → Pengaturan. Lokasi toko bisa diambil dari perangkat ini saat berada di toko:</p>
      <button class="btn" id="abLokasiIni" type="button">📍 Pakai lokasi perangkat ini sebagai lokasi toko</button>`;
    $("#abLokasiIni").onclick = e => coba(async () => {
      toast("Membaca lokasi…");
      const p = await ambilLokasi();
      if (p.akurasi > 100) toast(`Akurasi lokasi ±${Math.round(p.akurasi)} m. Sebaiknya coba lagi di dekat pintu/jendela.`);
      await api("POST", "/api/absen/lokasi-toko", { lat: p.lat, lng: p.lng });
      await api("POST", "/api/cabang/sinkron").catch(() => {});
      toast(`Lokasi toko disimpan (±${Math.round(p.akurasi)} m)`); aturAbsen();
    }, e.target);
    return;
  }
  const A = await coba(() => api("GET", "/api/absen/pengaturan")); if (!A || !$("#aAbsen")) return;
  const alamatPenuh = A.alamat ? location.origin + A.alamat : "";
  const koordinat = A.lat && A.lng ? `${A.lat}, ${A.lng}` : "";
  el.innerHTML = `<h3 style="font-size:17px">Absensi karyawan</h3>
    <p class="small muted" style="margin:0">Jam shift & lembur diatur di bagian <b>⏱️ Jam kerja, lembur & insentif lain</b>. Jam absen selalu jam saat karyawan absen (tidak bisa diisi manual).</p>

    <hr class="sep"><h4 style="margin:4px 0 0">📷 Absen PIN + foto selfie di perangkat kasir</h4>
    <p class="small muted" style="margin:0">Hemat memori: <b>foto selfie absen dihapus otomatis tanggal ${(+B.toko.periode_mulai || 15) + 1}</b> setiap bulan (sehari setelah gajian) untuk periode yang sudah digaji. Jam absen & rekapnya tetap tersimpan.</p>
    <p class="small muted" style="margin:0">Karyawan absen di iMin kasir: pilih nama, ketik PIN, ambil foto selfie. Hanya bisa dari perangkat yang diizinkan, dan hanya bila perangkat berada di lokasi toko.</p>
    <label class="row"><input type="checkbox" id="abPinAktif" ${A.pin_aktif ? "checked" : ""}> <b>Aktifkan absen PIN + selfie</b></label>
    <button class="btn" id="abWajah" type="button">😊 Daftar wajah karyawan (AI pengenal wajah)</button>
    <label class="f">Koordinat lokasi toko (lintang, bujur)<input type="text" id="abKoord" value="${esc(koordinat)}" placeholder="-6.3274, 108.3247" inputmode="decimal"></label>
    <p class="small muted" style="margin:0">Cara termudah: di iMin (saat di toko) buka Pengaturan → Absensi → <b>Pakai lokasi perangkat ini</b>. Atau <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(B.toko.alamat || "")}" target="_blank" rel="noopener">buka alamat toko di Google Maps</a>, tekan lama titik toko, salin angka koordinatnya, lalu tempel di sini.</p>
    <button class="btn" id="abLokasiSaya" type="button">📍 Pakai lokasi saya sekarang</button>
    <p class="small muted" style="margin:0" id="abLokasiInfo">Tekan saat sedang berada <b>di dalam toko</b>, lalu tekan <b>Simpan pengaturan absen</b>.</p>
    <div class="f"><span>Lokasi absen lain (mis. toko kedua) — absen boleh di salah satu lokasi</span><div id="abLain" class="stack" style="gap:6px"></div>
      <button class="btn sm" id="abLainTambah" type="button" style="align-self:flex-start">+ Tambah lokasi</button></div>
    <label class="f">Radius (meter dari titik toko)<input type="number" id="abRadius" value="${A.radius}" min="20" max="2000" step="10"></label>
    <h4 style="margin:8px 0 0">📱 Perangkat yang boleh dipakai absen</h4>
    <div id="abPerangkat" class="stack"><p class="small muted" style="margin:0">Memuat daftar perangkat…</p></div>
    <button class="btn pri" id="abSimpanUmum" type="button">Simpan pengaturan absen</button>

    <hr class="sep"><h4 style="margin:4px 0 0">📱 Absen dari HP ini (mis. iPhone)</h4>
    <div id="abHp" class="stack"><div class="empty small">Memeriksa…</div></div>

    <hr class="sep"><h4 style="margin:4px 0 0">🖐️ Mesin sidik jari (Fingerspot)</h4>
    <p class="small muted" style="margin:0">Untuk mesin absen <b>Fingerspot Revo</b> yang tersambung WiFi ke layanan <b>developer.fingerspot.io</b>. Setiap scan dikirim otomatis ke ${LOKAL ? "aplikasi ini" : "server ini"} dan tampil di menu <b>Absensi</b>.</p>
    <label class="row"><input type="checkbox" id="abAktif" ${A.aktif ? "checked" : ""}> <b>Aktifkan mesin sidik jari</b></label>
    ${A.aktif ? `
      ${LOKAL ? `<p class="note" style="margin:0">Mesin absen mengirim data lewat internet, jadi alamat penerimanya harus server online. Sambungkan perangkat ini ke server pusat, lalu aktifkan di server.</p>` : `
      <label class="f">Alamat webhook (tempel di developer.fingerspot.io)<input type="text" id="abUrl" value="${esc(alamatPenuh)}" readonly></label>
      <div class="row"><button class="btn sm" id="abSalin" type="button">Salin alamat</button><button class="btn sm" id="abUji" type="button">Uji alamat</button><button class="btn sm ghost" id="abBaru" type="button">Buat alamat baru</button></div>
      <p class="small ${A.terakhir ? "" : "muted"}" style="margin:0">${A.terakhir ? `Data terakhir diterima: <b>${esc(waktuLokal(A.terakhir.waktu))}</b> (${esc(A.terakhir.jenis)}${A.terakhir.baru ? ", " + A.terakhir.baru + " scan baru" : ""})` : "Belum ada data dari mesin."}</p>`}
      <label class="f">Cloud ID mesin (opsional, untuk menolak mesin lain)<input type="text" id="abMesin" value="${esc(A.mesin)}" placeholder="Lihat di aplikasi/akun Fingerspot"></label>
      <p class="small" style="margin:0"><b>PIN mesin tiap karyawan</b> — isi dengan nomor ID karyawan saat mendaftarkan sidik jarinya di mesin.</p>
      <div class="stack" id="abPin">${A.karyawan.filter(k => k.aktif).map(k => `<div class="row" style="align-items:center"><span style="flex:1">${esc(k.nama)} <span class="small muted">${k.peran}</span></span><input type="text" inputmode="numeric" data-uid="${k.id}" value="${esc(k.pin_absen || "")}" placeholder="PIN" style="width:110px"></div>`).join("")}</div>
      <button class="btn pri" id="abSimpan" type="button">Simpan pengaturan mesin</button>
      <details><summary class="small"><b>Cara menyambungkan mesin</b></summary><ol class="small" style="margin:8px 0 0;padding-left:20px">
        <li>Pasang mesin Fingerspot Revo, sambungkan ke WiFi toko, dan daftarkan ke akun <b>Fingerspot.io</b> (ikuti buku panduan mesin).</li>
        <li>Daftarkan sidik jari tiap karyawan di mesin. Catat nomor ID (PIN) masing-masing, lalu isi di kolom PIN di atas.</li>
        <li>Masuk ke <b>developer.fingerspot.io</b>, pilih mesin, lalu isi <b>Webhook URL</b> dengan alamat di atas.</li>
        <li>Coba scan satu jari, lalu buka menu <b>Absensi</b>: scan harus muncul dalam beberapa detik.</li></ol></details>` : ""}`;
  hpAbsenPengaturan();
  $("#abLokasiSaya").onclick = e => coba(async () => {
    toast("Membaca lokasi…");
    const p = await ambilLokasi();
    $("#abKoord").value = `${p.lat.toFixed(7)}, ${p.lng.toFixed(7)}`;
    $("#abLokasiInfo").innerHTML = `Lokasi terbaca: <b>${p.lat.toFixed(7)}, ${p.lng.toFixed(7)}</b> (akurasi ±${Math.round(p.akurasi)} m)${p.akurasi > 100 ? " — kurang akurat, coba lagi di dekat pintu/jendela" : ""}. <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener">Cek di peta</a>, lalu tekan <b>Simpan pengaturan absen</b>.`;
  }, e.target);
  const bw = $("#abWajah"); if (bw) bw.onclick = daftarWajah;
  perangkatAbsen();
  let lain = (A.lokasi_lain || []).map(x => ({ nama: x.nama, koord: `${x.lat}, ${x.lng}` }));
  const gambarLain = () => {
    $("#abLain").innerHTML = lain.map((x, i) => `<div class="row" style="align-items:flex-end;gap:6px;flex-wrap:wrap"><label class="f" style="width:130px">Nama<input type="text" data-ln="${i}" data-f="nama" value="${esc(x.nama || "")}" placeholder="Toko 2" maxlength="40"></label>
      <label class="f grow">Koordinat<input type="text" data-ln="${i}" data-f="koord" value="${esc(x.koord || "")}" placeholder="-6.3274, 108.3247" inputmode="decimal"></label>
      <button class="btn sm" data-lsaya="${i}" type="button" title="Pakai lokasi saya">📍</button><button class="btn sm ghost" data-lhapus="${i}" type="button" aria-label="Hapus">✕</button></div>`).join("") || `<p class="small muted" style="margin:0">Belum ada lokasi lain.</p>`;
    $$("#abLain [data-ln]").forEach(x => x.oninput = () => { lain[+x.dataset.ln][x.dataset.f] = x.value; });
    $$("#abLain [data-lhapus]").forEach(b => b.onclick = () => { lain.splice(+b.dataset.lhapus, 1); gambarLain(); });
    $$("#abLain [data-lsaya]").forEach(b => b.onclick = e => coba(async () => { toast("Membaca lokasi…"); const p = await ambilLokasi(); lain[+b.dataset.lsaya].koord = `${p.lat.toFixed(7)}, ${p.lng.toFixed(7)}`; gambarLain(); toast(`Lokasi terbaca (±${Math.round(p.akurasi)} m)`); }, e.target));
  };
  gambarLain();
  $("#abLainTambah").onclick = () => { if (lain.length >= 5) return toast("Maksimal 6 lokasi"); lain.push({ nama: `Toko ${lain.length + 2}`, koord: "" }); gambarLain(); };
  $("#abSimpanUmum").onclick = e => coba(async () => {
    const k = $("#abKoord").value.trim(), m = k.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (k && !m) throw new Error("Format koordinat: lintang, bujur — contoh -6.3274, 108.3247");
    const lokasi_lain = lain.filter(x => String(x.koord || "").trim()).map(x => { const mm = String(x.koord).match(/^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (!mm) throw new Error(`Format koordinat ${x.nama || "lokasi lain"}: lintang, bujur — contoh -6.3274, 108.3247`); return { nama: x.nama, lat: mm[1], lng: mm[2] }; });
    await api("PUT", "/api/absen/pengaturan", { pin_aktif: $("#abPinAktif").checked,
      radius: $("#abRadius").value, lat: m ? m[1] : "", lng: m ? m[2] : "", lokasi_lain });
    await muatUlang(); renderNav(); toast("Pengaturan absen disimpan"); aturAbsen();
  }, e.target);
  $("#abAktif").onchange = e => coba(async () => { await api("PUT", "/api/absen/pengaturan", { aktif: e.target.checked }); await muatUlang(); renderNav(); toast(e.target.checked ? "Mesin sidik jari diaktifkan" : "Mesin sidik jari dimatikan"); aturAbsen(); });
  if (!A.aktif) return;
  const salin = $("#abSalin"); if (salin) salin.onclick = () => salinTeks($("#abUrl").value, "Alamat disalin");
  const uji = $("#abUji"); if (uji) uji.onclick = e => coba(async () => {
    const r = await fetch(A.alamat, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "uji", cloud_id: A.mesin || "" }) });
    toast(r.ok ? "Alamat berfungsi: siap menerima data dari mesin" : "Alamat tidak berfungsi (HTTP " + r.status + ")"); aturAbsen();
  }, e.target);
  const baru = $("#abBaru"); if (baru) baru.onclick = () => konfirmasi("Buat alamat baru?", "Alamat lama berhenti berfungsi. Alamat baru harus ditempel lagi di developer.fingerspot.io.", "Buat baru", () => coba(async () => { await api("PUT", "/api/absen/pengaturan", { kunciBaru: true }); aturAbsen(); }));
  $("#abSimpan").onclick = e => coba(async () => {
    await api("PUT", "/api/absen/pengaturan", { mesin: $("#abMesin").value,
      pin: $$("#abPin input").map(i => ({ user_id: +i.dataset.uid, pin: i.value.trim() })) });
    await muatUlang(); toast("Pengaturan mesin disimpan"); aturAbsen();
  }, e.target);
}

/* ---------- Notifikasi HP admin: transaksi & pesanan baru (Web Push) ---------- */
const bisaNotif = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const b64uKeBytes = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function langgananIni(){
  if (!bisaNotif()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/").catch(() => null);
  return reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
}
async function aturNotif(){
  const el = $("#aNotif"); if (!el || LOKAL) return;
  const ios = apakahIOS(), sub = await langgananIni();
  const daftar = await api("GET", "/api/notif/langganan").catch(() => []); if (!$("#aNotif")) return;
  const aktif = !!(sub && Notification.permission === "granted");
  const ini = sub ? sub.endpoint.slice(-24) : "";
  el.innerHTML = `<h3 style="font-size:17px">🔔 Notifikasi HP admin</h3>
    <p class="small muted" style="margin:0">Muncul langsung di HP setiap ada <b>transaksi baru</b>, <b>pesanan baru</b> (dari kasir web, iMin, maupun Samsung), dan <b>absensi karyawan</b> (masuk / pulang, terlambat / lembur) — walau aplikasi sedang ditutup. Hanya untuk akun admin.</p>
    ${!bisaNotif() ? (ios && !navigator.standalone
        ? `<p class="note small" style="margin:0"><b>iPhone:</b> notifikasi hanya bisa dari ikon di Layar Utama. Di Safari tekan <b>Bagikan → Tambah ke Layar Utama</b>, buka dari ikon itu, masuk sebagai admin, lalu kembali ke sini.</p>`
        : `<p class="note small" style="margin:0">Browser ini belum mendukung notifikasi. Pakai Chrome (Android/komputer) atau iPhone dari ikon Layar Utama (iOS 16.4 ke atas).</p>`)
      : Notification.permission === "denied" ? `<p class="note small" style="margin:0">Notifikasi <b>diblokir</b> untuk situs ini. Buka pengaturan ${ios ? "iPhone → Notifikasi → Rich Gallery" : "browser (ikon gembok di alamat situs) → Notifikasi"} → Izinkan, lalu muat ulang.</p>`
      : aktif ? `<p class="small" style="margin:0">HP ini: <b style="color:var(--ok)">notifikasi aktif ✅</b></p>
          <div class="row"><button class="btn" id="ntUji" type="button">Kirim notifikasi uji</button><button class="btn ghost" id="ntMati" type="button">Matikan di HP ini</button></div>`
      : `<button class="btn pri big" id="ntAktif" type="button">🔔 Aktifkan notifikasi di HP ini</button>`}
    ${daftar.length ? `<hr class="sep"><p class="small" style="margin:0"><b>HP yang menerima notifikasi</b></p>
      ${daftar.map(d => `<div class="row" style="align-items:center"><span style="flex:1" class="small"><b>${esc(d.nama)}</b>${d.kunci === ini ? ' <span class="pill ok">HP ini</span>' : ""}<br><span class="muted">${d.terakhir ? "Terakhir terkirim " + esc(waktuLokal(d.terakhir.replace(" ", "T") + "Z")) : "Belum pernah terkirim"}${d.galat ? ` · <span style="color:var(--bad)">${esc(d.galat)}</span>` : ""}</span></span><button class="btn sm ghost" data-ntHapus="${d.id}" type="button">Hapus</button></div>`).join("")}` : ""}`;
  const a = $("#ntAktif"); if (a) a.onclick = e => coba(async () => {
    const izin = await Notification.requestPermission(); // harus langsung dari tekan tombol (aturan iPhone)
    if (izin !== "granted") throw new Error("Izin notifikasi tidak diberikan. Tekan Izinkan saat diminta.");
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    const { publik } = await api("GET", "/api/notif/kunci");
    let sb = await reg.pushManager.getSubscription();
    if (!sb) sb = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uKeBytes(publik) });
    await api("POST", "/api/notif/langganan", { endpoint: sb.endpoint, nama: `${ios ? "iPhone" : /Android/i.test(navigator.userAgent) ? "HP Android" : "Komputer"} · ${B.me.nama}` });
    await api("POST", "/api/notif/uji").catch(() => {});
    toast("Notifikasi aktif. Notifikasi uji dikirim ke HP ini."); aturNotif();
  }, e.target);
  const u = $("#ntUji"); if (u) u.onclick = e => coba(async () => {
    const r = await api("POST", "/api/notif/uji");
    toast(r.galat && r.galat.length ? "Ada HP yang gagal: " + r.galat.map(g => g.nama).join(", ") : `Notifikasi uji dikirim ke ${r.hp} HP`); setTimeout(aturNotif, 1500);
  }, e.target);
  const m = $("#ntMati"); if (m) m.onclick = e => coba(async () => {
    const sb = await langgananIni();
    if (sb) { await api("DELETE", "/api/notif/langganan", { endpoint: sb.endpoint }); await sb.unsubscribe().catch(() => {}); }
    toast("Notifikasi dimatikan di HP ini"); aturNotif();
  }, e.target);
  $$("[data-ntHapus]", el).forEach(b => b.onclick = () => coba(async () => { await api("DELETE", "/api/notif/langganan", { id: +b.dataset.nthapus }); aturNotif(); }, b));
}

/** Admin: daftarkan HP / komputer (browser) yang sedang dipakai sebagai tempat absen. */
function daftarHpAbsen(){
  const ios = apakahIOS();
  modal(`<h3>Daftarkan HP ini untuk absen</h3>
    <label class="f">Nama HP<input type="text" id="hpN" maxlength="40" value="${ios ? "iPhone admin" : "HP admin"}"></label>
    <p class="small muted" style="margin:0">Setelah ini izinkan <b>Kamera</b> dan <b>Lokasi</b> saat diminta. Bisa dicabut kapan saja di Pengaturan → Server pusat → Perangkat.</p>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="hpOk" type="button">Daftarkan</button></div>`, m => {
    $("#hpOk", m).onclick = e => coba(async () => {
      const r = await api("POST", "/api/absen/daftar-hp", { nama: $("#hpN", m).value });
      try { localStorage.setItem("rg_hp_absen", r.token); } catch { throw new Error("HP ini tidak bisa menyimpan data (mode privat?)"); }
      closeModal(); await cekKiosk(); shell(); render(); toast("HP ini sekarang bisa dipakai absen. Tombol 🕘 Absen ada di atas.");
    }, e.target);
  });
}
/** Pengaturan "absen dari HP ini" (browser di server): daftarkan / lepas HP yang sedang dipakai. */
async function hpAbsenPengaturan(){
  const el = $("#abHp"); if (!el) return;
  if (LOKAL) { el.innerHTML = `<p class="small muted" style="margin:0">Untuk HP seperti iPhone: buka ${esc(SERVER_TOKO)} di HP itu, masuk sebagai admin, lalu daftarkan dari Pengaturan → Absensi.</p>`; return; }
  const K = await cekKiosk(); if (!$("#abHp")) return;
  const terdaftar = !!(tokenHpAbsen() && K && K.hp);
  const ios = apakahIOS();
  el.innerHTML = terdaftar
    ? `<p class="small" style="margin:0">HP ini terdaftar sebagai tempat absen: <b>${esc(K.hp)}</b> — ${K.boleh ? `<b style="color:var(--ok)">siap dipakai</b>. Tombol <b>🕘 Absen</b> ada di atas dan di layar masuk.` : `<b>belum bisa</b>: ${esc(K.alasan)}`}</p>
       ${ios && !navigator.standalone ? `<p class="note small" style="margin:0"><b>Penting di iPhone:</b> buka dari ikon di layar utama (Safari → tombol Bagikan → <b>Tambah ke Layar Utama</b>), lalu daftarkan lagi dari situ. Safari bisa menghapus pendaftaran bila situs tidak dibuka 7 hari.</p>` : ""}
       <button class="btn sm ghost" id="abHpLepas" type="button">Lepas HP ini dari absen</button>`
    : `<p class="small muted" style="margin:0">Jadikan HP yang sedang Anda pakai sebagai tempat absen (karyawan pilih nama, ketik PIN, foto selfie — hanya bisa di lokasi toko). Bisa dicabut kapan saja di <b>Server pusat → Perangkat cabang</b>.</p>
       ${ios && !navigator.standalone ? `<p class="note small" style="margin:0">Di iPhone: sebaiknya dulu Safari → tombol Bagikan → <b>Tambah ke Layar Utama</b>, buka dari ikon itu, masuk sebagai admin, lalu tekan tombol di bawah.</p>` : ""}
       <button class="btn pri" id="abHpDaftar" type="button">📱 Jadikan HP ini tempat absen</button>`;
  const d = $("#abHpDaftar"); if (d) d.onclick = daftarHpAbsen;
  const l = $("#abHpLepas"); if (l) l.onclick = () => konfirmasi("Lepas HP ini dari absen?", "Tombol Absen tidak muncul lagi di HP ini. Untuk mencabut sepenuhnya, cabut juga di Server pusat → Perangkat cabang.", "Lepas", async () => {
    try { localStorage.removeItem("rg_hp_absen"); } catch {}
    kioskInfo = null; shell(); render();
  });
}

/* ================= ABSEN KARYAWAN DI PERANGKAT KASIR (PIN + selfie + lokasi) ================= */
/** Lokasi perangkat (GPS). Mengembalikan { lat, lng, akurasi }. */
function ambilLokasi(){
  return new Promise((ok, gagal) => {
    if (!navigator.geolocation) return gagal(new Error("Perangkat ini tidak bisa membaca lokasi"));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy || 0 }),
      e => gagal(new Error(e.code === 1 ? "Izin lokasi ditolak. Izinkan lokasi untuk aplikasi Rich Gallery POS." : "Lokasi tidak terbaca. Nyalakan GPS / Lokasi di pengaturan HP lalu coba lagi.")),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  });
}
let kioskInfo = null;
/** HP (browser, mis. iPhone admin) yang didaftarkan sebagai tempat absen: tanda pengenalnya disimpan di HP ini. */
const tokenHpAbsen = () => { try { return localStorage.getItem("rg_hp_absen") || ""; } catch { return ""; } };
async function cekKiosk(){
  const t = !LOKAL && tokenHpAbsen();
  kioskInfo = await api("GET", "/api/absen/kiosk" + (t ? "?alat=" + encodeURIComponent(t) : "")).catch(() => null); // web juga: menu Absen tampil bila absen aktif
  return kioskInfo;
}
/* ================= ABSEN (untuk semua karyawan) =================
   Halaman sederhana: jam sekarang, dua tombol besar (MASUK / PULANG), dan langkah-langkahnya.
   Data absensi tidak ditampilkan di sini (rekap hanya untuk admin di menu Rekap Absen). */
const jamSekarang = () => new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");
function panelAbsen(K, ringkas = false){
  const shifts = (B && B.toko && Array.isArray(B.toko.shifts) ? B.toko.shifts : []);
  if (!K || !K.aktif) return ringkas ? "" : `<div class="absen-tutup"><b>Absen belum diaktifkan.</b><br>Admin: Pengaturan → Absensi → aktifkan absen PIN + selfie.</div>`;
  if (!K.boleh) return `<div class="absen-tutup"><b>Absen belum bisa dipakai di perangkat ini.</b><br>${esc(K.alasan)}</div>`;
  return `<div class="absen-panel">
    <div class="absen-jam"><span class="jam" data-jam>${jamSekarang()}</span><span class="tgl">${esc(tglID(today()))}</span></div>
    <div class="absen-tombol">
      <button type="button" class="absen-besar masuk" data-absen="masuk"><span class="ik">☀️</span><b>ABSEN MASUK</b><small>Saat datang kerja</small></button>
      <button type="button" class="absen-besar pulang" data-absen="pulang"><span class="ik">🌙</span><b>ABSEN PULANG</b><small>Saat selesai kerja</small></button>
    </div>
    ${ringkas ? "" : `<ol class="absen-langkah">
      <li><span class="n">1</span><div>Tekan <b>Absen Masuk</b> atau <b>Absen Pulang</b></div></li>
      <li><span class="n">2</span><div><b>Hadap kamera</b> — AI mengenali wajahmu</div></li>
      <li><span class="n">3</span><div>Absen <b>tersimpan otomatis</b> ✅ (tanpa PIN)</div></li>
      <li><span class="n">4</span><div>Wajah tidak dikenali? Pilih nama, ketik <b>PIN</b>, lalu Simpan</div></li>
    </ol>
    ${(() => { const h = new Date(today() + "T00:00:00Z").getUTCDay(), k = B && B.toko && B.toko.jam_hari && B.toko.jam_hari[h];
      return k ? `<div class="absen-shift"><span><b>Hari ini (${["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][h]})</b> ${esc(k.buka)}–${esc(k.tutup)}</span></div>`
        : shifts.length ? `<div class="absen-shift">${shifts.map(x => `<span><b>${esc(x.nama)}</b> ${esc(x.masuk)}–${esc(x.pulang)}</span>`).join("")}</div>` : ""; })()}
    <p class="small muted" style="margin:0;text-align:center">Jam absen tercatat otomatis. Absen hanya bisa di toko, dari perangkat ini.</p>`}
    <button type="button" class="btn" data-ket style="width:100%;margin-top:6px">📝 Keterangan: telat · izin · sakit · absen error</button>
  </div>`;
}
const JENIS_KET = { telat: "Terlambat", izin: "Izin tidak masuk", sakit: "Sakit", error: "Absen error / lupa absen", lain: "Lainnya" };
/** Karyawan mengajukan keterangan: telat, izin, sakit, absen error (jam yang seharusnya), lainnya — diputus admin. */
function ajukanKeterangan(){
  const staf = (B && B.staf) || [], saya = B && B.me ? B.me.id : null;
  let jenis = "telat", arah = "masuk";
  modal(`<h3>📝 Keterangan absen</h3><div class="stack">
    <label class="f">Nama<select id="kN"><option value="">— pilih nama —</option>${staf.map(u => `<option value="${u.id}" ${u.id === saya && B.me.peran !== "admin" ? "selected" : ""}>${esc(u.nama)}</option>`).join("")}</select></label>
    <div class="chip-pilih" id="kJ">${Object.entries(JENIS_KET).map(([k, l]) => `<button type="button" data-j="${k}" class="${k === jenis ? "on" : ""}">${l}</button>`).join("")}</div>
    <label class="f">Tanggal<input type="date" id="kT" value="${today()}"></label>
    <div id="kErr" class="row" hidden><div class="seg" id="kA" style="display:flex;flex:1"><button type="button" data-a="masuk" style="flex:1" class="on">Masuk</button><button type="button" data-a="pulang" style="flex:1">Pulang</button></div>
      <label class="f" style="width:120px">Jam sebenarnya<input type="time" id="kJam"></label></div>
    <label class="f">Alasan *<textarea id="kAl" rows="3" maxlength="300" placeholder="Mis. ban motor bocor; absen error, kamera tidak mau terbuka"></textarea></label>
    <p class="small muted" style="margin:0">Keterangan dikirim ke admin untuk disetujui. <b>Absen error</b> yang disetujui dicatat sebagai absen pada jam yang diisi.</p></div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="kOk" type="button">Kirim</button></div>`, m => {
    $$("#kJ button", m).forEach(b => b.onclick = () => { jenis = b.dataset.j; $$("#kJ button", m).forEach(x => x.classList.toggle("on", x === b)); $("#kErr", m).hidden = jenis !== "error"; });
    $$("#kA button", m).forEach(b => b.onclick = () => { arah = b.dataset.a; $$("#kA button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#kOk", m).onclick = e => coba(async () => {
      if (!$("#kN", m).value) throw new Error("Pilih nama");
      if (jenis === "error" && !$("#kJam", m).value) throw new Error("Isi jam absen yang sebenarnya");
      await api("POST", "/api/absen/keterangan", { user_id: +$("#kN", m).value, jenis, tgl: $("#kT", m).value, alasan: $("#kAl", m).value.trim(), arah, jam: $("#kJam", m).value || undefined });
      closeModal(); toast("Keterangan terkirim — menunggu persetujuan admin");
    }, e.target);
  });
}
function pasangJam(el){
  $$("[data-absen]", el).forEach(b => b.onclick = () => { siapkanSuara(); bukaAbsen(b.dataset.absen); });
  const kb = $("[data-ket]", el); if (kb) kb.onclick = ajukanKeterangan;
  const j = $("[data-jam]", el); if (!j) return;
  const t = setInterval(() => { if (!document.body.contains(j)) return clearInterval(t); j.textContent = jamSekarang(); }, 5000);
}
async function vAbsenku(){
  $("#main").innerHTML = `<div class="view-head"><h2>Absen karyawan</h2></div><div id="akIsi"><div class="empty">Memuat…</div></div>`;
  const K = await cekKiosk(); const el = $("#akIsi"); if (view !== "absenku" || !el) return;
  el.innerHTML = panelAbsen(K);
  // Web: HP ini belum didaftarkan → admin bisa langsung mendaftarkannya dari sini.
  if (!LOKAL && K && K.aktif && !K.boleh && !K.hp && isAdmin()) {
    el.insertAdjacentHTML("beforeend", `<div class="stack" style="margin-top:12px"><button class="btn pri big" id="akDaftar" type="button">📱 Jadikan HP ini tempat absen</button>
      <p class="small muted" style="margin:0;text-align:center">Karyawan bisa absen di HP ini (pilih nama, PIN, selfie) — hanya di lokasi toko.${apakahIOS() && !navigator.standalone ? " Di iPhone, sebaiknya buka dari ikon Layar Utama (Safari → Bagikan → Tambah ke Layar Utama)." : ""}</p></div>`);
    $("#akDaftar").onclick = daftarHpAbsen;
  }
  pasangJam(el);
}

/* ---------- AI pengenal wajah (face-api, berjalan di HP; model ada di /vendor/face) ---------- */
let _wajahAI = null;
function muatWajahAI(){
  if (!_wajahAI) _wajahAI = (async () => {
    const f = await import("/vendor/face/face-api.esm.js");
    // WebGL (cepat) bila ada; selain itu CPU (lebih lambat, tetap jalan).
    if (!(await f.tf.setBackend("webgl").catch(() => false))) await f.tf.setBackend("cpu");
    await f.tf.ready();
    const U = "/vendor/face/model";
    await Promise.all([f.nets.tinyFaceDetector.loadFromUri(U), f.nets.faceLandmark68TinyNet.loadFromUri(U), f.nets.faceRecognitionNet.loadFromUri(U)]);
    return f;
  })().catch(e => { _wajahAI = null; throw e; });
  return _wajahAI;
}
/** Ciri wajah (128 angka) dari kanvas/gambar; null bila tidak ada wajah. */
async function ciriWajah(src){
  const f = await muatWajahAI();
  const r = await f.detectSingleFace(src, new f.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 })).withFaceLandmarks(true).withFaceDescriptor();
  return r ? Array.from(r.descriptor) : null;
}
const BATAS_WAJAH = 0.5; // jarak < 0,5 = orang yang sama
const jarakWajah = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
const jarakKe = (ciri, data) => data && data.d && data.d.length ? Math.min(...data.d.map(v => jarakWajah(ciri, v))) : null;
const SELISIH_WAJAH = 0.08; // wajah harus jelas lebih mirip satu orang daripada karyawan lain — supaya tidak tertukar (mis. Eva ↔ Savira)
/** Siapa pemilik wajah ini? null bila tidak ada yang cocok ATAU dua orang sama-sama mirip (ragu → harus PIN). */
function kenaliWajah(ciri, WJ, staf){
  const h = staf.map(s => ({ id: s.id, d: jarakKe(ciri, WJ[s.id]) })).filter(x => x.d != null).sort((a, b) => a.d - b.d);
  const [a, b] = h;
  if (!a || a.d >= BATAS_WAJAH - 0.05) return null;
  if (b && b.d - a.d < SELISIH_WAJAH) return { ragu: true, id: a.id, id2: b.id };
  return a;
}
/** Daftar perangkat (iMin kasir, HP/iPhone absen) dengan sakelar izin absen on/off. */
async function perangkatAbsen(){
  const el = $("#abPerangkat"); if (!el) return;
  let L; try { L = (await api("GET", "/api/cabang/perangkat")).filter(d => !d.dicabut); } catch (e) { el.innerHTML = `<p class="small muted" style="margin:0">${esc(e.message)}</p>`; return; }
  const ini = tokenHpAbsen() && kioskInfo && kioskInfo.hp;
  el.innerHTML = L.length ? `<div class="list">${L.map(d => `<div class="li"><div class="main"><div class="t">${/^W/.test(d.kode) ? "📱" : "🖥️"} ${esc(d.nama)} <span class="code">${esc(d.kode)}</span>${ini && ini === d.nama ? ` <span class="pill mut">HP ini</span>` : ""}</div>
      <div class="small muted">${/^W/.test(d.kode) ? "HP tempat absen" : "Perangkat kasir"}${d.terakhir ? " · terakhir aktif " + esc(waktuLokal(String(d.terakhir).replace(" ", "T") + "Z")) : ""}</div></div>
      <label class="row small" style="gap:6px;align-items:center;white-space:nowrap"><input type="checkbox" data-pabs="${d.id}" ${d.absen ? "checked" : ""}> <b>${d.absen ? "Boleh absen" : "Tidak boleh"}</b></label></div>`).join("")}</div>
    <p class="small muted" style="margin:0">Matikan sakelar untuk melarang absen dari perangkat itu (tanpa mencabut sambungannya). Absen tetap hanya bisa di lokasi toko.</p>`
    : `<p class="small muted" style="margin:0">Belum ada perangkat. Daftarkan HP ini lewat menu <b>Absen → Jadikan HP ini tempat absen</b>, atau sambungkan iMin kasir ke server pusat.</p>`;
  $$("[data-pabs]", el).forEach(x => x.onchange = async () => {
    try { await api("PUT", `/api/cabang/perangkat/${x.dataset.pabs}`, { absen: x.checked }); toast(x.checked ? "Perangkat diizinkan absen ✅" : "Perangkat tidak boleh absen lagi"); }
    catch (e) { x.checked = !x.checked; toast(e.message); }
    await cekKiosk().catch(() => {}); perangkatAbsen();
  });
}
/** Admin: daftarkan wajah tiap karyawan (3–5 foto) untuk dicocokkan saat absen. Disimpan di server sebagai angka ciri wajah, bukan foto. */
async function daftarWajah(){
  const W = await coba(() => api("GET", "/api/absen/wajah")); if (!W) return;
  modal(`<h3>😊 Wajah karyawan</h3>
    <p class="small muted" style="margin:0">Daftarkan wajah tiap karyawan sekali saja (3–5 foto, tempat terang, tanpa masker). Saat absen, AI di HP mencocokkan selfie dengan wajah ini. Yang disimpan hanya angka ciri wajah, bukan fotonya.</p>
    <div class="list">${B.staf.map(u => `<div class="li"><div class="main"><div class="t">${esc(u.nama)}</div><div class="small muted">${W[u.id] ? `✅ terdaftar · ${W[u.id].jumlah} foto · ${esc(tglID(W[u.id].tgl))}` : "Belum terdaftar"}</div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm ${W[u.id] ? "" : "pri"}" data-fa="${u.id}" type="button">📷 Dari absen sebelumnya</button><button class="btn sm" data-fg="${u.id}" type="button">🖼 Dari galeri</button><button class="btn sm" data-dw="${u.id}" type="button">${W[u.id] ? "Ulangi (kamera)" : "Pakai kamera"}</button>${W[u.id] ? `<button class="btn sm ghost danger-teks" data-hw="${u.id}" type="button">Hapus</button>` : ""}</div></div>`).join("")}</div>
    <div class="actions"><button class="btn" data-close>Tutup</button></div>`, m => {
    $$("[data-dw]", m).forEach(b => b.onclick = () => rekamWajah(B.staf.find(u => u.id === +b.dataset.dw)));
    $$("[data-fa]", m).forEach(b => b.onclick = () => wajahDariAbsen(B.staf.find(u => u.id === +b.dataset.fa)));
    $$("[data-fg]", m).forEach(b => b.onclick = () => wajahDariGaleri(B.staf.find(u => u.id === +b.dataset.fg)));
    $$("[data-hw]", m).forEach(b => b.onclick = () => coba(async () => { await api("DELETE", "/api/absen/wajah", { user_id: +b.dataset.hw }); toast("Data wajah dihapus"); daftarWajah(); }, b));
  });
}
/** Daftarkan wajah dari foto selfie absen sebelumnya: AI membaca tiap foto, admin memastikan semuanya benar orangnya, lalu simpan. */
async function wajahDariAbsen(u){
  const F = await coba(() => api("GET", `/api/absen/foto-terakhir?user_id=${u.id}&n=8`)); if (!F) return;
  if (!F.length) return toast(`Belum ada foto absen ${u.nama}. Pakai kamera untuk mendaftar.`);
  pilihFotoWajah(u, F.map(f => ({ foto: f.foto, ket: `${tglPendek(f.tgl)} ${f.jam}` })), "dari absen sebelumnya");
}
/** Daftarkan wajah dari foto di galeri HP / laptop (beberapa foto sekaligus, wajah menghadap depan paling bagus). */
function wajahDariGaleri(u){
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
  inp.onchange = async () => {
    const files = [...inp.files].slice(0, 8); if (!files.length) return;
    const F = [];
    for (const f of files) {
      try {
        const img = new Image(); const url = URL.createObjectURL(f); img.src = url; await img.decode(); URL.revokeObjectURL(url);
        const sk = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * sk); c.height = Math.round(img.naturalHeight * sk); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        F.push({ foto: c.toDataURL("image/jpeg", 0.8), ket: f.name.slice(0, 18) });
      } catch { toast(`Foto ${f.name} tidak bisa dibaca`); }
    }
    if (F.length) pilihFotoWajah(u, F, "dari galeri");
  };
  inp.click();
}
function pilihFotoWajah(u, F, asal){
  modal(`<h3>📷 Wajah ${esc(u.nama)} ${esc(asal)}</h3>
    <p class="small muted" style="margin:0">Pastikan semua foto yang dicentang benar-benar <b>${esc(u.nama)}</b> (bukan titip absen). Paling bagus foto wajah menghadap depan, terang, tanpa masker.</p>
    <div id="faL" class="grid-foto" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px">${F.map((f, i) => `<label class="stack" style="gap:2px;font-size:12px;text-align:center">
      <img src="${f.foto}" alt="Foto ${i + 1}" style="width:100%;border-radius:8px"><span><input type="checkbox" data-fi="${i}" disabled> ${esc(f.ket)}</span><span data-fs="${i}" class="muted">membaca…</span></label>`).join("")}</div>
    <div class="actions"><button class="btn" id="faBatal" type="button">Batal</button><button class="btn pri" id="faOk" type="button" disabled>Simpan wajah</button></div>`, async m => {
    $("#faBatal", m).onclick = daftarWajah;
    const ciri = [], cermin = [];
    const hitung = () => { const n = $$("[data-fi]:checked", m).length; $("#faOk", m).disabled = n < 1; $("#faOk", m).textContent = `Simpan wajah (${n} foto)`; };
    try { await muatWajahAI(); } catch (e) { toast("AI belum bisa dipakai: " + e.message); return; }
    for (let i = 0; i < F.length; i++) {
      if (!document.body.contains(m)) return;
      const img = new Image(); img.src = F[i].foto; await img.decode().catch(() => {});
      const c = document.createElement("canvas"); c.width = img.naturalWidth || 360; c.height = img.naturalHeight || 270; c.getContext("2d").drawImage(img, 0, 0);
      const x = await ciriWajah(c).catch(() => null); ciri[i] = x;
      if (x) { // versi cermin juga: foto galeri / kamera belakang tidak dicerminkan, sedangkan kamera absen dicerminkan
        const c2 = document.createElement("canvas"); c2.width = c.width; c2.height = c.height; const g2 = c2.getContext("2d"); g2.translate(c.width, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0);
        cermin[i] = await ciriWajah(c2).catch(() => null);
      }
      const cb = $(`[data-fi="${i}"]`, m), st = $(`[data-fs="${i}"]`, m);
      if (x) { cb.disabled = false; cb.checked = true; st.textContent = "✅ wajah terbaca"; } else st.textContent = "❌ tidak terbaca";
      cb.onchange = hitung; hitung();
    }
    // Tandai foto yang jauh berbeda dari kebanyakan (kemungkinan orang lain)
    const ada = ciri.map((x, i) => x ? i : -1).filter(i => i >= 0);
    const curiga = asal === "dari galeri" ? [] : ada.filter(i => ada.length >= 3 && ada.filter(j => j !== i && jarakWajah(ciri[i], ciri[j]) >= BATAS_WAJAH).length > (ada.length - 1) / 2);
    if (curiga.length < ada.length) for (const i of curiga) { $(`[data-fi="${i}"]`, m).checked = false; $(`[data-fs="${i}"]`, m).innerHTML = `<b style="color:var(--bad)">⚠️ beda orang?</b>`; } // semua "beda" = pose berbeda-beda, bukan orang lain
    hitung();
    $("#faOk", m).onclick = e => coba(async () => {
      const dipilih = $$("[data-fi]:checked", m).map(x => +x.dataset.fi);
      const data = [...dipilih.map(i => ciri[i]), ...dipilih.map(i => cermin[i])].filter(Boolean).slice(0, 8);
      await api("PUT", "/api/absen/wajah", { user_id: u.id, data }); toast(`Wajah ${u.nama} terdaftar dari ${dipilih.length} foto ✅`); daftarWajah();
    }, e.target);
  });
}
function rekamWajah(u){
  let stream = null; const ciriL = [];
  modal(`<h3>😊 Wajah ${esc(u.nama)}</h3>
    <div class="absen-kamera"><video id="rwV" autoplay playsinline muted></video><div id="rwKet" class="small muted">Menyalakan kamera & AI…</div></div>
    <p class="small" style="margin:0">Foto <b id="rwN">0</b> / 5 — hadap lurus, lalu sedikit miring kiri & kanan.</p>
    <div class="actions"><button class="btn" id="rwBatal" type="button">Batal</button><button class="btn" id="rwAmbil" type="button" disabled>📸 Ambil</button><button class="btn pri" id="rwSimpan" type="button" disabled>Simpan</button></div>`, m => {
    const v = $("#rwV", m), ket = $("#rwKet", m);
    const matikan = () => { try { stream && stream.getTracks().forEach(t => t.stop()); } catch {} stream = null; };
    const pantau = setInterval(() => { if (!document.body.contains(v)) { matikan(); clearInterval(pantau); } }, 800);
    $("#rwBatal", m).onclick = () => { matikan(); daftarWajah(); };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        v.srcObject = stream; await v.play().catch(() => {});
        ket.textContent = "Memuat AI…"; await muatWajahAI();
        ket.textContent = "Siap. Tekan Ambil."; $("#rwAmbil", m).disabled = false;
      } catch (e) { ket.textContent = e.name === "NotAllowedError" ? "Izin kamera ditolak." : "Kamera / AI tidak bisa dipakai: " + e.message; }
    })();
    $("#rwAmbil", m).onclick = e => coba(async () => {
      const w = 360, h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640)), c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d"); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h); // sama seperti saat absen (cermin)
      ket.textContent = "🤖 Membaca wajah…";
      const x = await ciriWajah(c);
      if (!x) { ket.innerHTML = `<b style="color:var(--bad)">Wajah tidak terdeteksi</b> — dekatkan & terangkan.`; return; }
      ciriL.push(x); $("#rwN", m).textContent = ciriL.length; ket.textContent = ciriL.length >= 5 ? "Cukup. Tekan Simpan." : "Bagus. Ambil lagi dengan posisi sedikit berbeda.";
      $("#rwSimpan", m).disabled = ciriL.length < 3; if (ciriL.length >= 5) $("#rwAmbil", m).disabled = true;
    }, e.target);
    $("#rwSimpan", m).onclick = e => coba(async () => { await api("PUT", "/api/absen/wajah", { user_id: u.id, data: ciriL }); matikan(); toast(`Wajah ${u.nama} tersimpan`); daftarWajah(); }, e.target);
  });
}
/* ---------- suara: "Terima kasih, Wulan. Absen masuk berhasil." ---------- */
function bunyiBip(){ try { const A = window.AudioContext || window.webkitAudioContext; const c = new A(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(c.destination); o.start(); setTimeout(() => { o.frequency.value = 1320; }, 150); setTimeout(() => { o.stop(); c.close(); }, 320); } catch {} }
function siapkanSuara(){ try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch {} } // iPhone: "buka kunci" suara saat tombol ditekan
function ucapkan(teks){
  bunyiBip();
  try {
    if (NATIVE && NATIVE.bicara) return NATIVE.bicara(teks);
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(teks); u.lang = "id-ID"; u.rate = 0.95;
    const v = speechSynthesis.getVoices().find(x => /^id|indonesia/i.test(x.lang + " " + x.name)); if (v) u.voice = v;
    setTimeout(() => speechSynthesis.speak(u), 350);
  } catch { /* tanpa suara */ }
}
/** Layar absen: pilih nama + PIN + foto selfie, lokasi dicek otomatis. */
async function bukaAbsen(jenisAwal){
  const K = await cekKiosk();
  if (!K || !K.boleh) return toast(K ? K.alasan : "Absen tidak tersedia");
  let jenis = jenisAwal === "pulang" || jenisAwal === "masuk" ? jenisAwal : new Date().getHours() < 13 ? "masuk" : "pulang", foto = "", lokasi = null, stream = null, ciri = null, cekWajah = "belum"; // cekWajah: belum | proses | ok | tanpa (AI tidak tersedia) | gagal (tidak ada wajah)
  const WJ = K.wajah || {};
  const saya = B && B.me && K.staf.some(s => s.id === B.me.id) ? B.me.id : null;
  modal(`<h3 id="akJudul" class="absen-judul ${jenis}">${jenis === "masuk" ? "☀️ ABSEN MASUK" : "🌙 ABSEN PULANG"} · ${jamSekarang()}</h3>
    <div class="stack">
      <div class="seg" id="akJ" style="display:flex"><button type="button" data-j="masuk" style="flex:1" class="${jenis === "masuk" ? "on" : ""}">Masuk</button><button type="button" data-j="pulang" style="flex:1" class="${jenis === "pulang" ? "on" : ""}">Pulang</button></div>
      <label class="f">1. Nama kamu<select id="akU"><option value="">— pilih nama —</option>${K.staf.map(s => `<option value="${s.id}" ${s.id === saya ? "selected" : ""}>${esc(s.nama)}</option>`).join("")}</select></label>
      <label class="f">2. PIN <span class="small muted">(tidak perlu bila wajah dikenali)</span><input type="password" id="akP" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="PIN / password yang sama untuk masuk aplikasi"></label>
      <div class="small" style="font-weight:700;margin-bottom:-6px">3. Foto selfie</div>
      <div class="absen-kamera"><video id="akV" autoplay playsinline muted></video><img id="akF" alt="Foto selfie" hidden><div id="akKet" class="small muted">Menyalakan kamera…</div></div>
      <div class="row"><button class="btn" id="akAmbil" type="button" disabled>📸 Ambil foto</button><button class="btn ghost" id="akUlang" type="button" hidden>Ulangi foto</button></div>
      <p class="small" id="akLok" style="margin:0">📍 Membaca lokasi…</p>
    </div>
    <div class="actions"><button class="btn" id="akBatal" type="button">Batal</button><button class="btn pri" id="akKirim" type="button" disabled>Simpan absen</button></div>`, m => {
    const v = $("#akV", m), img = $("#akF", m), ket = $("#akKet", m);
    const matikan = () => { try { stream && stream.getTracks().forEach(t => t.stop()); } catch {} stream = null; };
    const dikenali = () => { // tanpa PIN hanya bila wajah jelas milik nama yang dipilih (bukan mirip juga dengan karyawan lain)
      if (cekWajah !== "ok" || !$("#akU", m).value) return false;
      const k = kenaliWajah(ciri, WJ, K.staf); return !!k && !k.ragu && String(k.id) === $("#akU", m).value; };
    const siap = () => { $("#akKirim", m).disabled = !(foto && lokasi && lokasi.ok && $("#akU", m).value && ($("#akP", m).value || dikenali()) && ["ok", "tanpa"].includes(cekWajah)); };
    let terkirim = false, otomatis = false, jedaSelesai = false;
    const cobaOtomatis = () => { if (otomatis && jedaSelesai && !terkirim && dikenali() && lokasi && lokasi.ok) { terkirim = true; $("#akKirim", m).click(); } };
    const hasilWajah = () => {
      if (cekWajah !== "ok") return { wajah: undefined, wajah_ok: undefined };
      const d = jarakKe(ciri, WJ[$("#akU", m).value]); return d == null ? {} : { wajah: d, wajah_ok: d < BATAS_WAJAH };
    };
    const tulisWajah = () => {
      if (cekWajah !== "ok") return;
      const id = $("#akU", m).value, nama = (K.staf.find(x => String(x.id) === id) || {}).nama || "";
      if (!id) { ket.innerHTML = "🤖 Wajah terbaca. Pilih nama kamu."; return; }
      const d = jarakKe(ciri, WJ[id]);
      const k = kenaliWajah(ciri, WJ, K.staf), lain = k && String(k.id) !== id ? k : k && k.ragu ? { id: k.id2 } : null, namaLain = lain ? (K.staf.find(x => x.id === lain.id) || {}).nama || "" : "";
      ket.innerHTML = d == null ? `🤖 Wajah ${esc(nama)} belum terdaftar — ketik PIN, wajah ini akan otomatis didaftarkan saat absen disimpan.`
        : d < BATAS_WAJAH && !dikenali() && namaLain ? `<b style="color:var(--warn,#d97706)">⚠️ Wajah juga mirip ${esc(namaLain)}</b><br><span class="small">Supaya tidak tertukar, ketik <b>PIN ${esc(nama)}</b> lalu Simpan.</span>`
        : d < BATAS_WAJAH ? `<b style="color:var(--ok)">✅ Wajah cocok: ${esc(nama)}</b>`
        : `<b style="color:var(--bad)">⚠️ Wajah tidak cocok dengan ${esc(nama)}</b><br><span class="small">Ulangi foto dengan wajah jelas & terang. Bila tetap disimpan, admin akan melihat tanda ⚠️.</span>`;
    };
    const pantau = setInterval(() => { if (!document.body.contains(v)) { matikan(); clearInterval(pantau); } }, 800);
    $$("#akJ button", m).forEach(b => b.onclick = () => { jenis = b.dataset.j; $$("#akJ button", m).forEach(x => x.classList.toggle("on", x === b)); $("#akKirim", m).textContent = "Simpan absen " + jenis;
      const jd = $("#akJudul", m); jd.className = "absen-judul " + jenis; jd.textContent = (jenis === "masuk" ? "☀️ ABSEN MASUK" : "🌙 ABSEN PULANG") + " · " + jamSekarang(); });
    $("#akKirim", m).textContent = "Simpan absen " + jenis;
    $("#akU", m).onchange = () => { tulisWajah(); siap(); }; $("#akP", m).oninput = siap;
    $("#akBatal", m).onclick = () => { matikan(); closeModal(); };
    // Kamera depan
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Kamera tidak tersedia di aplikasi versi ini. Pasang versi terbaru (Pengaturan → Periksa pembaruan).");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        if (!document.body.contains(v)) return matikan();
        v.srcObject = stream; await v.play().catch(() => {});
        ket.textContent = Object.keys(WJ).length ? "🤖 Hadapkan wajah ke kamera…" : "Arahkan wajah ke kamera, lalu tekan Ambil foto"; $("#akAmbil", m).disabled = false;
        if (Object.keys(WJ).length) pindaiOtomatis();
      } catch (e) { ket.textContent = e.name === "NotAllowedError" ? "Izin kamera ditolak. Izinkan kamera untuk aplikasi ini." : e.name === "NotFoundError" ? "Kamera tidak ditemukan di perangkat ini." : e.message; }
    })();
    // Pindai wajah otomatis dari kamera: begitu wajah karyawan terdaftar dikenali, foto diambil & absen tersimpan sendiri.
    const pindaiOtomatis = async () => {
      let coba = 0, calon = null;
      while (document.body.contains(v) && !foto && stream) {
        try {
          const w = 360, h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640)), c = document.createElement("canvas"); c.width = w; c.height = h;
          const g = c.getContext("2d"); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h);
          const x = await ciriWajah(c);
          if (foto || !document.body.contains(v)) return;
          if (x) {
            const k = kenaliWajah(x, WJ, K.staf), terbaik = k && !k.ragu ? k : null;
            if (k && k.ragu) { calon = null; ket.textContent = "Wajah mirip lebih dari satu karyawan — pilih nama & ketik PIN, lalu Ambil foto"; }
            // harus 2× berturut-turut dikenali sebagai orang yang sama sebelum dipakai
            if (terbaik && calon !== terbaik.id) { calon = terbaik.id; await new Promise(r => setTimeout(r, 250)); continue; }
            if (terbaik) {
              foto = c.toDataURL("image/jpeg", 0.6); ciri = x; cekWajah = "ok"; otomatis = true;
              img.src = foto; img.hidden = false; v.hidden = true; $("#akAmbil", m).hidden = true; $("#akUlang", m).hidden = false;
              $("#akU", m).value = String(terbaik.id); tulisWajah(); siap();
              const nama = (K.staf.find(s => s.id === terbaik.id) || {}).nama || "";
              // Konfirmasi: tersimpan otomatis 3 detik lagi, kecuali ditekan "Bukan saya"
              ket.insertAdjacentHTML("beforeend", `<div class="absen-konfirm"><b>Absen sebagai ${esc(toTitle(nama))}?</b> <span id="akHit">3</span> dtk <button class="btn sm danger" id="akBukan" type="button">Bukan saya</button></div>`);
              let n = 3; const hit = setInterval(() => { const e = $("#akHit", m); if (!e || !otomatis) return clearInterval(hit); if (--n <= 0) { clearInterval(hit); e.textContent = "0"; jedaSelesai = true; cobaOtomatis(); } else e.textContent = String(n); }, 1000);
              $("#akBukan", m).onclick = () => { clearInterval(hit); otomatis = false; $("#akU", m).value = ""; ket.innerHTML = "<b>Pilih nama kamu</b> lalu ketik <b>PIN</b>, kemudian Simpan absen."; siap(); $("#akU", m).focus(); };
              if (!(lokasi && lokasi.ok)) ket.insertAdjacentHTML("beforeend", "<br><span class='small'>Menunggu lokasi…</span>");
              return;
            }
            if (++coba >= 6 && !(k && k.ragu)) ket.textContent = "Wajah belum dikenali — pilih nama & ketik PIN, lalu Ambil foto";
          } else calon = null;
        } catch { ket.textContent = "Pengenal wajah belum bisa dipakai — pilih nama, ketik PIN, lalu Ambil foto"; return; }
        await new Promise(r => setTimeout(r, 600));
      }
    };
    $("#akAmbil", m).onclick = () => {
      const w = 360, h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d"); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h); // seperti cermin
      foto = c.toDataURL("image/jpeg", 0.6);
      img.src = foto; img.hidden = false; v.hidden = true; ket.textContent = "🤖 Mencocokkan wajah…"; cekWajah = "proses"; ciri = null;
      $("#akAmbil", m).hidden = true; $("#akUlang", m).hidden = false; siap();
      ciriWajah(c).then(x => {
        if (!foto) return;
        if (!x) { cekWajah = "gagal"; ket.innerHTML = `<b style="color:var(--bad)">Wajah tidak terdeteksi.</b> Tekan <b>Ulangi foto</b> — wajah menghadap kamera, tempat terang, tanpa masker.`; return siap(); }
        ciri = x; cekWajah = "ok";
        if (!$("#akU", m).value) { // pilih nama otomatis hanya bila wajah jelas milik satu orang
          const k = kenaliWajah(x, WJ, K.staf); if (k && !k.ragu) $("#akU", m).value = String(k.id);
        }
        tulisWajah(); siap();
      }).catch(() => { cekWajah = "tanpa"; ket.textContent = "Pengenal wajah belum bisa dipakai di perangkat ini — absen tetap bisa disimpan."; siap(); });
    };
    $("#akUlang", m).onclick = () => { foto = ""; ciri = null; cekWajah = "belum"; otomatis = false; terkirim = false; jedaSelesai = false; img.hidden = true; v.hidden = false; ket.textContent = "Arahkan wajah ke kamera, lalu tekan Ambil foto"; $("#akAmbil", m).hidden = false; $("#akUlang", m).hidden = true; siap(); if (Object.keys(WJ).length) pindaiOtomatis(); };
    muatWajahAI().catch(() => {}); // siapkan model AI sambil karyawan mengisi nama & PIN
    // Lokasi
    const bacaLokasi = async () => {
      $("#akLok", m).textContent = "📍 Membaca lokasi…";
      try {
        const p = await ambilLokasi();
        const T = Array.isArray(K.titik) && K.titik.length ? K.titik : isFinite(K.lat) && isFinite(K.lng) ? [{ nama: "Toko", lat: K.lat, lng: K.lng }] : [];
        const jarak = T.length ? Math.min(...T.map(t => jarakM(p.lat, p.lng, t.lat, t.lng))) : null;
        const ok = jarak == null || jarak <= K.radius + Math.min(p.akurasi, 50);
        lokasi = { ...p, ok };
        $("#akLok", m).innerHTML = jarak == null ? `📍 Lokasi terbaca (±${Math.round(p.akurasi)} m)`
          : ok ? `📍 Di toko — ±${Math.round(jarak)} m dari titik toko <span class="pill ok">OK</span>`
          : `📍 <b style="color:var(--bad)">Di luar toko</b> — ±${Math.round(jarak)} m (batas ${K.radius} m). <button class="btn sm" id="akLokUlang" type="button">Cek ulang</button>`;
        const u = $("#akLokUlang", m); if (u) u.onclick = bacaLokasi;
      } catch (e) { lokasi = null; $("#akLok", m).innerHTML = `📍 ${esc(e.message)} <button class="btn sm" id="akLokUlang" type="button">Coba lagi</button>`; $("#akLokUlang", m).onclick = bacaLokasi; }
      siap(); cobaOtomatis();
    };
    bacaLokasi();
    $("#akKirim", m).onclick = e => { siapkanSuara(); coba(async () => {
      const r = await api("POST", "/api/absen/pin", { alat: LOKAL ? undefined : tokenHpAbsen(), user_id: +$("#akU", m).value, pin: $("#akP", m).value, jenis, foto, lat: lokasi.lat, lng: lokasi.lng, akurasi: lokasi.akurasi, ...hasilWajah(), ciri: ciri || undefined }).catch(e => { terkirim = false; otomatis = false; throw e; });
      matikan(); closeModal();
      ucapkan(`Terima kasih, ${toTitle(r.nama)}. Absen ${r.jenis} berhasil.`);
      modal(`<h3>✅ Absen ${r.jenis} tercatat</h3><p style="font-size:18px;margin:0"><b>${esc(r.nama)}</b> — jam <b>${esc(r.jam)}</b></p><p class="small muted">±${r.jarak} m dari titik toko</p>${r.wajahBaru ? `<p class="small" style="color:var(--ok)">😊 Wajah kamu sudah terdaftar. Absen berikutnya cukup hadapkan wajah ke kamera — tanpa PIN.</p>` : ""}<div class="actions"><button class="btn pri" data-close>Selesai</button></div>`);
    }, e.target); };
  });
}
/** 90 → "1 j 30 m" */
const jamMenit = m => { m = Math.round(m || 0); const j = Math.floor(m / 60), r = m % 60; return (j ? j + " j" : "") + (j && r ? " " : "") + (r || !j ? r + " m" : ""); };
const JENIS_LAIN = { kurir: "🛵 Jasa kurir non online", lapangan: "🧑‍🔧 Kerja lapangan", konten: "🎬 Buat konten", dekorasi: "🎈 Dekorasi" };
const jarakM = (lat1, lng1, lat2, lng2) => { const R = 6371000, r = x => x * Math.PI / 180; const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
const cabangAktifDiSini = () => !!(B && B.cabang);

/* ================= GAJI KARYAWAN (admin) =================
   Gaji kotor = gaji pokok + insentif produksi + insentif lain + lembur + bonus; gaji bersih = kotor − potong kasbon. */
let gPer = null;
async function vGaji(){
  if (!gPer) gPer = periodeDari(today(), B.toko.periode_mulai);
  const [a] = gPer;
  $("#main").innerHTML = `<div class="view-head"><h2>Gaji karyawan</h2></div>
    <div class="row" style="margin-bottom:12px"><button class="btn sm" id="gPrev" type="button" aria-label="Periode sebelumnya">‹</button><div style="flex:1;text-align:center" id="gJudul"><b>Memuat…</b></div><button class="btn sm" id="gNext" type="button" aria-label="Periode berikutnya">›</button></div>
    <div id="gIsi"><div class="empty">Memuat…</div></div>`;
  $("#gPrev").onclick = () => { gPer = geserPeriode(a, -1, B.toko.periode_mulai); vGaji(); };
  $("#gNext").onclick = () => { gPer = geserPeriode(a, 1, B.toko.periode_mulai); vGaji(); };
  const [G, K] = await Promise.all([coba(() => api("GET", `/api/gaji?tgl=${a}`)), api("GET", "/api/kasbon").catch(() => null)]);
  if (view !== "gaji") return;
  if (!G) { $("#gIsi").innerHTML = `<div class="empty">Data gaji belum bisa dimuat${LOKAL ? " (diambil dari server pusat, butuh internet)" : ""}.</div>`; return; }
  const ro = !!G.dariPusat; // di perangkat cabang: hanya lihat
  $("#gJudul").innerHTML = `<div class="small muted" style="text-transform:uppercase;letter-spacing:.05em;font-weight:700">Periode gaji</div><b>${tglID(G.dari)} – ${tglID(G.sampai)}</b><div class="small">Gajian: <b>${tglID(G.tgl_gajian)}</b></div>`;
  const tot = k => G.rows.reduce((t, r) => t + (r[k] || 0), 0);
  const belum = G.rows.filter(r => !r.bayar && r.kotor > 0);
  $("#gIsi").innerHTML = `
    ${ro ? `<p class="note" style="margin:0 0 12px">Data gaji dari server pusat. Pembayaran gaji, gaji pokok & kasbon diatur dari server (browser).</p>` : ""}
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi"><div class="l">Total gaji kotor</div><div class="v num">${rp(tot("kotor"))}</div></div>
      <div class="kpi"><div class="l">Potong kasbon</div><div class="v num">${rp(tot("potong_hutang"))}</div></div>
      <div class="kpi"><div class="l">Total gaji bersih</div><div class="v num">${rp(tot("bersih"))}</div><div class="small muted">${belum.length ? belum.length + " karyawan belum dibayar" : "semua sudah dibayar"}</div></div>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Nama</th><th class="r">Pokok</th><th class="r">Insentif</th><th class="r">Lembur</th><th class="r">Kotor</th><th class="r">Kasbon</th><th class="r">Bersih</th><th>Status</th><th></th></tr></thead><tbody>
    ${G.rows.map(r => `<tr><td><b>${esc(r.nama)}</b><div class="small muted">${r.hadir} hari hadir${r.terlambat ? ` · ${r.terlambat}× telat` : ""}</div></td>
      <td class="r num">${rp(r.pokok)}${r.tambahan ? `<div class="small" style="color:var(--ok)">+ tambahan ${rp(r.tambahan)}</div>` : ""}</td>
      <td class="r num">${rp(r.ins_produksi + r.ins_lain)}${r.insentif_terpisah ? `<div class="small muted">sudah dibayar terpisah</div>` : ""}</td>
      <td class="r num">${r.lembur_menit ? `${rp(r.lembur)}<div class="small muted">${jamMenit(r.lembur_menit)}</div>` : "-"}</td>
      <td class="r num">${rp(r.kotor)}${r.bonus ? `<div class="small muted">bonus ${rp(r.bonus)}</div>` : ""}</td>
      <td class="r num">${r.bayar ? (r.potong_hutang ? "−" + rp(r.potong_hutang) : "-") : r.hutang ? `<span style="color:var(--bad)">hutang ${rp(r.hutang)}</span>` : "-"}</td>
      <td class="r num" style="font-weight:700">${rp(r.bersih)}</td>
      <td>${r.bayar ? `<span class="pill ok">DIBAYAR</span><div class="small muted">${tglPendek(r.bayar.tgl)} · ${esc(r.bayar.metode)}</div>` : r.kotor ? `<span class="pill warn">BELUM</span>` : ""}</td>
      <td class="r" style="white-space:nowrap">${r.bayar ? `<button class="btn sm" data-slip="${r.user_id}" type="button">Slip</button>${ro ? "" : ` <button class="btn sm ghost" data-batal="${r.bayar.id}" type="button">Batalkan</button>`}`
        : r.kotor && !ro ? `<button class="btn sm pri" data-bayar="${r.user_id}" type="button">Bayar</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="9" class="empty">Belum ada karyawan.</td></tr>`}
    </tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">Kotor = gaji pokok + tambahan tetap + insentif produksi + insentif lain + lembur (${rp(G.lembur_per_jam)}/jam) + bonus. Bersih = kotor − potongan kasbon. Setiap pembayaran otomatis tercatat di Pengeluaran (kategori Gaji Karyawan).</p>

    <div class="grid2" style="align-items:start;margin-top:18px">
      <section class="panel stack" id="gPokok"><h3 style="font-size:17px">Gaji pokok</h3>
        <p class="small muted" style="margin:0">Gaji pokok per periode (per bulan) tiap karyawan.</p>
        <div class="stack">${G.rows.map(r => `<div class="row" style="align-items:center"><span style="flex:1">${esc(r.nama)}</span><input type="number" data-pokok="${r.user_id}" value="${r.gaji_pokok ?? r.pokok ?? 0}" min="0" step="50000" inputmode="numeric" style="width:150px" ${ro ? "disabled" : ""}></div>`).join("")}</div>
        ${ro ? "" : `<button class="btn pri" id="gPokokSimpan" type="button">Simpan gaji pokok</button>`}
      </section>
      <section class="panel stack" id="gTambah"><h3 style="font-size:17px">➕ Tambahan tetap tiap bulan</h3>
        <p class="small muted" style="margin:0">Bonus tetap, transport, dll. — otomatis ikut di setiap gajian (periode yang belum dibayar) &amp; tercetak di slip.</p>
        <div class="stack" id="gtDaftar">${G.rows.map(r => `<div class="gt-orang" data-gt="${r.user_id}"><b>${esc(r.nama)}</b>
          <div class="stack gt-isi">${(r.tambahan_tetap || []).map(t => barisTambahan(t, ro)).join("")}</div>
          ${ro ? "" : `<button class="btn sm ghost gt-plus" type="button">+ Tambah</button>`}</div>`).join("")}</div>
        ${ro ? "" : `<button class="btn pri" id="gTambahSimpan" type="button">Simpan tambahan</button>`}
      </section>
      <section class="panel stack"><h3 style="font-size:17px">Kasbon / hutang karyawan</h3>
        ${K ? `${K.saldo.length ? `<div class="list">${K.saldo.map(x => `<div class="li"><div class="main"><div class="t">${esc(x.nama)}</div><div class="small muted">sisa hutang</div></div><b class="num" style="color:var(--bad)">${rp(x.sisa)}</b></div>`).join("")}</div>` : `<p class="small muted" style="margin:0">Tidak ada hutang karyawan.</p>`}
          ${ro ? "" : `<div class="row"><button class="btn" id="gKasbon" type="button">+ Kasbon baru</button><button class="btn" id="gCicil" type="button">Bayar cicilan</button></div>`}
          <details><summary class="small"><b>Riwayat kasbon</b></summary><div class="list" style="margin-top:8px">${K.rows.length ? K.rows.map(x => `<div class="li"><div class="main"><div class="t">${esc(x.nama)} · ${x.jenis === "pinjam" ? "Kasbon" : x.jenis === "bayar" ? "Bayar cicilan" : "Potong gaji"}</div><div class="small muted">${tglPendek(x.tgl)} · ${esc(x.ket)}${x.metode ? " · " + esc(x.metode) : ""} · ${esc(x.oleh)}</div></div>
            <b class="num" style="color:${x.jenis === "pinjam" ? "var(--bad)" : "var(--ok)"}">${x.jenis === "pinjam" ? "+" : "−"}${rp(x.nominal)}</b>${ro || x.jenis === "potong" ? "" : `<button class="btn ghost sm" data-hapus-kasbon="${x.id}" type="button">Hapus</button>`}</div>`).join("") : `<div class="empty">Belum ada catatan.</div>`}</div></details>`
          : `<p class="small muted" style="margin:0">Data kasbon belum bisa dimuat.</p>`}
      </section>
    </div>`;
  $$("[data-bayar]").forEach(b => b.onclick = () => bayarGaji(G, G.rows.find(r => r.user_id === +b.dataset.bayar)));
  $$("[data-slip]").forEach(b => b.onclick = () => slipGaji(G, G.rows.find(r => r.user_id === +b.dataset.slip)));
  $$("[data-batal]").forEach(b => b.onclick = () => konfirmasi("Batalkan pembayaran gaji?", "Pengeluaran gaji & potongan kasbonnya ikut dibatalkan, lalu gaji bisa dibayar ulang dengan angka yang benar.", "Batalkan",
    () => coba(async () => { await api("DELETE", `/api/gaji/${b.dataset.batal}`); toast("Pembayaran gaji dibatalkan"); vGaji(); })));
  const sp = $("#gPokokSimpan"); if (sp) sp.onclick = e => coba(async () => {
    await api("PUT", "/api/gaji/pokok", { pokok: $$("[data-pokok]").map(i => ({ user_id: +i.dataset.pokok, gaji_pokok: num(i.value) })) });
    toast("Gaji pokok tersimpan"); vGaji();
  }, e.target);
  const pasangHapusGt = () => $$("#gtDaftar .gt-hapus").forEach(b => b.onclick = () => b.closest(".gt-baris").remove());
  $$("#gtDaftar .gt-plus").forEach(b => b.onclick = () => { b.previousElementSibling.insertAdjacentHTML("beforeend", barisTambahan({ ket: "", nominal: "" }, false)); pasangHapusGt(); b.previousElementSibling.lastElementChild.querySelector("input").focus(); });
  pasangHapusGt();
  const ts = $("#gTambahSimpan"); if (ts) ts.onclick = e => coba(async () => {
    await api("PUT", "/api/gaji/tambahan", { daftar: $$("#gtDaftar [data-gt]").map(o => ({ user_id: +o.dataset.gt,
      tambahan: $$(".gt-baris", o).map(b => ({ ket: $(".gt-ket", b).value.trim(), nominal: num($(".gt-nom", b).value) || 0 })).filter(t => t.ket || t.nominal) })) });
    toast("Tambahan gaji tersimpan"); vGaji();
  }, e.target);
  const kb = $("#gKasbon"); if (kb) kb.onclick = () => formKasbon("pinjam", G, K);
  const kc = $("#gCicil"); if (kc) kc.onclick = () => formKasbon("bayar", G, K);
  $$("[data-hapus-kasbon]").forEach(b => b.onclick = () => konfirmasi("Hapus catatan kasbon?", "Catatan ini (dan pengeluarannya, bila kasbon baru) dihapus.", "Hapus",
    () => coba(async () => { await api("DELETE", `/api/kasbon/${b.dataset.hapusKasbon}`); toast("Catatan kasbon dihapus"); vGaji(); })));
}
function barisTambahan(t, ro){
  return `<div class="row gt-baris" style="align-items:center;gap:6px"><input type="text" class="gt-ket grow" value="${esc(t.ket)}" maxlength="60" placeholder="Mis. Transport" style="flex:1;min-width:0" ${ro ? "disabled" : ""}>
    <input type="number" class="gt-nom" value="${t.nominal}" min="0" step="10000" inputmode="numeric" placeholder="Rp" style="width:105px" ${ro ? "disabled" : ""}>${ro ? "" : `<button class="btn sm ghost gt-hapus" type="button" aria-label="Hapus">✕</button>`}</div>`;
}
function formKasbon(jenis, G, K){
  const sisa = new Map((K.saldo || []).map(x => [x.user_id, x.sisa]));
  const orang = jenis === "bayar" ? G.rows.filter(r => sisa.get(r.user_id) > 0) : G.rows;
  if (!orang.length) return toast(jenis === "bayar" ? "Tidak ada karyawan yang punya hutang" : "Belum ada karyawan");
  let metode = "Tunai";
  modal(`<h3>${jenis === "pinjam" ? "Kasbon baru" : "Bayar cicilan kasbon"}</h3>
    <p class="small muted" style="margin:0">${jenis === "pinjam" ? "Uang yang dipinjam karyawan. Otomatis tercatat di Pengeluaran (Kasbon Karyawan) dan bisa dipotong dari gaji." : "Karyawan mengembalikan hutang di luar potong gaji."}</p>
    <div class="stack">
      <label class="f">Karyawan<select id="kbU">${orang.map(r => `<option value="${r.user_id}">${esc(r.nama)}${sisa.get(r.user_id) ? " — hutang " + rp(sisa.get(r.user_id)) : ""}</option>`).join("")}</select></label>
      <div class="row"><label class="f grow">Tanggal<input type="date" id="kbT" value="${today()}" max="${today()}"></label><label class="f grow">Nominal (Rp)<input type="number" id="kbN" min="0" step="10000" inputmode="numeric"></label></div>
      <label class="f">Keterangan singkat (wajib)<input type="text" id="kbK" maxlength="150" placeholder="${jenis === "pinjam" ? "Contoh: keperluan sekolah anak" : "Contoh: cicilan ke-1"}"></label>
      <div class="seg" id="kbM" style="display:flex"><button type="button" data-m="Tunai" style="flex:1" class="on">💵 Tunai</button><button type="button" data-m="Transfer" style="flex:1">🏦 Transfer</button></div>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="kbOk" type="button">Simpan</button></div>`, m => {
    $$("#kbM button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#kbM button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#kbOk", m).onclick = e => {
      const nominal = num($("#kbN", m).value), ket = $("#kbK", m).value.trim();
      if (!nominal) return toast("Isi nominal"); if (!ket) return toast("Tulis keterangan singkat");
      coba(async () => { const r = await api("POST", "/api/kasbon", { user_id: +$("#kbU", m).value, jenis, tgl: $("#kbT", m).value, nominal, ket, metode });
        closeModal(); toast(`Tersimpan. Sisa hutang ${rp(r.sisa)}`); vGaji(); }, e.target);
    };
  });
}
function bayarGaji(G, r){
  let metode = "Transfer";
  const tglBayar = G.tgl_gajian <= today() ? G.tgl_gajian : today();
  modal(`<h3>Bayar gaji ${esc(r.nama)}</h3><p class="muted" style="margin:0">Periode ${tglID(G.dari)} – ${tglID(G.sampai)}</p>
    <div class="list">
      <div class="li"><div class="main">Gaji pokok</div><b class="num">${rp(r.pokok)}</b></div>
      ${(r.tambahanDetail || []).map(t => `<div class="li"><div class="main">${esc(t.ket)} <span class="small muted">tambahan tetap</span></div><b class="num">${rp(t.nominal)}</b></div>`).join("")}
      <div class="li"><div class="main">Insentif produksi <span class="small muted">${fq(r.qty || 0)} pcs</span></div><b class="num">${rp(r.ins_produksi)}</b></div>
      ${(r.lainDetail || []).map(d => `<div class="li"><div class="main">${esc(d.label)} <span class="small muted">${d.kali}×</span></div><b class="num">${rp(d.nominal)}</b></div>`).join("")}
      <div class="li"><div class="main">Lembur <span class="small muted">${jamMenit(r.lembur_menit)} × ${rp(G.lembur_per_jam)}/jam</span></div><b class="num">${rp(r.lembur)}</b></div>
      ${r.insentif_terpisah ? `<div class="li"><div class="main small muted">Insentif periode ini sudah dibayar terpisah (${rp(r.insentif_terpisah)}), tidak dihitung lagi.</div></div>` : ""}
    </div>
    <div class="stack">
      <div class="row"><label class="f" style="width:150px">Bonus (Rp)<input type="number" id="gbB" value="0" min="0" step="10000" inputmode="numeric"></label><label class="f grow">Keterangan bonus<input type="text" id="gbBK" maxlength="120" placeholder="Contoh: bonus target"></label></div>
      <label class="f">Potong kasbon / hutang (Rp)${r.hutang ? ` — sisa hutang <b>${rp(r.hutang)}</b>` : ""}<input type="number" id="gbP" value="${Math.min(r.hutang, r.kotor)}" min="0" max="${r.hutang}" step="10000" inputmode="numeric" ${r.hutang ? "" : "disabled"}></label>
      <div class="list" id="gbHit"></div>
      <div class="seg" id="gbM" style="display:flex"><button type="button" data-m="Tunai" style="flex:1">💵 Tunai</button><button type="button" data-m="Transfer" style="flex:1" class="on">🏦 Transfer</button></div>
      <div class="row"><label class="f grow">Tanggal bayar<input type="date" id="gbT" value="${tglBayar}" max="${today()}"></label><label class="f grow">Catatan<input type="text" id="gbK" maxlength="200"></label></div>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="gbOk" type="button">Bayar gaji</button></div>`, m => {
    const hitung = () => {
      const bonus = num($("#gbB", m).value) || 0, potong = Math.min(num($("#gbP", m).value) || 0, r.hutang), kotor = r.kotor + bonus;
      $("#gbHit", m).innerHTML = `<div class="li"><div class="main"><b>Gaji kotor</b></div><b class="num">${rp(kotor)}</b></div>
        ${potong ? `<div class="li"><div class="main">Potong kasbon <span class="small muted">sisa hutang jadi ${rp(r.hutang - potong)}</span></div><b class="num" style="color:var(--bad)">−${rp(potong)}</b></div>` : ""}
        <div class="li"><div class="main"><b>Gaji bersih diterima</b></div><b class="num" style="font-size:18px">${rp(kotor - potong)}</b></div>`;
    };
    hitung(); $("#gbB", m).oninput = hitung; $("#gbP", m).oninput = hitung;
    $$("#gbM button", m).forEach(b => b.onclick = () => { metode = b.dataset.m; $$("#gbM button", m).forEach(x => x.classList.toggle("on", x === b)); });
    $("#gbOk", m).onclick = e => coba(async () => {
      const g = await api("POST", "/api/gaji/bayar", { user_id: r.user_id, periode_dari: G.dari, bonus: num($("#gbB", m).value) || 0, bonus_ket: $("#gbBK", m).value.trim(),
        potong_hutang: num($("#gbP", m).value) || 0, metode, tgl: $("#gbT", m).value, ket: $("#gbK", m).value.trim() });
      closeModal(); toast(`Gaji ${r.nama} dibayar ${rp(g.bersih)} (${metode})`);
      const G2 = await api("GET", `/api/gaji?tgl=${G.dari}`); vGaji();
      const r2 = G2.rows.find(x => x.user_id === r.user_id); if (r2) slipGaji(G2, r2);
    }, e.target);
  });
}
function slipGajiLines(G, r){
  const w = lebar(), garis = "-".repeat(w), L = [], b = r.bayar || {};
  L.push({ t: center(B.toko.nama_toko, w), b: 1 }, { t: center("SLIP GAJI", w), b: 1 }, { t: garis });
  L.push({ t: lr("Nama", r.nama, w) }, { t: lr("Periode", tglPendek(G.dari) + "-" + tglPendek(G.sampai), w) }, { t: lr("Hadir", r.hadir + " hari", w) }, { t: garis });
  L.push({ t: lr("Gaji pokok", angka(r.pokok), w) });
  (r.tambahanDetail || []).forEach(t => L.push({ t: lr(t.ket, angka(t.nominal), w) }));
  L.push({ t: lr(`Insentif produksi ${fq(r.qty || 0)}pcs`, angka(r.ins_produksi), w) });
  if (r.ins_lain) L.push({ t: lr("Insentif lain", angka(r.ins_lain), w) });
  if (r.lembur_menit) L.push({ t: lr("Lembur " + jamMenit(r.lembur_menit), angka(r.lembur), w) });
  if (r.bonus) { L.push({ t: lr("Bonus", angka(r.bonus), w) }); if (b.bonus_ket) wrap("  " + b.bonus_ket, w).forEach(l => L.push({ t: l })); }
  L.push({ t: garis }, { t: lr("GAJI KOTOR", "Rp" + angka(r.kotor), w), b: 1 });
  if (r.potong_hutang) L.push({ t: lr("Potong kasbon", "-" + angka(r.potong_hutang), w) });
  L.push({ t: lr("GAJI BERSIH", "Rp" + angka(r.bersih), w), b: 1 }, { t: garis });
  if (r.bayar) L.push({ t: lr("Dibayar " + tglPendek(b.tgl), b.metode, w) });
  if (r.hutang) L.push({ t: lr("Sisa hutang", "Rp" + angka(r.hutang), w) });
  if (b.ket) wrap(b.ket, w).forEach(l => L.push({ t: l }));
  L.push({ t: "" }, { t: lr("Penerima", "Dibayar oleh", w) }, { t: "" }, { t: "" }, { t: lr("(" + r.nama + ")", "(" + (b.oleh || B.me.nama) + ")", w) });
  return L;
}
function slipGaji(G, r){
  const L = slipGajiLines(G, r);
  modal(`<h3>Slip gaji ${esc(r.nama)}</h3><pre class="receipt-prev">${esc(L.map(l => l.t).join("\n"))}</pre>
    <div class="actions"><button class="btn" data-close>Tutup</button><button class="btn pri" id="sgP">Cetak slip</button></div>`, m => $("#sgP", m).onclick = () => cetakBaris(L));
}

/* ================= PRODUKSI & INSENTIF ================= */
let pPer = null, pOleh = null;
/** Keterangan insentif per catatan produksi: besar (tarif umum ke atas) atau kecil (barang murah, mis. Rp500). */
function lencanaInsentif(tarif){
  tarif = Number(tarif) || 0;
  if (!tarif) return `<span class="pill mut ins-lencana">tanpa insentif</span>`;
  const besar = tarif >= (Number(B.toko.insentif) || 0);
  return `<span class="pill ins-lencana ${besar ? "ins-besar" : "ins-kecil"}" title="${besar ? "Insentif besar" : `Insentif kecil: harga jual di bawah ${rp(B.toko.ins_murah_batas ?? 50000)}`}">${besar ? "💰 Insentif besar" : "🪙 Insentif kecil"} · ${rp(tarif)}</span>`;
}
/** Daftarkan produk baru langsung dari form produksi (mis. produk musiman Hari Guru), lalu isi ke baris produksinya. */
function produkBaruCepat(namaAwal, inputBaris){
  namaAwal = String(namaAwal || "").replace(/^RG\d+\s*·\s*/i, "").trim().toUpperCase();
  modal(`<div class="modal-kepala"><h3>🆕 Produk baru</h3>${tombolTutup()}</div>
    <p class="small muted" style="margin:0 0 6px">${namaAwal ? `"${esc(namaAwal)}" belum ada di daftar produk. ` : ""}Daftarkan dulu supaya bisa dicatat di produksi &amp; dijual di kasir.${isAdmin() ? "" : " Admin akan diberi tahu untuk mengecek harganya."}</p>
    <div class="stack">
      <label class="f">Nama produk<input type="text" id="pbN" value="${esc(namaAwal)}" placeholder="Contoh: BUKET HARI GURU 50K" autocomplete="off"></label>
      <label class="f">Harga jual (Rp)<input type="number" id="pbH" min="0" step="1000" inputmode="numeric" placeholder="Contoh: 50000"></label>
      <label class="f">Kategori<select id="pbK">${B.kategori.map(k => `<option>${k}</option>`).join("")}</select></label>
      <div class="small muted" id="pbIns"></div>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="pbOk" type="button">Daftarkan</button></div>`, m => {
    const tebak = () => { $("#pbK", m).value = tebakKategori($("#pbN", m).value || ""); };
    const ins = () => { const h = num($("#pbH", m).value) || 0, t = h && h < (B.toko.ins_murah_batas ?? 50000) ? (B.toko.ins_murah ?? 500) : B.toko.insentif;
      $("#pbIns", m).innerHTML = h ? `Insentif produksi: <b>${rp(t)}</b>/pcs (${t < B.toko.insentif ? "insentif kecil" : "insentif besar"})` : ""; };
    tebak(); $("#pbN", m).oninput = tebak; $("#pbH", m).oninput = ins;
    setTimeout(() => (namaAwal ? $("#pbH", m) : $("#pbN", m)).focus(), 50);
    $("#pbOk", m).onclick = e => coba(async () => {
      const nama = $("#pbN", m).value.trim(), harga = num($("#pbH", m).value) || 0;
      if (!nama) return toast("Isi nama produk"); if (!harga) return toast("Isi harga jual");
      const p = await api("POST", "/api/produk/cepat", { nama, harga, kategori: $("#pbK", m).value });
      await muatUlang();
      const dl = $("#prodList"); if (dl) dl.innerHTML = B.produk.map(x => `<option value="${x.kode} · ${esc(x.nama)}">`).join("");
      if (inputBaris) inputBaris.value = `${p.kode} · ${p.nama}`;
      closeModal();
      toast(p.sudahAda ? `${p.nama} ternyata sudah terdaftar (${p.kode}) — dipakai` : `${p.kode} · ${p.nama} terdaftar. Isi jumlahnya lalu Simpan produksi.`);
      const q = inputBaris?.closest(".prow")?.querySelector(".pQ"); if (q) { q.focus(); q.select(); }
    }, e.target);
  });
}
async function vProduksi(){
  if (!pPer) pPer = periodeDari(today(), B.toko.periode_mulai);
  const [a, b] = pPer;
  const pembuatList = B.staf;
  if (!pOleh || !pembuatList.some(s => s.id === pOleh)) pOleh = isAdmin() ? (pembuatList.find(s => s.peran === "karyawan")?.id ?? B.me.id) : B.me.id;
  $("#main").innerHTML = `
    <div class="view-head"><h2>Produksi karyawan</h2></div>
    <div class="grid2" style="align-items:start">
      <section class="panel stack">
        <h3 style="font-size:17px">Catat hasil produksi</h3>
        <div class="row"><label class="f grow">Tanggal<input type="date" id="pT" value="${today()}" max="${today()}"></label><label class="f grow">Pembuat<select id="pO">${pembuatList.map(s => `<option value="${s.id}" ${s.id === pOleh ? "selected" : ""}>${esc(s.nama)}</option>`).join("")}</select></label></div>
        <div id="pRows" class="stack"></div>
        <div class="row" style="gap:8px"><button class="btn sm" id="pAddRow" type="button">+ Baris lagi</button><button class="btn sm" id="pBaru" type="button">🆕 Produk baru (belum terdaftar)</button></div>
        <label class="row small"><input type="checkbox" id="pStok" checked> Tambahkan ke stok ready (restock)</label>
        <p class="small muted" style="margin:0">Matikan centang untuk pesanan yang langsung diambil pelanggan (sudah dijual sebagai PRODUKSI di kasir), supaya stok tidak dobel.</p>
        <button class="btn pri big" id="pSave" type="button">Simpan produksi</button>
        <datalist id="prodList">${B.produk.map(x => `<option value="${x.kode} · ${esc(x.nama)}">`).join("")}</datalist>
        <hr class="sep">
        <h3 style="font-size:17px">Insentif lain</h3>
        <div class="seg" id="ilJ" style="display:flex;flex-wrap:wrap">${Object.entries(JENIS_LAIN).map(([k, t], i) => `<button type="button" data-j="${k}" style="flex:1" class="${i ? "" : "on"}">${t}</button>`).join("")}</div>
        <div class="row"><label class="f grow">Tanggal<input type="date" id="ilT" value="${today()}" max="${today()}"></label><label class="f grow">Karyawan<select id="ilU">${pembuatList.map(s => `<option value="${s.id}" ${s.id === pOleh ? "selected" : ""}>${esc(s.nama)}</option>`).join("")}</select></label></div>
        <div class="row">${isAdmin() ? `<label class="f" style="width:140px">Nominal (Rp)<input type="number" id="ilN" min="0" step="500" inputmode="numeric"></label>` : ""}<label class="f grow">Keterangan<input type="text" id="ilK" placeholder="Contoh: antar ke Jatibarang / video reels"></label></div>
        <button class="btn pri" id="ilSave" type="button">Simpan insentif lain</button>
      </section>
      <section class="stack" style="min-width:0">
        <div class="row"><button class="btn sm" id="pPrev" type="button" aria-label="Periode sebelumnya">‹</button><div style="flex:1;text-align:center"><div class="small muted" style="text-transform:uppercase;letter-spacing:.05em;font-weight:700">Periode insentif</div><b>${tglID(a)} – ${tglID(b)}</b></div><button class="btn sm" id="pNext" type="button" aria-label="Periode berikutnya">›</button></div>
        <div id="pRekap"><div class="empty">Memuat…</div></div>
      </section>
    </div>
    <h3 style="font-size:17px;margin:22px 0 10px">Catatan produksi periode ini</h3>
    <div id="pLog"><div class="empty">Memuat…</div></div>
    <h3 style="font-size:17px;margin:22px 0 10px">Catatan insentif lain periode ini</h3>
    <div id="ilLog"><div class="empty">Memuat…</div></div>`;
  let ilJenis = "kurir";
  const tarifLain = j => Number(B.toko["ins_" + j]) || 0;
  const isiNominal = () => { if ($("#ilN")) $("#ilN").value = tarifLain(ilJenis) || ""; };
  isiNominal();
  $$("#ilJ button").forEach(bt => bt.onclick = () => { ilJenis = bt.dataset.j; $$("#ilJ button").forEach(x => x.classList.toggle("on", x === bt)); isiNominal(); });
  $("#ilSave").onclick = e => {
    const tgl = $("#ilT").value || today(), nominal = $("#ilN") ? num($("#ilN").value) : null;
    if (isAdmin() && !nominal) return toast("Isi nominal insentif");
    coba(async () => {
      await api("POST", "/api/insentif-lain", { tgl, user_id: +$("#ilU").value, jenis: ilJenis, nominal, ket: $("#ilK").value.trim() });
      toast(`${JENIS_LAIN[ilJenis].replace(/^\S+ /, "")}${nominal ? " " + rp(nominal) : ""} dicatat`);
      pPer = periodeDari(tgl, B.toko.periode_mulai); vProduksi();
    }, e.target);
  };
  const addRow = () => {
    const d = document.createElement("div"); d.className = "row prow";
    d.innerHTML = `<label class="f grow">Produk<input type="text" class="pI" list="prodList" placeholder="Ketik nama, kode, atau scan" autocomplete="off"></label><label class="f" style="width:80px">Qty<input type="number" class="pQ" value="1" min="0" step="1" inputmode="numeric"></label>`;
    $("#pRows").appendChild(d);
  };
  addRow();
  $("#pAddRow").onclick = addRow;
  $("#pBaru").onclick = () => { const kosong = $$(".prow .pI").find(i => !i.value.trim()); if (!kosong) addRow(); produkBaruCepat("", kosong || $$(".prow .pI").pop()); };
  $("#pO").onchange = e => pOleh = +e.target.value;
  $("#pPrev").onclick = () => { pPer = geserPeriode(a, -1, B.toko.periode_mulai); vProduksi(); };
  $("#pNext").onclick = () => { pPer = geserPeriode(a, 1, B.toko.periode_mulai); vProduksi(); };
  $("#pSave").onclick = e => {
    const items = [];
    for (const r of $$(".prow")) {
      const v = $(".pI", r).value.trim(), q = num($(".pQ", r).value); if (!v) continue;
      const kode = v.split("·")[0].trim().toUpperCase(), x = B.produk.find(p => p.kode === kode) || cariScan(v)?.x;
      if (!x || !B.produk.includes(x)) return produkBaruCepat(v, $(".pI", r));
      if (!q) return toast(`Isi jumlah untuk ${x.nama}`);
      items.push({ product_id: x.id, qty: q });
    }
    if (!items.length) return toast("Isi minimal satu produk");
    const tgl = $("#pT").value || today();
    coba(async () => {
      await api("POST", "/api/produksi", { tgl, pembuat_id: +$("#pO").value, restock: $("#pStok").checked, items });
      toast(`${items.reduce((t, i) => t + i.qty, 0)} produk dicatat`);
      pPer = periodeDari(tgl, B.toko.periode_mulai); await muatUlang(); vProduksi();
    }, e.target);
  };
  coba(async () => {
    const [rek, log, lain] = await Promise.all([isAdmin() ? api("GET", `/api/insentif?tgl=${a}`) : null, api("GET", `/api/produksi?dari=${a}&sampai=${b}`), api("GET", `/api/insentif-lain?dari=${a}&sampai=${b}`)]);
    if (view !== "produksi") return;
    if (!isAdmin()) {
      const saya = log.filter(x => x.pembuat_id === B.me.id).reduce((t, x) => t + x.qty, 0);
      $("#pRekap").innerHTML = `<div class="kpis"><div class="kpi"><div class="l">Produksi saya periode ini</div><div class="v num">${fq(saya)} pcs</div></div></div>
        <p class="small muted" style="margin:8px 0 0">Rincian insentif & gaji hanya bisa dilihat admin.</p>`;
    }
    const rows = rek ? rek.rows : [];
    if (rek) {
    const totQ = rows.reduce((x, r) => x + r.qty, 0), totI = rows.reduce((x, r) => x + r.total, 0);
    $("#pRekap").innerHTML = `<div class="kpis" style="margin-bottom:10px"><div class="kpi"><div class="l">${isAdmin() ? "Total produksi" : "Produksi saya"}</div><div class="v num">${fq(totQ)}</div></div><div class="kpi"><div class="l">${isAdmin() ? "Total insentif" : "Insentif saya"}</div><div class="v num">${rp(totI)}</div></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>Nama</th><th class="r">Produksi</th><th class="r">Lain</th><th class="r">Lembur</th><th class="r">Total</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${esc(r.nama)}</b></td><td class="r num">${r.qty ? `${rp(r.insentif)}<div class="small muted">${fq(r.qty)} pcs</div>` : "-"}</td>
        <td class="r num">${r.lain ? rp(r.lain) : "-"}</td><td class="r num">${r.lembur_menit ? `${r.lembur_rp ? rp(r.lembur_rp) : ""}<div class="small muted">${jamMenit(r.lembur_menit)}</div>` : "-"}</td>
        <td class="r num" style="font-weight:700">${rp(r.total)}</td>
        <td>${r.bayar ? `<span class="pill ok">DIBAYAR</span><div class="small muted">${tglPendek(r.bayar.tgl)}${r.bayar.nominal !== r.total ? " · " + rp(r.bayar.nominal) : ""}</div>` : r.total ? `<span class="pill warn">BELUM</span>` : ""}</td>
        <td class="r" style="white-space:nowrap">${r.qty || r.total ? `<button class="btn sm" data-slip="${r.pembuat_id}" type="button">Slip</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">Belum ada data.</td></tr>`}
      </tbody></table></div>
      ${rek.lemburTersedia === false ? `<p class="note" style="margin:8px 0 0">Lembur belum ikut dihitung: data absen ada di server pusat dan perangkat ini sedang offline.</p>` : ""}
      <p class="small" style="margin:8px 0 0">Insentif & lembur dibayarkan bersama gaji tanggal ${B.toko.periode_mulai} lewat menu <a href="#gaji" id="keGaji"><b>Gaji</b></a>.</p>
      <p class="small muted" style="margin:4px 0 0">Total = insentif produksi + insentif lain + lembur (${B.toko.lembur_per_jam ? rp(B.toko.lembur_per_jam) + "/jam" : "upah lembur belum diatur"}). Tarif ${rp(B.toko.insentif)} per produk (harga jual di bawah ${rp(B.toko.ins_murah_batas ?? 50000)}: ${rp(B.toko.ins_murah ?? 500)}), periode tanggal ${B.toko.periode_mulai} s/d ${B.toko.periode_mulai - 1 || "akhir bulan"}.${isAdmin() ? " Ubah di Pengaturan; tarif khusus per produk diisi di menu Stok." : ""}</p>`;
    $$("[data-slip]").forEach(bt => bt.onclick = () => slipInsentif(rek, rows.find(r => r.pembuat_id === +bt.dataset.slip)));
    $("#keGaji").onclick = e => { e.preventDefault(); gPer = pPer; pindah("gaji"); };
    }
    $("#pLog").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Tanggal</th><th>Barang</th><th class="r">Qty</th><th>Pembuat</th>${isAdmin() ? `<th class="r">Insentif</th>` : ""}<th></th></tr></thead><tbody>
      ${log.length ? log.map(x => { const bolehHapus = !x.dibayar && (isAdmin() || (x.user_id === B.me.id && x.tgl === today()));
        return `<tr><td class="small">${tglPendek(x.tgl)}</td><td>${esc(x.nama)} <span class="code">${x.kode || ""}</span>${x.restock ? "" : ' <span class="pill mut">pesanan</span>'} ${lencanaInsentif(x.tarif)}</td><td class="r num">${fq(x.qty)}</td><td>${esc(x.pembuat)}</td>${isAdmin() ? `<td class="r num">${rp(x.qty * x.tarif)}</td>` : ""}
          <td class="r" style="white-space:nowrap">${bolehHapus ? `<button class="btn sm" data-ubah="${x.id}" type="button">Ubah</button> <button class="btn ghost sm" data-del="${x.id}" type="button">Hapus</button>` : x.dibayar ? `<span class="small muted">dibayar</span>` : ""}</td></tr>`; }).join("")
        : `<tr><td colspan="6" class="empty">Belum ada catatan produksi di periode ini.</td></tr>`}</tbody></table></div>`;
    $$("[data-ubah]").forEach(bt => bt.onclick = () => ubahProduksi(log.find(p => p.id === +bt.dataset.ubah)));
    $$("[data-del]").forEach(bt => bt.onclick = () => { const x = log.find(p => p.id === +bt.dataset.del);
      konfirmasi("Hapus catatan produksi?", `${x.nama} ×${fq(x.qty)} oleh ${x.pembuat}.${x.restock ? " Stok ready ikut dikurangi." : ""}`, "Hapus",
        () => coba(async () => { await api("DELETE", `/api/produksi/${x.id}`); await muatUlang(); vProduksi(); })); });
    $("#ilLog").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Karyawan</th><th>Keterangan</th>${isAdmin() ? `<th class="r">Nominal</th>` : ""}<th></th></tr></thead><tbody>
      ${lain.length ? lain.map(x => { const bolehHapus = !x.dibayar && (isAdmin() || (x.oleh_id === B.me.id && x.tgl === today()));
        return `<tr><td class="small">${tglPendek(x.tgl)}</td><td>${JENIS_LAIN[x.jenis] || esc(x.jenis)}</td><td>${esc(x.nama)}</td><td class="small">${esc(x.ket || "")}</td>${isAdmin() ? `<td class="r num">${rp(x.nominal)}</td>` : ""}<td class="r">${bolehHapus ? `<button class="btn ghost sm" data-del-lain="${x.id}" type="button">Hapus</button>` : ""}</td></tr>`; }).join("")
        : `<tr><td colspan="6" class="empty">Belum ada insentif lain di periode ini.</td></tr>`}</tbody></table></div>`;
    $$("[data-del-lain]").forEach(bt => bt.onclick = () => { const x = lain.find(p => p.id === +bt.dataset.delLain);
      konfirmasi("Hapus insentif lain?", `${(JENIS_LAIN[x.jenis] || x.jenis).replace(/^\S+ /, "")}${x.nominal != null ? " " + rp(x.nominal) : ""} untuk ${x.nama}.`, "Hapus",
        () => coba(async () => { await api("DELETE", `/api/insentif-lain/${x.id}`); vProduksi(); })); });
  });
}
/** Ubah catatan produksi yang salah input: produk, pembuat, atau jumlah (stok ready ikut dikoreksi). */
function ubahProduksi(x){
  if (!x) return;
  modal(`<h3>Ubah catatan produksi</h3><p class="small muted" style="margin:0">${tglID(x.tgl)}${x.restock ? " · stok ready ikut dikoreksi otomatis" : ""}</p>
    <div class="stack">
      <label class="f">Produk<input type="text" id="upI" list="prodList" value="${x.kode ? esc(x.kode + " · " + x.nama) : esc(x.nama)}" autocomplete="off" ${x.kode ? "" : "disabled"}></label>
      ${x.kode ? "" : `<p class="small muted" style="margin:0">Barang custom dari kasir: nama barang tidak bisa diganti di sini, tapi pembuat & jumlahnya bisa.</p>`}
      <div class="row"><label class="f grow">Pembuat<select id="upO">${B.staf.map(s => `<option value="${s.id}" ${s.id === x.pembuat_id ? "selected" : ""}>${esc(s.nama)}</option>`).join("")}</select></label>
        <label class="f" style="width:100px">Qty<input type="number" id="upQ" value="${x.qty}" min="0" step="1" inputmode="numeric"></label></div>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="upOk" type="button">Simpan perubahan</button></div>`, m => {
    $("#upOk", m).onclick = e => {
      const body = { pembuat_id: +$("#upO", m).value, qty: num($("#upQ", m).value) };
      if (!body.qty) return toast("Isi jumlah");
      if (x.kode) {
        const v = $("#upI", m).value.trim(), kode = v.split("·")[0].trim().toUpperCase();
        const pr = B.produk.find(p => p.kode === kode) || cariScan(v)?.x;
        if (!pr || !B.produk.includes(pr)) return toast(`Produk "${v}" tidak ditemukan. Pilih dari daftar.`);
        body.product_id = pr.id;
      }
      coba(async () => { await api("PUT", `/api/produksi/${x.id}`, body); closeModal(); toast("Catatan produksi diubah"); await muatUlang(); vProduksi(); }, e.target);
    };
  });
}
function slipLines(rek, r){
  const w = lebar(), garis = "-".repeat(w), L = [];
  L.push({ t: center(B.toko.nama_toko, w), b: 1 }, { t: center("SLIP INSENTIF", w), b: 1 }, { t: garis });
  L.push({ t: lr("Nama", r.nama, w) }, { t: lr("Periode", tglPendek(rek.dari) + "-" + tglPendek(rek.sampai), w) }, { t: garis });
  r.detail.forEach(x => { wrap(x.nama, w).forEach(l => L.push({ t: l })); L.push({ t: lr(`  ${fq(x.qty)} x ${angka(x.tarif)}`, angka(x.qty * x.tarif), w) }); });
  if (r.qty) L.push({ t: garis }, { t: lr("Produksi " + fq(r.qty) + " pcs", "Rp" + angka(r.insentif), w) });
  if (r.lain) { L.push({ t: garis }); (r.lainDetail || []).forEach(d => L.push({ t: lr(`${d.label} ${d.kali}x`, "Rp" + angka(d.nominal), w) })); }
  if (r.lembur_menit) L.push({ t: garis }, { t: lr("Lembur " + jamMenit(r.lembur_menit), "Rp" + angka(r.lembur_rp || 0), w) });
  L.push({ t: garis }, { t: lr("TOTAL INSENTIF", "Rp" + angka(r.total ?? r.insentif), w), b: 1 });
  if (r.bayar) { L.push({ t: lr("Dibayar " + tglPendek(r.bayar.tgl), "Rp" + angka(r.bayar.nominal), w) }); if (r.bayar.ket) wrap(r.bayar.ket, w).forEach(l => L.push({ t: l })); }
  L.push({ t: garis }, { t: "" }, { t: lr("Penerima", "Dibayar oleh", w) }, { t: "" }, { t: "" }, { t: lr("(" + r.nama + ")", "(" + (r.bayar?.oleh || B.me.nama) + ")", w) });
  return L;
}
function slipInsentif(rek, r){
  const L = slipLines(rek, r);
  modal(`<h3>Slip insentif ${esc(r.nama)}</h3><pre class="receipt-prev">${esc(L.map(l => l.t).join("\n"))}</pre>
    <div class="actions"><button class="btn" data-close>Tutup</button><button class="btn pri" id="slipP">Cetak slip</button></div>`, m => $("#slipP", m).onclick = () => cetakBaris(L));
}
function bayarInsentif(rek, r){
  modal(`<h3>Bayar insentif ${esc(r.nama)}</h3>
    <p class="muted">Periode ${tglID(rek.dari)} – ${tglID(rek.sampai)}</p>
    <div class="list">
      <div class="li"><div class="main">Insentif produksi <span class="small muted">${fq(r.qty)} pcs</span></div><b class="num">${rp(r.insentif)}</b></div>
      ${(r.lainDetail || []).map(d => `<div class="li"><div class="main">${esc(d.label)} <span class="small muted">${d.kali}×</span></div><b class="num">${rp(d.nominal)}</b></div>`).join("")}
      ${r.lembur_menit ? `<div class="li"><div class="main">Lembur <span class="small muted">${jamMenit(r.lembur_menit)}</span></div><b class="num">${rp(r.lembur_rp)}</b></div>` : ""}
      <div class="li"><div class="main"><b>Total</b></div><b class="num">${rp(r.total)}</b></div>
    </div>
    <div class="stack">
      <label class="f">Nominal dibayar<input type="number" id="bN" value="${r.total}" min="0" step="500" inputmode="numeric"></label>
      <label class="f">Tanggal bayar<input type="date" id="bT" value="${today()}"></label>
      <label class="f">Catatan (bonus, potongan, dll)<input type="text" id="bK"></label>
      <label class="row small"><input type="checkbox" id="bE" checked> Catat juga di Pengeluaran (kategori Insentif Produksi)</label>
      <p class="note">Setelah ditandai dibayar, catatan produksi & insentif lain ${esc(r.nama)} di periode ini terkunci.</p>
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="bOk">Tandai sudah dibayar</button></div>`, m => {
      $("#bOk", m).onclick = e => coba(async () => {
        await api("POST", "/api/insentif/bayar", { pembuat_id: r.pembuat_id, periode_dari: rek.dari, nominal: num($("#bN", m).value), tgl: $("#bT", m).value, ket: $("#bK", m).value, catat_pengeluaran: $("#bE", m).checked });
        closeModal(); toast(`Insentif ${r.nama} tercatat dibayar`); vProduksi();
      }, e.target);
    });
}

/* ================= STOK ================= */
let sJenis = "produk", sQ = "", sFil = "SEMUA", sKat = "SEMUA", sUbah = false, sBaru = {};
function vStok(){
  const isP = sJenis === "produk", arr = isP ? B.produk : B.bahan;
  const kats = ["SEMUA", ...new Set(arr.map(x => x.kategori).filter(Boolean))];
  if (!kats.includes(sKat)) sKat = "SEMUA";
  $("#main").innerHTML = `
    <div class="view-head"><h2>Stok</h2>
      <div class="seg" id="sJ"><button type="button" data-j="produk" class="${isP ? "on" : ""}">Produk jadi</button><button type="button" data-j="bahan" class="${!isP ? "on" : ""}">Bahan baku</button></div>
      <span class="sp"></span>${isAdmin() && !sUbah && arr.some(x => x.stok < 0) ? `<button class="btn danger" id="sMinus" type="button">🧹 Nolkan ${arr.filter(x => x.stok < 0).length} stok minus</button>` : ""}${isAdmin() ? `<button class="btn ${sUbah ? "pri" : ""}" id="sUbahBtn" type="button">✏️ ${sUbah ? "Sedang ubah stok" : "Ubah stok manual"}</button>` : ""}<button class="btn" id="sLbl" type="button">Cetak label barcode</button>${isAdmin() ? `<button class="btn pri" id="sAdd" type="button">+ ${isP ? "Produk" : "Bahan"} baru</button>` : ""}</div>
    ${sUbah ? `<div class="panel stok-ubah-bar"><div class="row" style="align-items:center">
      <span style="flex:1" class="small">Ketik stok baru di kolom <b>Stok</b>. Yang diubah ditandai kuning. <span id="sJml"></span></span>
      <button class="btn sm" id="sNol" type="button">Nolkan yang tampil</button><button class="btn sm" id="sBatal" type="button">Batal</button><button class="btn sm pri" id="sSimpan" type="button">Simpan stok</button></div></div>` : ""}
    <div id="sKpi" class="kpis" style="margin-bottom:12px"></div>
    <div class="row" style="margin-bottom:12px">
      <input type="search" id="sQ" placeholder="Cari nama, kode, atau barcode…" value="${esc(sQ)}" style="flex:1 1 200px">
      <select id="sKat" style="width:auto;max-width:200px">${kats.map(k => `<option ${k === sKat ? "selected" : ""} value="${esc(k)}">${k === "SEMUA" ? "Semua kategori" : esc(k)}</option>`).join("")}</select>
      <select id="sFil" style="width:auto">${["SEMUA", "AMAN", "SEDIKIT", "HABIS", "MINUS"].map(f => `<option ${f === sFil ? "selected" : ""} value="${f}">${f === "SEMUA" ? "Semua status" : f === "MINUS" ? "Stok minus" : "Stok " + f.toLowerCase()}</option>`).join("")}</select>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Kode</th><th>Nama</th><th>Barcode</th><th>Kategori</th><th class="r">Harga</th><th class="r">Stok</th><th>Status</th></tr></thead><tbody id="sBody"></tbody></table></div>
    <p class="small muted">Ketuk baris untuk ${isAdmin() ? "mengubah data dan melihat riwayat stok" : "melihat riwayat stok"}.</p>`;
  $$("#sJ button").forEach(b => b.onclick = () => { sJenis = b.dataset.j; sKat = "SEMUA"; vStok(); });
  $("#sQ").oninput = e => { sQ = e.target.value; drawStok(); };
  $("#sKat").onchange = e => { sKat = e.target.value; drawStok(); };
  $("#sFil").onchange = e => { sFil = e.target.value; drawStok(); };
  if ($("#sAdd")) $("#sAdd").onclick = () => editItem(sJenis, null);
  if ($("#sMinus")) $("#sMinus").onclick = () => {
    const minus = arr.filter(x => x.stok < 0), jenis = sJenis, nama = isP ? "produk jadi" : "bahan baku";
    konfirmasi(`Nolkan ${minus.length} stok minus?`, `Stok ${nama} yang minus (${minus.slice(0, 6).map(x => `${x.nama} ${fq(x.stok)}`).join(", ")}${minus.length > 6 ? ", …" : ""}) dijadikan 0 untuk mulai baru. Tercatat di riwayat stok sebagai opname, stok lain tidak berubah.`, "Nolkan & mulai baru", () => coba(async () => {
      await api("POST", "/api/opname", { jenis, ket: "Mulai baru: stok minus dinolkan", items: minus.map(x => ({ id: x.id, fisik: 0 })) });
      await muatUlang(); toast(`${minus.length} stok ${nama} minus dinolkan`); if (view === "stok") vStok();
    }));
  };
  if ($("#sUbahBtn")) $("#sUbahBtn").onclick = () => { if (sUbah && Object.keys(sBaru).length && !confirm("Batalkan perubahan stok yang belum disimpan?")) return; sUbah = !sUbah; sBaru = {}; vStok(); };
  if (sUbah) {
    $("#sBatal").onclick = () => { sUbah = false; sBaru = {}; vStok(); };
    $("#sNol").onclick = () => { $$("#sBody input.sIn").forEach(i => { i.value = 0; i.dispatchEvent(new Event("input")); }); };
    $("#sSimpan").onclick = e => {
      const items = Object.entries(sBaru).map(([id, v]) => ({ id: +id, fisik: v }));
      if (!items.length) return toast("Belum ada stok yang diubah");
      coba(async () => {
        for (let i = 0; i < items.length; i += 1500) await api("POST", "/api/opname", { jenis: sJenis, ket: "Ubah stok manual", items: items.slice(i, i + 1500) });
        toast(`${items.length} stok ${sJenis === "produk" ? "produk" : "bahan"} diperbarui`); sUbah = false; sBaru = {}; await muatUlang(); vStok();
      }, e.target);
    };
  }
  $("#sLbl").onclick = () => modalLabel();
  drawStok();
}
function drawStok(){
  const isP = sJenis === "produk", arr = isP ? B.produk : B.bahan, q = sQ.trim().toUpperCase();
  const list = arr.filter(x => (!q || x.nama.toUpperCase().includes(q) || x.kode.includes(q) || (x.barcode || "").includes(q)) && (sKat === "SEMUA" || x.kategori === sKat) && (sFil === "SEMUA" || (sFil === "MINUS" ? x.stok < 0 : statusStok(x.stok, x.stok_min)[0] === sFil)));
  const nilai = arr.reduce((a, x) => a + Math.max(0, x.stok) * (isP ? (x.hpp ?? 0) : x.harga), 0);
  const sedikit = arr.filter(x => x.stok > 0 && x.stok <= (x.stok_min || 0)).length, minus = arr.filter(x => x.stok < 0).length;
  $("#sKpi").innerHTML = `<div class="kpi"><div class="l">Jumlah item</div><div class="v num">${arr.length}</div></div>${isAdmin() || !isP ? `<div class="kpi"><div class="l">${isP ? "Nilai stok (HPP)" : "Nilai aset bahan"}</div><div class="v num">${rp(nilai)}</div></div>` : ""}<div class="kpi"><div class="l">Stok sedikit</div><div class="v num" style="color:var(--warn)">${sedikit}</div></div><div class="kpi"><div class="l">Stok minus</div><div class="v num" style="color:var(--bad)">${minus}</div></div>`;
  $("#sBody").innerHTML = list.length ? list.map(x => { const [st, cl] = statusStok(x.stok, x.stok_min); return `<tr class="click" data-id="${x.id}"><td class="code">${x.kode}</td><td>${esc(x.nama)}${isP && !x.aktif ? ' <span class="pill mut">nonaktif</span>' : ""}</td><td class="code">${esc(x.barcode || "")}</td><td class="small muted">${esc(x.kategori || "-")}</td><td class="r num">${x.harga ? rp(x.harga) : "-"}</td>${sUbah ? `<td class="r"><input type="number" class="sIn num ${sBaru[x.id] != null ? "berubah" : ""}" data-id="${x.id}" data-lama="${x.stok}" value="${sBaru[x.id] ?? x.stok}" step="any" inputmode="decimal" style="width:96px;text-align:right" aria-label="Stok ${esc(x.nama)}"></td>` : `<td class="r num" style="font-weight:700;${x.stok < 0 ? "color:var(--bad)" : ""}">${fq(x.stok)}</td>`}<td><span class="pill ${cl}">${st}</span></td></tr>`; }).join("") : `<tr><td colspan="7" class="empty">Tidak ada data yang cocok.</td></tr>`;
  $$("#sBody tr.click").forEach(r => r.onclick = e => { if (sUbah) return; bukaItem(sJenis, +r.dataset.id); });
  if (sUbah) {
    const hitungUbah = () => { const n = Object.keys(sBaru).length; const j = $("#sJml"); if (j) j.innerHTML = n ? `<b>${n} barang diubah</b>` : ""; };
    $$("#sBody input.sIn").forEach(i => {
      i.onclick = e => e.stopPropagation();
      i.oninput = () => { const v = i.value === "" ? null : Number(i.value);
        if (v == null || !isFinite(v) || v === Number(i.dataset.lama)) delete sBaru[i.dataset.id]; else sBaru[i.dataset.id] = v;
        i.classList.toggle("berubah", sBaru[i.dataset.id] != null); hitungUbah(); };
    });
    hitungUbah();
  }
}
const bukaItem = (jenis, id) => isAdmin() ? editItem(jenis, id) : riwayatItem(jenis, id);
const TIPE_LABEL = { masuk: "Masuk", keluar: "Keluar", opname: "Opname", koreksi: "Koreksi", jual: "Terjual", batal: "Batal jual", produksi: "Produksi", hapus_produksi: "Hapus produksi" };
async function riwayatItem(jenis, id){
  const x = (jenis === "produk" ? prodBy : bahanBy)(id); if (!x) return;
  const rows = await coba(() => api("GET", `/api/riwayat-stok?tipe=masuk,keluar,opname,koreksi,jual,batal,produksi,hapus_produksi&jenis=${jenis}&item_id=${id}&limit=100`));
  if (!rows) return;
  modal(`<h3>${esc(x.nama)}</h3><p class="muted small">${x.kode} · stok sekarang <b>${fq(x.stok)}</b>${x.barcode ? " · barcode " + esc(x.barcode) : ""}</p>
    <div class="tbl-wrap" style="max-height:55vh;overflow:auto"><table><thead><tr><th>Tanggal</th><th>Jenis</th><th class="r">Ubah</th><th class="r">Jadi</th><th>Oleh</th></tr></thead><tbody>
    ${rows.length ? rows.map(r => `<tr><td class="small">${tglPendek(r.tgl)} ${r.jam}</td><td>${TIPE_LABEL[r.tipe] || r.tipe}${r.ref ? ` <span class="code">${esc(r.ref)}</span>` : ""}${r.ket ? `<div class="small muted">${esc(r.ket)}</div>` : ""}</td><td class="r num" style="color:${r.qty < 0 ? "var(--bad)" : "var(--ok)"}">${r.qty > 0 ? "+" : ""}${fq(r.qty)}</td><td class="r num">${r.stok_sesudah != null ? fq(r.stok_sesudah) : "-"}</td><td class="small">${esc(r.oleh)}</td></tr>`).join("") : `<tr><td colspan="5" class="empty">Belum ada pergerakan stok.</td></tr>`}
    </tbody></table></div>
    <div class="actions"><button class="btn" id="rLbl">Cetak label</button><button class="btn" data-close>Tutup</button></div>`, m => $("#rLbl", m).onclick = () => { closeModal(); modalLabel({ x, jenis, n: 1 }); });
}
function editItem(jenis, id, preset = {}){
  const isP = jenis === "produk", x = id ? (isP ? prodBy : bahanBy)(id) : null;
  const kats = isP ? B.kategori : B.katBahan;
  modal(`<h3>${x ? "Ubah" : "Tambah"} ${isP ? "produk" : "bahan"}</h3>
    <div class="stack">
      <div class="row"><label class="f" style="width:110px">Kode<input type="text" id="eC" value="${esc(x ? x.kode : "")}" ${x ? "readonly" : 'placeholder="otomatis"'}></label><label class="f grow">Nama<input type="text" id="eN" value="${esc(x ? x.nama : "")}"></label></div>
      <div class="row"><label class="f grow">Barcode<input type="text" id="eB" data-scan="raw" inputmode="numeric" value="${esc(x ? (x.barcode || "") : (preset.barcode || ""))}" placeholder="otomatis dari kode" autocomplete="off"></label><div id="eBprev" style="width:120px;align-self:flex-end"></div></div>
      <p class="small muted" style="margin:-4px 0 0">Kosongkan untuk barcode otomatis. Barang dengan barcode pabrik: klik kolom ini lalu scan barcodenya.</p>
      <label class="f">Kategori<select id="eK">${kats.map(k => `<option ${(x ? x.kategori : isP ? "BUKET BUNGA" : "KERTAS") === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>
      <div class="row"><label class="f grow">${isP ? "Harga jual" : "Harga beli / satuan"}<input type="number" id="eP" value="${x ? x.harga : ""}" min="0" inputmode="numeric"></label>
      ${isP ? `<label class="f grow">HPP (modal)<input type="number" id="eH" value="${x ? x.hpp : ""}" min="0" inputmode="numeric" placeholder="otomatis ${B.toko.hpp_persen}%"></label>` : `<label class="f" style="width:100px">Satuan<input type="text" id="eU" value="${esc(x ? x.satuan : "PCS")}"></label>`}</div>
      <div class="row"><label class="f grow">Stok sekarang<input type="number" id="eS" value="${x ? x.stok : 0}" step="0.01" inputmode="decimal"></label><label class="f grow">Batas stok minimum<input type="number" id="eM" value="${x ? x.stok_min : isP ? 1 : 5}" min="0" inputmode="numeric"></label></div>
      ${x ? `<p class="note">Untuk menambah atau mengurangi stok sebaiknya pakai menu Masuk/Keluar atau Opname. Mengubah angka stok di sini dicatat sebagai koreksi.</p>` : ""}
      ${isP ? `<label class="f">Insentif produksi per pcs (kosongkan = tarif umum ${rp(B.toko.insentif)}, atau ${rp(B.toko.ins_murah ?? 500)} bila harga di bawah ${rp(B.toko.ins_murah_batas ?? 50000)})<input type="number" id="eI" value="${x && x.insentif != null ? x.insentif : ""}" min="0" step="500" inputmode="numeric"></label>` : ""}
      ${isP && x ? `<label class="row small"><input type="checkbox" id="eOn" ${x.aktif ? "checked" : ""}> Tampilkan di katalog kasir</label>` : ""}
    </div>
    <div class="actions">${x ? `<button class="btn danger" id="eDel" style="margin-right:auto">Hapus</button><button class="btn" id="eRiw" type="button">Riwayat stok</button><button class="btn" id="eLbl" type="button">Cetak label</button>` : ""}<button class="btn" data-close>Batal</button><button class="btn pri" id="eOk">Simpan</button></div>`, m => {
      const prevBc = () => { const v = $("#eB", m).value.trim(), b = eanValid(v) ? v : (x ? barcodeDefault(jenis, x.kode) : "");
        $("#eBprev", m).innerHTML = b ? eanSVG(b, 30).replace("<svg ", '<svg style="width:100%;height:40px;display:block;background:#fff;padding:2px;border-radius:4px" ') : ""; };
      $("#eB", m).oninput = prevBc; prevBc();
      if (isP && !x) $("#eN", m).oninput = e => { $("#eK", m).value = tebakKategori(e.target.value); };
      if (x) { $("#eLbl", m).onclick = () => { closeModal(); modalLabel({ x, jenis, n: 1 }); }; $("#eRiw", m).onclick = () => riwayatItem(jenis, x.id); }
      $("#eOk", m).onclick = e => coba(async () => {
        const body = { kode: $("#eC", m).value.trim(), nama: $("#eN", m).value, kategori: $("#eK", m).value, harga: $("#eP", m).value, barcode: $("#eB", m).value.trim(), stok: $("#eS", m).value, stok_min: $("#eM", m).value };
        if (isP) { body.hpp = $("#eH", m).value; body.insentif = $("#eI", m).value; body.aktif = $("#eOn", m) ? $("#eOn", m).checked : true; } else body.satuan = $("#eU", m).value;
        const o = await api(x ? "PUT" : "POST", x ? `/api/${jenis}/${x.id}` : `/api/${jenis}`, body);
        await muatUlang(); closeModal(); render();
        if (!x) modal(`<h3>${esc(o.nama)} tersimpan</h3><p>ID <b>${esc(o.kode)}</b> · barcode <b class="code" style="font-size:14px">${esc(o.barcode)}</b></p><div style="max-width:220px;margin:8px auto;background:#fff;padding:6px;border-radius:6px">${eanValid(o.barcode) ? eanSVG(o.barcode).replace("<svg ", '<svg style="width:100%;height:70px;display:block" ') : `<p class="small" style="color:#333">Barcode pabrik non-EAN, tetap bisa di-scan.</p>`}</div>
          <div class="actions"><button class="btn" data-close>Selesai</button><button class="btn pri" id="nLbl">Cetak label</button></div>`, mm => $("#nLbl", mm).onclick = () => { closeModal(); modalLabel({ x: (isP ? prodBy : bahanBy)(o.id), jenis, n: 1 }); });
        else toast("Tersimpan");
      }, e.target);
      const d = $("#eDel", m);
      if (d) d.onclick = () => konfirmasi("Hapus barang?", `${x.nama} dihapus dari daftar. Riwayat transaksi tetap tersimpan.`, "Hapus", () => coba(async () => { await api("DELETE", `/api/${jenis}/${x.id}`); await muatUlang(); render(); }));
    });
}

/* ================= MASUK / KELUAR ================= */
let mTipe = "masuk", mBarang = "bahan";
function vMutasi(){
  const arr = mBarang === "produk" ? B.produk : B.bahan;
  $("#main").innerHTML = `
    <div class="view-head"><h2>Barang masuk &amp; keluar</h2></div>
    <div class="grid2" style="align-items:start">
      <section class="panel stack">
        <div class="seg" id="mJ" style="align-self:flex-start"><button type="button" data-j="masuk" class="${mTipe === "masuk" ? "on" : ""}">Barang masuk</button><button type="button" data-j="keluar" class="${mTipe === "keluar" ? "on" : ""}">Barang keluar</button></div>
        <label class="f">Jenis barang<select id="mB"><option value="bahan" ${mBarang === "bahan" ? "selected" : ""}>Bahan baku (kertas, bunga, pita…)</option><option value="produk" ${mBarang === "produk" ? "selected" : ""}>Produk jadi / ready stok</option></select></label>
        <label class="f">Tanggal<input type="date" id="mT" value="${today()}" max="${today()}"></label>
        <div id="mRows" class="stack"></div>
        <button class="btn sm" id="mAddRow" type="button" style="align-self:flex-start">+ Baris lagi</button>
        <label class="f">${mTipe === "masuk" ? "Keterangan (supplier / restock)" : "Keterangan (dipakai untuk pesanan apa, rusak, layu…)"}<input type="text" id="mK"></label>
        <button class="btn pri big" id="mSave" type="button">Simpan ${mTipe === "masuk" ? "barang masuk" : "barang keluar"}</button>
        <datalist id="itemList">${arr.map(x => `<option value="${x.kode} · ${esc(x.nama)}">`).join("")}</datalist>
      </section>
      <section class="stack" style="min-width:0">
        <h3 style="font-size:17px">Riwayat ${mTipe === "masuk" ? "barang masuk" : "barang keluar"}</h3>
        <div id="mLog"><div class="empty">Memuat…</div></div>
      </section>
    </div>`;
  $$("#mJ button").forEach(b => b.onclick = () => { mTipe = b.dataset.j; vMutasi(); });
  $("#mB").onchange = e => { mBarang = e.target.value; vMutasi(); };
  const addRow = () => {
    const d = document.createElement("div"); d.className = "row mrow";
    d.innerHTML = `<label class="f grow">Barang<input type="text" class="mI" list="itemList" placeholder="Ketik nama, kode, atau scan" autocomplete="off"></label><label class="f" style="width:90px">Qty<input type="number" class="mQ" min="0" step="0.01" inputmode="decimal"></label><div class="small muted mInfo" style="flex-basis:100%"></div>`;
    $(".mI", d).oninput = e => { const x = cariKode(arr, e.target.value); $(".mInfo", d).textContent = x ? `Stok sekarang: ${fq(x.stok)} ${x.satuan || ""}` : ""; };
    $("#mRows").appendChild(d);
  };
  addRow();
  $("#mAddRow").onclick = addRow;
  $("#mSave").onclick = e => {
    const items = [];
    for (const r of $$(".mrow")) {
      const v = $(".mI", r).value.trim(), q = num($(".mQ", r).value); if (!v && !q) continue;
      const x = cariKode(arr, v);
      if (!x) return toast(`Barang "${v}" tidak ditemukan. Pilih dari daftar.`);
      if (!q) return toast(`Isi jumlah untuk ${x.nama}`);
      items.push({ id: x.id, qty: q });
    }
    if (!items.length) return toast("Isi minimal satu barang");
    coba(async () => {
      await api("POST", "/api/mutasi", { tipe: mTipe, jenis: mBarang, tgl: $("#mT").value, ket: $("#mK").value, items });
      toast(`${items.length} barang tercatat`); await muatUlang(); vMutasi();
    }, e.target);
  };
  coba(async () => {
    const log = await api("GET", `/api/riwayat-stok?tipe=${mTipe}&limit=150`);
    if (view !== "mutasi") return;
    $("#mLog").innerHTML = `<div class="list">${log.length ? log.map(r => `<div class="li"><div class="main"><div class="t">${esc(r.nama)} <span class="code">${r.kode}</span></div><div class="small muted">${tglPendek(r.tgl)} · ${r.jenis === "produk" ? "Produk jadi" : "Bahan"} · ${esc(r.oleh)}${r.ket ? " · " + esc(r.ket) : ""}</div></div><div class="num" style="font-weight:700;color:${r.qty > 0 ? "var(--ok)" : "var(--bad)"}">${r.qty > 0 ? "+" : "−"}${fq(Math.abs(r.qty))}</div></div>`).join("") : `<div class="empty">Belum ada catatan.</div>`}</div>`;
  });
}
function cariKode(arr, v){ v = String(v || "").trim().toUpperCase(); if (!v) return null; const kode = v.split("·")[0].trim(); return arr.find(x => x.kode === kode) || arr.find(x => x.nama === v) || arr.find(x => x.barcode === kode) || null; }

/* ================= OPNAME ================= */
let oJenis = "bahan", oKat = "SEMUA", oQ = "", oDraft = {};
function vOpname(){
  const arr = oJenis === "produk" ? B.produk.filter(p => p.aktif) : B.bahan;
  const kats = ["SEMUA", ...new Set(arr.map(x => x.kategori).filter(Boolean))];
  $("#main").innerHTML = `
    <div class="view-head"><h2>Stok opname</h2>
      <div class="seg" id="oJ"><button type="button" data-j="bahan" class="${oJenis === "bahan" ? "on" : ""}">Bahan baku</button><button type="button" data-j="produk" class="${oJenis === "produk" ? "on" : ""}">Produk jadi</button></div></div>
    <p class="note" style="margin-bottom:12px">Hitung barang di rak lalu isi kolom <b>Fisik</b>, atau scan barang satu per satu (setiap scan +1). Hanya baris yang diisi yang disimpan.</p>
    <div class="row" style="margin-bottom:10px">
      <input type="search" id="oQ" placeholder="Cari barang…" value="${esc(oQ)}" style="flex:1 1 200px">
      <select id="oK" style="width:auto">${kats.map(k => `<option ${k === oKat ? "selected" : ""} value="${esc(k)}">${k === "SEMUA" ? "Semua kategori" : esc(k)}</option>`).join("")}</select>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Kode</th><th>Nama</th><th class="r">Sistem</th><th class="r" style="width:110px">Fisik</th><th class="r">Selisih</th></tr></thead><tbody id="oBody"></tbody></table></div>
    <div class="row" style="margin-top:12px"><span class="muted small" id="oCount"></span><span style="flex:1"></span><button class="btn" id="oClear" type="button">Kosongkan isian</button><button class="btn pri" id="oSave" type="button">Simpan opname</button></div>
    <h3 style="font-size:17px;margin:22px 0 10px">Riwayat opname &amp; koreksi</h3>
    <div id="oLog"><div class="empty">Memuat…</div></div>`;
  $$("#oJ button").forEach(b => b.onclick = () => { oJenis = b.dataset.j; oKat = "SEMUA"; oDraft = {}; vOpname(); });
  $("#oQ").oninput = e => { oQ = e.target.value; drawOpname(arr); };
  $("#oK").onchange = e => { oKat = e.target.value; drawOpname(arr); };
  $("#oClear").onclick = () => { oDraft = {}; drawOpname(arr); };
  $("#oSave").onclick = () => {
    const ids = Object.keys(oDraft).filter(k => oDraft[k] !== "");
    if (!ids.length) return toast("Belum ada angka fisik yang diisi");
    konfirmasi("Simpan opname?", `${ids.length} barang akan disesuaikan ke jumlah fisik.`, "Simpan", () => coba(async () => {
      await api("POST", "/api/opname", { jenis: oJenis, items: ids.map(id => ({ id: +id, fisik: num(oDraft[id]) })) });
      oDraft = {}; toast("Opname tersimpan"); await muatUlang(); vOpname();
    }), false);
  };
  drawOpname(arr);
  coba(async () => {
    const log = await api("GET", `/api/riwayat-stok?tipe=opname,koreksi&limit=150`);
    if (view !== "opname") return;
    $("#oLog").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Tanggal</th><th>Barang</th><th class="r">Sistem</th><th class="r">Fisik</th><th class="r">Selisih</th><th>Oleh</th></tr></thead><tbody>${log.length ? log.map(o => `<tr><td class="small">${tglPendek(o.tgl)}</td><td>${esc(o.nama)} <span class="code">${o.kode}</span>${o.ket ? `<div class="small muted">${esc(o.ket)}</div>` : ""}</td><td class="r num">${o.stok_sebelum != null ? fq(o.stok_sebelum) : "-"}</td><td class="r num">${o.stok_sesudah != null ? fq(o.stok_sesudah) : "-"}</td><td class="r num" style="font-weight:700;color:${o.qty < 0 ? "var(--bad)" : o.qty > 0 ? "var(--ok)" : "var(--muted)"}">${o.qty > 0 ? "+" : ""}${fq(o.qty)}</td><td class="small">${esc(o.oleh)}</td></tr>`).join("") : `<tr><td colspan="6" class="empty">Belum ada opname.</td></tr>`}</tbody></table></div>`;
  });
}
function drawOpname(arr){
  const q = oQ.trim().toUpperCase();
  const list = arr.filter(x => (oKat === "SEMUA" || x.kategori === oKat) && (!q || x.nama.includes(q) || x.kode.includes(q)));
  const warna = s => s < 0 ? "var(--bad)" : s > 0 ? "var(--ok)" : "var(--muted)";
  $("#oBody").innerHTML = list.length ? list.map(x => { const d = oDraft[x.id] ?? ""; const sel = d === "" ? "" : +(num(d) - x.stok).toFixed(2);
    return `<tr><td class="code">${x.kode}</td><td>${esc(x.nama)}</td><td class="r num">${fq(x.stok)}</td><td class="r"><input type="number" step="0.01" inputmode="decimal" data-id="${x.id}" value="${esc(d)}" style="width:95px;text-align:right;padding:6px 8px" aria-label="Jumlah fisik ${esc(x.nama)}"></td><td class="r num sel" style="font-weight:700;color:${sel === "" ? "" : warna(sel)}">${sel === "" ? "" : (sel > 0 ? "+" : "") + fq(sel)}</td></tr>`; }).join("") : `<tr><td colspan="5" class="empty">Tidak ada barang.</td></tr>`;
  const cnt = () => { $("#oCount").textContent = `${Object.values(oDraft).filter(v => v !== "").length} barang sudah dihitung`; };
  $$("#oBody input").forEach(i => i.oninput = () => { oDraft[i.dataset.id] = i.value; const x = arr.find(a => a.id === +i.dataset.id), td = i.closest("tr").querySelector(".sel");
    if (i.value === "") td.textContent = ""; else { const s = +(num(i.value) - x.stok).toFixed(2); td.textContent = (s > 0 ? "+" : "") + fq(s); td.style.color = warna(s); } cnt(); });
  cnt();
}

/* ================= PENGELUARAN (admin) ================= */
let bBulan = "";
function vBiaya(){
  if (!bBulan) bBulan = today().slice(0, 7);
  $("#main").innerHTML = `
    <div class="view-head"><h2>Pengeluaran</h2><span class="sp"></span><input type="month" id="bB" value="${bBulan}" style="width:auto" aria-label="Bulan"><button class="btn sm" id="bCsv" type="button">Unduh CSV</button></div>
    <div class="grid2" style="align-items:start">
      <section class="panel stack">
        <div class="row"><label class="f grow">Tanggal<input type="date" id="xT" value="${today()}"></label><label class="f grow">Kategori<select id="xK">${B.katPengeluaran.map(k => `<option>${k}</option>`).join("")}</select></label></div>
        <label class="f">Keterangan singkat (wajib)<input type="text" id="xD" maxlength="200" placeholder="Contoh: beli mawar merah 2 ikat"></label>
        <label class="f">Nominal (Rp)<input type="number" id="xN" min="0" step="500" inputmode="numeric"></label>
        <button class="btn pri big" id="xSave" type="button">Simpan pengeluaran</button>
      </section>
      <section class="stack" style="min-width:0" id="bList"><div class="empty">Memuat…</div></section>
    </div>`;
  $("#bB").onchange = e => { bBulan = e.target.value || today().slice(0, 7); vBiaya(); };
  $("#xSave").onclick = e => coba(async () => {
    const nominal = num($("#xN").value); if (!nominal) return toast("Isi nominal");
    if (!$("#xD").value.trim()) return toast("Tulis keterangan singkat pengeluaran");
    await api("POST", "/api/pengeluaran", { tgl: $("#xT").value, kategori: $("#xK").value, ket: $("#xD").value, nominal });
    toast("Pengeluaran tersimpan"); vBiaya();
  }, e.target);
  coba(async () => {
    const list = await api("GET", `/api/pengeluaran?dari=${bBulan}-01&sampai=${bulanAkhir(bBulan)}`);
    if (view !== "biaya") return;
    const total = list.reduce((a, e) => a + e.nominal, 0), perKat = {};
    list.forEach(e => perKat[e.kategori] = (perKat[e.kategori] || 0) + e.nominal);
    $("#bList").innerHTML = `<div class="kpi"><div class="l">Total ${BULAN[+bBulan.slice(5) - 1]} ${bBulan.slice(0, 4)}</div><div class="v num">${rp(total)}</div>
        <div class="stack small" style="margin-top:8px;gap:6px">${Object.entries(perKat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="num">${rp(v)}</span></div><div class="hbar"><i style="width:${(v / total * 100).toFixed(1)}%"></i></div></div>`).join("")}</div></div>
      <div class="list">${list.length ? list.map(e => `<div class="li"><div class="main"><div class="t">${esc(e.ket || e.kategori)}</div><div class="small muted">${tglPendek(e.tgl)} · ${esc(e.kategori)} · ${esc(e.oleh)}${e.sumber ? ` · <span class="pill mut">otomatis dari ${e.sumber === "gaji" ? "Gaji" : e.sumber === "kasbon" ? "Kasbon" : "Insentif"}</span>` : ""}</div></div><div class="num" style="font-weight:700">${rp(e.nominal)}</div>${e.sumber ? "" : `<button class="btn ghost sm" data-id="${e.id}" type="button">Hapus</button>`}</div>`).join("") : `<div class="empty">Belum ada pengeluaran bulan ini.</div>`}</div>`;
    $("#bCsv").onclick = () => unduhCSV(`pengeluaran-${bBulan}.csv`, [["Tanggal", "Kategori", "Keterangan", "Nominal", "Dicatat oleh"], ...list.slice().reverse().map(e => [e.tgl, e.kategori, e.ket, e.nominal, e.oleh])]);
    $$("#bList [data-id]").forEach(b => b.onclick = () => konfirmasi("Hapus pengeluaran?", "Catatan ini akan dihapus.", "Hapus", () => coba(async () => { await api("DELETE", `/api/pengeluaran/${b.dataset.id}`); vBiaya(); })));
  });
}

/* ================= LAPORAN (admin) ================= */
let lMode = "bulan", lBulan = "", lDari = "", lSampai = "";
function rangeLap(){
  const t = today();
  if (lMode === "hari") return [t, t];
  if (lMode === "7") return [tambahHari(t, -6), t];
  if (lMode === "bulan") return [`${lBulan}-01`, bulanAkhir(lBulan)];
  if (lMode === "tahun") return [`${lBulan.slice(0, 4)}-01-01`, `${lBulan.slice(0, 4)}-12-31`];
  return [lDari, lSampai];
}
function vLaporan(){
  if (!lBulan) { lBulan = today().slice(0, 7); lDari = lSampai = today(); }
  const [a, b] = rangeLap();
  $("#main").innerHTML = `
    <div class="view-head"><h2>Laporan</h2><span class="sp"></span>
      <div class="seg" id="lM">${[["hari", "Hari ini"], ["7", "7 hari"], ["bulan", "Bulanan"], ["tahun", "Tahunan"], ["custom", "Rentang"]].map(([k, l]) => `<button type="button" data-m="${k}" class="${lMode === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="row" style="margin-bottom:12px">${lMode === "bulan" || lMode === "tahun" ? `<input type="month" id="lB" value="${lBulan}" style="width:auto">` : ""}${lMode === "custom" ? `<input type="date" id="lD" value="${lDari}" style="width:auto"> s/d <input type="date" id="lS" value="${lSampai}" style="width:auto">` : ""}<span class="muted small">${tglID(a)}${a !== b ? " – " + tglID(b) : ""}</span><span style="flex:1"></span><button class="btn sm" id="lCsv" type="button">Unduh CSV penjualan</button></div>
    <div id="lIsi"><div class="empty">Memuat…</div></div>`;
  $$("#lM button").forEach(btn => btn.onclick = () => { lMode = btn.dataset.m; vLaporan(); });
  if ($("#lB")) $("#lB").onchange = e => { lBulan = e.target.value || today().slice(0, 7); vLaporan(); };
  if ($("#lD")) { $("#lD").onchange = e => { lDari = e.target.value; vLaporan(); }; $("#lS").onchange = e => { lSampai = e.target.value; vLaporan(); }; }
  $("#lCsv").onclick = e => coba(async () => {
    const sales = await api("GET", `/api/penjualan?dari=${a}&sampai=${b}`);
    unduhCSV(`penjualan_${a}_${b}.csv`, [["Tanggal", "Jam", "No Invoice", "Kode", "Nama Barang", "Kategori", "Harga", "Qty", "Subtotal", "Stok", "Customer", "No HP", "Kasir", "Metode", "HPP", "Status"],
      ...sales.slice().reverse().flatMap(s => s.items.map(i => [s.tgl, s.jam, s.no, i.kode, i.nama, i.kategori, i.harga, i.qty, i.harga * i.qty, i.ready ? "READY STOK" : "PRODUKSI", s.pelanggan, s.hp, s.kasir, s.metode, Math.round((i.hpp || 0) * i.qty), s.batal_at ? "BATAL" : "OK"]))]);
  }, e.target);
  coba(async () => {
    const L = await api("GET", `/api/laporan?dari=${a}&sampai=${b}`);
    if (view !== "laporan") return;
    const maxB = Math.max(1, ...L.grafik.map(x => x.v)), n = L.grafik.length;
    $("#lIsi").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="l">Omzet</div><div class="v num">${rp(L.omzet)}</div></div>
      <div class="kpi"><div class="l">Transaksi</div><div class="v num">${L.transaksi}</div><div class="small muted">${fq(L.qty)} item terjual</div></div>
      <div class="kpi"><div class="l">Laba kotor</div><div class="v num">${rp(L.labaKotor)}</div><div class="small muted">Penjualan − diskon − HPP</div></div>
      <div class="kpi"><div class="l">Pengeluaran</div><div class="v num">${rp(L.biaya)}</div></div>
      <div class="kpi"><div class="l">Laba bersih</div><div class="v num" style="color:${L.labaBersih < 0 ? "var(--bad)" : "var(--ok)"}">${rp(L.labaBersih)}</div></div>
    </div>
    <section class="panel" style="margin-top:14px"><h3 style="font-size:16px;margin-bottom:6px">Omzet ${n && L.grafik[0].k.length === 7 ? "per bulan" : "per hari"}</h3>
      ${L.omzet ? `<div class="bars">${L.grafik.map(x => `<div class="b" style="height:${(x.v / maxB * 100).toFixed(1)}%" title="${x.label}: ${rp(x.v)}"></div>`).join("")}</div><div class="bars-x">${L.grafik.map((x, i) => `<span>${n > 16 && i % 3 ? "" : x.label}</span>`).join("")}</div><div class="small muted" style="margin-top:4px">Tertinggi ${rp(maxB)}</div>` : `<div class="empty">Belum ada penjualan pada periode ini.</div>`}
    </section>
    <div class="grid2" style="margin-top:14px;align-items:start">
      ${L.perUnit ? `<section class="panel"><h3 style="font-size:16px;margin-bottom:10px">🏬 Per unit usaha</h3><div class="stack small" style="gap:9px">${L.perUnit.map(x => { const u = infoUnit(x.unit) || {}; return `<div><div class="row" style="justify-content:space-between"><span><b>${u.ikon || ""} ${esc(u.nama || x.unit)}</b> <span class="muted">${x.transaksi} trx · ×${fq(x.qty)}</span></span><span class="num"><b>${rp(x.nilai)}</b></span></div><div class="hbar" style="--c:${u.warna}"><i style="width:${L.bruto ? (x.nilai / L.bruto * 100).toFixed(1) : 0}%;background:${u.warna}"></i></div></div>`; }).join("")}</div><p class="small muted" style="margin:8px 0 0">Nilai barang sebelum diskon. Unit dikenali dari kategori produk / jenis pesanan; Additional ikut barang lain di transaksi yang sama.${isAdmin() ? " Atur di Pengaturan → Unit usaha." : ""}</p></section>` : ""}
      ${isAdmin() ? `<section class="panel" id="lReorder"><h3 style="font-size:16px;margin-bottom:6px">🔁 Pelanggan reorder</h3><div class="small muted">Memuat…</div></section>` : ""}
      <section class="panel"><h3 style="font-size:16px;margin-bottom:10px">Per kategori</h3>${L.perKategori.length ? `<div class="stack small" style="gap:8px">${L.perKategori.map(k => `<div><div class="row" style="justify-content:space-between"><span>${esc(toTitle(k.kategori))} <span class="muted">×${fq(k.qty)}</span></span><span class="num">${rp(k.nilai)}</span></div><div class="hbar"><i style="width:${(k.nilai / L.bruto * 100).toFixed(1)}%"></i></div></div>`).join("")}</div>` : `<div class="empty">-</div>`}</section>
      <section class="panel"><h3 style="font-size:16px;margin-bottom:10px">Produk terlaris</h3>${L.terlaris.length ? `<table><tbody>${L.terlaris.map((t, i) => `<tr><td class="muted num">${i + 1}</td><td>${esc(t.nama)}</td><td class="r num">×${fq(t.qty)}</td><td class="r num">${rp(t.nilai)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">-</div>`}</section>
      <section class="panel"><h3 style="font-size:16px;margin-bottom:10px">Ringkasan</h3><table><tbody>
        <tr><td>Penjualan barang</td><td class="r num">${rp(L.bruto)}</td></tr><tr><td>Diskon</td><td class="r num">−${rp(L.diskon)}</td></tr><tr><td>Ongkir</td><td class="r num">${rp(L.ongkir)}</td></tr>
        <tr><td>HPP (modal)</td><td class="r num">−${rp(L.hpp)}</td></tr><tr><td>Pengeluaran</td><td class="r num">−${rp(L.biaya)}</td></tr>
        ${L.piutang ? `<tr><td>Belum lunas (DP)</td><td class="r num" style="color:var(--warn)">${rp(L.piutang)}</td></tr>` : ""}
        ${L.produksi.qty ? `<tr><td>Produksi karyawan</td><td class="r num">${fq(L.produksi.qty)} pcs · ${rp(L.produksi.insentif)}</td></tr>` : ""}
        ${L.perMetode.map(m => `<tr><td class="muted">Diterima ${esc(m.metode)}</td><td class="r num">${rp(m.nilai)}</td></tr>`).join("")}
        ${L.perKasir.map(k => `<tr><td class="muted">Kasir ${esc(k.kasir)}</td><td class="r num">${k.transaksi} trx · ${rp(k.nilai)}</td></tr>`).join("")}
      </tbody></table></section>
      <section class="panel"><h3 style="font-size:16px;margin-bottom:10px">Bahan perlu dibeli</h3>${L.bahanKritis.length ? `<table><tbody>${L.bahanKritis.map(x => `<tr><td>${esc(x.nama)}</td><td class="r num" style="color:${x.stok <= 0 ? "var(--bad)" : "var(--warn)"};font-weight:700">${fq(x.stok)}</td><td class="r small muted">min ${fq(x.stok_min)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">Semua bahan di atas batas minimum.</div>`}</section>
    </div>`;
    isiReorderLaporan();
  });
}

/* ================= PENGATURAN ================= */
/* Pengaturan ringkas: tiap bagian tampil sebagai baris judul; ketuk untuk membuka isi lengkapnya (satu bagian terbuka sekali waktu). */
const IKON_ATUR = [[/unit usaha/i, "🏬", "Pembagian kategori ke 5 unit"], [/perangkat ini/i, "🖨️", "Printer, cetak uji, tema"], [/akun saya/i, "👤", "Ganti password / PIN"], [/toko/i, "🏪", "Nama, alamat, struk, insentif"], [/pengguna/i, "👥", "Akun karyawan & admin"],
  [/perangkat cabang|server pusat/i, "📱", "HP / tablet kasir"], [/whatsapp/i, "💬", "Pesan WA otomatis"], [/canva/i, "🎨", "Desain kartu ucapan"], [/kartu ucapan/i, "💌", "Cetak kartu"], [/nota/i, "🧾", "Nota / invoice A4"],
  [/google sheet/i, "🔄", "Sinkron pembukuan"], [/jam kerja/i, "⏱️", "Shift, lembur, insentif lain"], [/absensi/i, "🕘", "Lokasi, perangkat, wajah"], [/notifikasi/i, "🔔", "Notifikasi HP admin"],
  [/hard reset/i, "⚠️", "Hapus semua data"], [/cadangan/i, "💾", "Backup & pulihkan data"], [/mode aplikasi/i, "📲", "Versi & pembaruan aplikasi"]];
let aturTerbuka = "", aturBuka = "";
function pasangLipatAtur(){
  const daftar = $("#aturDaftar"); if (!daftar) return;
  const hiasi = () => {
    if (view !== "atur" || !document.body.contains(daftar)) { obs.disconnect(); return; }
    $$(":scope > section", daftar).forEach(sec => {
      if (!sec.dataset.lipat) { sec.dataset.lipat = "1"; sec.classList.add("lipat", "tertutup"); }
      const h = sec.querySelector(":scope > h3"); if (!h || h.dataset.hias) return;
      h.dataset.hias = "1"; h.classList.add("lipat-judul"); h.setAttribute("role", "button"); h.tabIndex = 0;
      const teks = h.textContent.trim(), m = IKON_ATUR.find(([r]) => r.test(teks));
      const bersih = teks.replace(/^[^\p{L}\p{N}]+/u, "");
      h.innerHTML = `<span class="lj-ikon">${m ? m[1] : "⚙️"}</span><span class="lj-teks"><span>${esc(bersih)}</span>${m ? `<small>${esc(m[2])}</small>` : ""}</span><span class="lj-panah" aria-hidden="true">›</span>`;
      if (aturBuka && bersih.toLowerCase().includes(aturBuka.toLowerCase())) { aturTerbuka = bersih; aturBuka = ""; setTimeout(() => { try { sec.scrollIntoView({ block: "start" }); } catch {} }, 150); }
      if (bersih === aturTerbuka) sec.classList.remove("tertutup");
      const buka = () => { const tutup = !sec.classList.contains("tertutup"); $$(":scope > section", daftar).forEach(x => x.classList.add("tertutup")); aturTerbuka = tutup ? "" : bersih; if (tutup) return; sec.classList.remove("tertutup"); setTimeout(() => { try { sec.scrollIntoView({ block: "start", behavior: "smooth" }); } catch {} }, 60); };
      h.onclick = buka; h.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); buka(); } };
    });
  };
  const obs = new MutationObserver(hiasi); obs.observe(daftar, { childList: true, subtree: true }); hiasi();
  const cari = $("#atCari"); if (cari) cari.oninput = () => { const q = cari.value.trim().toLowerCase();
    $$(":scope > section", daftar).forEach(sec => { const cocok = !q || sec.textContent.toLowerCase().includes(q); sec.hidden = !cocok; if (q && cocok) sec.classList.remove("tertutup"); else if (!q) sec.classList.add("tertutup"); }); };
}
/** Pengaturan → Unit usaha: tiap kategori produk masuk unit mana (bawaan otomatis dari nama kategori). */
function isiAturUnit(){
  const el = $("#aUnit"); if (!el) return;
  const kats = [...new Set([...B.kategori, ...B.produk.map(p => p.kategori)])].filter(k => k && !/^additional$/i.test(k)).sort();
  const peta = { ...petaUnit() };
  el.innerHTML = `<h3 style="font-size:17px">🏬 Unit usaha</h3>
    <p class="small muted" style="margin:0">Kasir tetap satu. Tiap kategori produk dikenali sebagai unit di bawah ini untuk saringan kasir, pesanan, transaksi & laporan per unit. Additional ikut barang lain di transaksi yang sama.</p>
    <div class="stack" style="gap:6px">${kats.map(k => `<label class="row small" style="gap:8px;flex-wrap:nowrap"><span style="flex:1">${esc(toTitle(k))}</span><select data-uk="${esc(k)}" style="width:auto;max-width:190px">${UNIT.map(u => `<option value="${u.id}" ${unitKategori(k, peta) === u.id ? "selected" : ""}>${u.ikon} ${esc(u.nama)}</option>`).join("")}</select></label>`).join("")}</div>
    <button class="btn pri" id="auSimpan" type="button">Simpan pembagian unit</button>`;
  $("#auSimpan").onclick = e => coba(async () => {
    const unit_kat = Object.fromEntries($$("[data-uk]", el).map(x => [x.dataset.uk.toUpperCase(), x.value]));
    await api("PUT", "/api/pengaturan", { unit_kat }); B.toko.unit_kat = unit_kat; toast("Pembagian unit disimpan");
  }, e.target);
}
function vAtur(){
  $("#main").innerHTML = `
    <div class="view-head"><h2>Pengaturan</h2></div>
    <input type="search" id="atCari" class="at-cari" placeholder="🔎 Cari pengaturan… (printer, password, absen, WA)">
    <div class="atur-daftar" id="aturDaftar">
      <section class="panel stack"><h3 style="font-size:17px">Perangkat ini</h3>
        <p class="small muted" style="margin:0">Berlaku untuk HP/tablet yang sedang dipakai saja.</p>
        <label class="f">Lebar kertas printer<select id="pK"><option value="58" ${D.kertas == 58 ? "selected" : ""}>58 mm (32 karakter)</option><option value="80" ${D.kertas == 80 ? "selected" : ""}>80 mm (48 karakter)</option></select></label>
        <label class="f">Cara mencetak<select id="pM">${NATIVE && NATIVE.cetakLangsung ? `<option value="langsung" ${D.modeCetak === "langsung" ? "selected" : ""}>Printer bawaan iMin langsung (paling tajam)</option>` : ""}${NATIVE && NATIVE.cetakKe ? `<option value="bt" ${D.modeCetak === "bt" ? "selected" : ""}>Printer Bluetooth (printer struk terpisah)</option>` : ""}<option value="chrome" ${D.modeCetak === "chrome" ? "selected" : ""}>Layanan cetak Android (gambar)</option><option value="rawbt" ${D.modeCetak === "rawbt" ? "selected" : ""}>Aplikasi RawBT (ESC/POS)</option></select></label>
        ${D.modeCetak === "bt" && NATIVE && NATIVE.daftarBluetooth ? (() => { let L = []; const r = String(NATIVE.daftarBluetooth() || "[]");
          if (r !== "izin") { try { L = JSON.parse(r); } catch {} }
          return r === "izin" ? `<p class="note">Izinkan akses <b>Perangkat sekitar</b> yang muncul, lalu tekan <b>Muat ulang</b>.</p><button class="btn sm" id="pBtMuat" type="button">🔄 Muat ulang</button>`
            : `<div class="row" style="gap:8px;align-items:flex-end"><label class="f grow">Printer Bluetooth<select id="pBt"><option value="">— pilih printer —</option>${L.map(d => `<option value="${esc(d.alamat)}" ${d.alamat === D.btAlamat ? "selected" : ""}>${esc(d.nama)}</option>`).join("")}</select></label><button class="btn sm" id="pBtMuat" type="button">🔄</button></div>
              <p class="note small">${L.length ? "" : "<b>Belum ada perangkat Bluetooth terpasang.</b> "}Printer harus dipasangkan (pair) dulu di <b>Pengaturan Android → Bluetooth</b>. Biasanya namanya seperti <i>Printer001</i>, <i>MPT-II</i>, <i>PT-210</i>, atau <i>BlueTooth Printer</i>; PIN pairing umumnya <b>0000</b> atau <b>1234</b>.</p>`; })() : ""}
        ${NATIVE && !NATIVE.cetakKe ? `<p class="note small">Untuk printer struk Bluetooth terpisah, perbarui aplikasi ke versi terbaru (Pengaturan → Periksa pembaruan).</p>` : ""}
        <p class="note">${NATIVE && NATIVE.cetakLangsung ? `<b>Printer bawaan langsung</b> mengirim teks ke printer iMin seperti aplikasi kasir lain, hasilnya hitam dan tajam. Bluetooth harus menyala (printer iMin tersambung lewat Bluetooth internal "BluetoothPrinter"). ${(() => { const st = statusPrinterLangsung(); return st === "izin" ? "Saat mencetak pertama kali, izinkan akses <i>Perangkat sekitar</i>." : st ? `Printer ditemukan: <b>${esc(st)}</b>.` : "Printer bawaan belum terdeteksi — pastikan Bluetooth menyala."; })()}<br>` : ""}Layanan cetak Android mengubah struk menjadi gambar, sehingga bisa tampak buram. RawBT butuh aplikasi RawBT dari Play Store.</p>
        <div class="row"><button class="btn" id="pTest" type="button">Cetak struk uji</button><button class="btn" id="pKartu" type="button">Cetak kartu uji</button></div>
        <label class="row" style="gap:8px"><input type="checkbox" id="pKetuk" ${D.ketuk === false ? "" : "checked"}> Bunyi &amp; getar saat tombol diketuk</label>
        <label class="f">Tema<select id="thm"><option value="">Ikuti perangkat</option><option value="light" ${D.tema === "light" ? "selected" : ""}>Terang</option><option value="dark" ${D.tema === "dark" ? "selected" : ""}>Gelap</option></select></label>
      </section>
      <section class="panel stack"><h3 style="font-size:17px">Akun saya</h3>
        <p class="small muted" style="margin:0">Masuk sebagai <b>${esc(B.me.nama)}</b> (${isAdmin() ? "admin" : "karyawan"}).</p>
        <label class="f">Password / PIN lama<input type="password" id="pwL" autocomplete="current-password"></label>
        <label class="f">Password / PIN baru (${isAdmin() ? "min. 8 karakter" : "min. 4 karakter"})<input type="password" id="pwB" autocomplete="new-password"></label>
        <button class="btn" id="pwSave" type="button">Ganti password</button>
      </section>
      ${isAdmin() ? `<section class="panel stack" id="aToko"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aUnit"></section>
      <section class="panel stack" id="aUser"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aCabang"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aWa"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aCanva"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aKartu"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aNota"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aSync"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aJam"><div class="empty">Memuat…</div></section>
      <section class="panel stack" id="aAbsen"><div class="empty">Memuat…</div></section>
      ${LOKAL ? "" : `<section class="panel stack" id="aNotif"><div class="empty">Memuat…</div></section>`}
      <section class="panel stack" id="aReset"><div class="empty">Memuat…</div></section>
      <section class="panel stack"><h3 style="font-size:17px">Cadangan &amp; impor</h3>
        <p class="small muted" style="margin:0">${LOKAL ? "Aplikasi menyimpan cadangan otomatis setiap hari di folder Download/RichGallery (7 hari terakhir)." : "Server juga membuat cadangan otomatis setiap hari (lihat panduan pemasangan)."}</p>
        ${LOKAL ? `<button class="btn" id="bkDb" type="button">Simpan cadangan database sekarang</button>` : `<a class="btn" href="/api/cadangan" download>Unduh cadangan database</a>`}
        <p class="small" style="margin:0"><b>Pulihkan dari cadangan (.db).</b> Mengganti <u>seluruh</u> data di ${LOKAL ? "aplikasi ini" : "server ini"} dengan isi file cadangan. Bisa memakai cadangan dari aplikasi Android maupun dari server, jadi ini juga cara memindahkan data dari aplikasi offline ke server online.</p>
        <label class="btn danger" for="rsFile">Pilih file cadangan (.db / .json) untuk dipulihkan</label><input type="file" id="rsFile" accept=".db,.json,application/json,application/octet-stream,application/x-sqlite3" hidden>
        <hr class="sep">
        <p class="small" style="margin:0"><b>Pindahkan data dari aplikasi versi file.</b> Di aplikasi lama: Pengaturan → Unduh cadangan (.json), lalu pilih file itu di sini. Data yang sudah pernah diimpor tidak akan tergandakan.</p>
        <label class="row small"><input type="checkbox" id="impStok"> Pakai angka stok dari file cadangan</label>
        <label class="btn" for="impFile">Pilih file cadangan lama (.json)</label><input type="file" id="impFile" accept=".json,application/json" hidden>
      </section>` : ""}
      ${NATIVE ? `<section class="panel stack" id="aMode"></section>` : ""}
      ${TAG_PEMBUAT}
    </div>`;
  pasangLipatAtur();
  if (isAdmin()) isiAturUnit();
  if (NATIVE) aturMode();
  $("#pK").onchange = e => { D.kertas = +e.target.value; simpanD(); vAtur(); };
  $("#pM").onchange = e => { D.modeCetak = e.target.value; D.modeDipilih = true; simpanD(); vAtur(); };
  const pBt = $("#pBt"); if (pBt) pBt.onchange = () => { D.btAlamat = pBt.value; D.btNama = pBt.value ? pBt.selectedOptions[0].textContent : ""; simpanD(); toast(D.btAlamat ? `Printer: ${D.btNama} — tekan Cetak struk uji` : "Printer dikosongkan"); };
  const pBtM = $("#pBtMuat"); if (pBtM) pBtM.onclick = () => vAtur();
  $("#thm").onchange = e => { D.tema = e.target.value; simpanD(); terapkanTema(); };
  $("#pKetuk").onchange = e => { D.ketuk = e.target.checked; simpanD(); if (D.ketuk) umpanKetuk(); };
  $("#pTest").onclick = () => cetak({ no: B.toko.prefix + "UJI", tgl: today(), jam: "00:00", kasir: B.me.nama, pelanggan: "UJI CETAK", hp: "", items: [{ nama: "BUKET BUNGA 100K", harga: 100000, qty: 1 }, { nama: "COKLAT SILVERQUEEN", harga: 15000, qty: 2 }], subtotal: 130000, diskon: 0, ongkir: 0, total: 130000, metode: "Tunai", bayar: 150000, catatan: "" });
  $("#pKartu").onclick = () => cetakKartu("Happy Birthday!\nSemoga panjang umur, sehat selalu,\ndan bahagia.\n\nDari: Rina");
  $("#pwSave").onclick = e => coba(async () => { await api("POST", "/api/akun/password", { lama: $("#pwL").value, baru: $("#pwB").value }); $("#pwL").value = $("#pwB").value = ""; toast("Password diganti"); }, e.target);
  if (!isAdmin()) return;
  aturToko(); aturUser(); aturWA(); aturCanva(); aturKartu(); aturNota(); aturSync(); aturCabang(); aturJam(); aturAbsen(); aturNotif(); aturReset();
  if ($("#bkDb")) $("#bkDb").onclick = e => coba(async () => { const r = await api("GET", "/api/cadangan"); toast(`Cadangan tersimpan di ${r.disimpan}`); }, e.target);
  $("#rsFile").onchange = e => { const f = e.target.files[0]; if (!f) return; e.target.value = "";
    const r = new FileReader();
    r.onload = () => { const b64 = String(r.result).split(",")[1] || "";
      modal(`<h3>Pulihkan ${esc(f.name)}?</h3><p>Semua data di ${LOKAL ? "aplikasi ini" : "server ini"} (transaksi, stok, produksi, pengguna) akan <b>diganti</b> dengan isi file ini. Pengguna dan PIN mengikuti file cadangan.</p>
        <label class="f">Ketik <b>GANTI SEMUA DATA</b> untuk melanjutkan<input type="text" id="rsK" autocomplete="off"></label>
        <div class="actions"><button class="btn" data-close>Batal</button><button class="btn danger" id="rsOk">Pulihkan</button></div>`, m => {
        $("#rsOk", m).onclick = ev => coba(async () => {
          await api("POST", "/api/pulihkan", { data: b64, konfirmasi: $("#rsK", m).value.trim().toUpperCase() });
          closeModal(); toast("Data dipulihkan. Silakan masuk lagi."); setTimeout(() => location.reload(), 900);
        }, ev.target);
      }); };
    r.readAsDataURL(f); };
  $("#impFile").onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { let d; try { d = JSON.parse(r.result); } catch { return toast("File tidak terbaca sebagai JSON"); }
      konfirmasi("Impor data lama?", `File berisi ${(d.sales || []).length} transaksi, ${(d.produk || []).length} produk, ${(d.produksi || []).length} catatan produksi.`, "Impor", () => coba(async () => {
        const n = await api("POST", `/api/impor-lama?timpa_stok=${$("#impStok").checked ? 1 : 0}`, d);
        await muatUlang(); toast(`Diimpor: ${n.penjualan} transaksi, ${n.produk} produk, ${n.produksi} produksi, ${n.pengeluaran} pengeluaran`); vAtur();
      }), false); };
    r.readAsText(f); };
}
async function aturToko(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || view !== "atur") return;
  $("#aToko").innerHTML = `<h3 style="font-size:17px">Toko &amp; struk</h3>
    <label class="f">Nama toko<input type="text" id="tN" value="${esc(s.nama_toko)}"></label>
    <label class="f">Alamat<input type="text" id="tA" value="${esc(s.alamat)}"></label>
    <label class="f">No telepon / WA toko<input type="tel" id="tT" value="${esc(s.telp)}"></label>
    <label class="f">Teks bawah struk<textarea id="tF" rows="5">${esc(s.footer)}</textarea></label>
    <div class="row"><label class="f grow">Awalan no invoice<input type="text" id="tP" value="${esc(s.prefix)}"></label><label class="f grow">No berikutnya<input type="number" id="tNo" value="${s.no_berikutnya}" min="1"></label></div>
    <label class="f">HPP otomatis (% dari harga jual)<input type="number" id="tH" value="${s.hpp_persen}" min="0" max="100"></label>
    <div class="row"><label class="f grow">Insentif produksi per pcs (Rp)<input type="number" id="tI" value="${s.insentif}" min="0" step="500"></label><label class="f grow">Periode insentif mulai tanggal<input type="number" id="tPm" value="${s.periode_mulai}" min="1" max="28"></label></div>
    <div class="row"><label class="f grow">Barang murah: harga jual di bawah (Rp)<input type="number" id="tMb" value="${s.ins_murah_batas ?? 50000}" min="0" step="1000"></label><label class="f grow">Insentif barang murah per pcs (Rp)<input type="number" id="tMi" value="${s.ins_murah ?? 500}" min="0" step="100"></label></div>
    <button class="btn pri" id="tSave" type="button">Simpan pengaturan toko</button>`;
  $("#tSave").onclick = e => coba(async () => {
    await api("PUT", "/api/pengaturan", { nama_toko: $("#tN").value, alamat: $("#tA").value, telp: $("#tT").value, footer: $("#tF").value, prefix: $("#tP").value, no_berikutnya: $("#tNo").value, hpp_persen: $("#tH").value, insentif: $("#tI").value, ins_murah: $("#tMi").value, ins_murah_batas: $("#tMb").value, periode_mulai: $("#tPm").value });
    await muatUlang(); shell(); render(); toast("Pengaturan toko tersimpan");
  }, e.target);
}
/** Pilihan aplikasi di perangkat ini (Android): keterangan terpasang / belum. */
const ketAplikasi = paket => !NATIVE || !NATIVE.adaAplikasi ? "" : NATIVE.adaAplikasi(paket) ? " ✓ terpasang" : " — belum terpasang";

/** WhatsApp: nomor toko, aplikasi yang dipakai di perangkat ini, dan pesan ucapan terima kasih. */
async function aturWA(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || !$("#aWa")) return;
  const pusat = LOKAL && B.cabang;
  $("#aWa").innerHTML = `<h3 style="font-size:17px">💬 WhatsApp</h3>
    ${pusat ? `<p class="note" style="margin:0">Nomor & pesan diatur di server (browser), lalu otomatis ikut ke sini. Aplikasi WhatsApp bisa dipilih untuk perangkat ini.</p>` : ""}
    <label class="f">Nomor WA toko<input type="tel" id="waNo" value="${esc(s.wa_nomor || s.telp || "")}" placeholder="08…" ${pusat ? "disabled" : ""}></label>
    <p class="small muted" style="margin:0">Bisa diganti kapan saja. Dipakai untuk kode <code>{wa_toko}</code> di pesan dan tombol tes. Pesan ke pelanggan terkirim dari akun WhatsApp yang sedang masuk di HP/perangkat yang dipakai.</p>
    ${bisaPilihAplikasi() ? `<label class="f">Kirim pakai aplikasi (perangkat ini)<select id="waApp">
        <option value="" ${!D.waApp ? "selected" : ""}>Tanya / pilihan Android</option>
        <option value="wa" ${D.waApp === "wa" ? "selected" : ""}>WhatsApp${ketAplikasi(PAKET.wa)}</option>
        <option value="wab" ${D.waApp === "wab" ? "selected" : ""}>WhatsApp Business${ketAplikasi(PAKET.wab)}</option></select></label>`
      : NATIVE ? `<p class="small muted" style="margin:0">Untuk memilih WhatsApp / WhatsApp Business, pasang aplikasi versi terbaru (Pengaturan → Periksa pembaruan).</p>` : ""}
    <label class="row"><input type="checkbox" id="waAuto" ${s.wa_otomatis ? "checked" : ""} ${pusat ? "disabled" : ""}> <b>Kirim ucapan terima kasih otomatis setelah transaksi</b></label>
    <label class="f">Isi pesan<textarea id="waTpl" rows="7" ${pusat ? "disabled" : ""}>${esc(s.wa_template)}</textarea></label>
    <p class="small muted" style="margin:0">Kode otomatis: <code>{nama}</code> · <code>{toko}</code> · <code>{no}</code> · <code>{tanggal}</code> · <code>{total}</code> · <code>{barang}</code> · <code>{struk}</code> · <code>{wa_toko}</code><br>Keterangan pesanan: <code>{pesanan}</code> (DP, sisa, jadwal ambil/antar, request, catatan, ucapan — otomatis hanya yang ada isinya) · <code>{dp}</code> · <code>{sisa}</code> · <code>{ambil}</code> · <code>{request}</code> · <code>{catatan}</code> · <code>{ucapan}</code></p>
    <div class="row"><button class="btn sm" id="waLihat" type="button">Lihat contoh pesan</button><button class="btn sm" id="waUji" type="button">Kirim tes ke nomor ini</button></div>
    ${pusat ? "" : `<button class="btn pri" id="waSimpan" type="button">Simpan pengaturan WhatsApp</button>`}`;
  const sel = $("#waApp"); if (sel) sel.onchange = e => { D.waApp = e.target.value; simpanD(); toast("Aplikasi WhatsApp perangkat ini disimpan"); };
  $("#waLihat").onclick = () => {
    const simpan = { ...B.toko }; B.toko.wa_template = $("#waTpl").value; B.toko.wa_nomor = $("#waNo").value;
    const contoh = pesanWA({ no: B.toko.prefix + "000001234", tgl: today(), jam: "10:00", kasir: B.me.nama, pelanggan: "BU ANI", hp: "0812", items: [{ nama: "BUKET BUNGA 100K", harga: 100000, qty: 1 }], subtotal: 100000, diskon: 0, ongkir: 0, total: 100000, metode: "Tunai", bayar: 100000, catatan: "" });
    B.toko = simpan;
    modal(`<h3>Contoh pesan</h3><pre class="receipt-prev" style="white-space:pre-wrap">${esc(contoh)}</pre><div class="actions"><button class="btn" data-close>Tutup</button></div>`);
  };
  $("#waUji").onclick = () => { const no = nomorWA($("#waNo").value); if (!no) return toast("Isi nomor WA dulu"); bukaWA(no, "Tes pesan dari Rich Gallery POS ✅"); };
  const sv = $("#waSimpan"); if (sv) sv.onclick = e => coba(async () => {
    await api("PUT", "/api/pengaturan", { wa_nomor: $("#waNo").value.trim(), wa_template: $("#waTpl").value, wa_otomatis: $("#waAuto").checked });
    await muatUlang(); toast("Pengaturan WhatsApp tersimpan"); aturWA();
  }, e.target);
}

/** Kartu ucapan: ukuran sama dengan desain Canva, latar dari desain Canva (opsional), gaya teks. */
async function aturKartu(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || !$("#aKartu")) return;
  const pusat = LOKAL && B.cabang, dis = pusat ? "disabled" : "";
  let latarBaru; // undefined = tidak berubah, "" = dihapus, data URL = baru
  $("#aKartu").innerHTML = `<h3 style="font-size:17px">💌 Kartu ucapan</h3>
    <p class="small muted" style="margin:0">Teks ucapan dari pelanggan (kolom <b>Kartu ucapan</b> di kasir) dicetak di kartu dengan ukuran yang sama seperti desain Canva. Lihat ukurannya di Canva: <b>Ubah ukuran</b> / <b>File → Lihat pengaturan</b>.</p>
    ${pusat ? `<p class="note" style="margin:0">Diatur di server (browser), lalu otomatis ikut ke perangkat ini.</p>` : ""}
    <div class="row"><label class="f grow">Lebar (mm)<input type="number" id="kaL" value="${s.kartu_lebar}" min="30" max="300" step="0.5" ${dis}></label><label class="f grow">Tinggi (mm)<input type="number" id="kaT" value="${s.kartu_tinggi}" min="30" max="300" step="0.5" ${dis}></label></div>
    <p class="small muted" style="margin:0">Bila ukuran di Canva dalam cm, kalikan 10 (10 cm = 100 mm). Dalam inci, kalikan 25,4. Dalam px (96 dpi), bagi 3,78.</p>
    <div class="row"><label class="f grow">Huruf<select id="kaH" ${dis}><option value="grown" ${s.kartu_huruf === "grown" ? "selected" : ""}>Grown (mirip, seperti di Canva)</option><option value="kustom" ${s.kartu_huruf === "kustom" ? "selected" : ""}>Font unggahan sendiri${s.kartu_font_kode ? "" : " (belum ada)"}</option><option value="script" ${s.kartu_huruf === "script" ? "selected" : ""}>Tulisan indah (script)</option><option value="serif" ${s.kartu_huruf === "serif" ? "selected" : ""}>Klasik (serif)</option><option value="sans" ${s.kartu_huruf === "sans" ? "selected" : ""}>Modern (sans)</option></select></label>
      <label class="f grow">Warna teks<input type="color" id="kaW" value="${esc(s.kartu_warna || "#3a2a2a")}" ${dis} style="height:44px"></label>
      <label class="f grow">Posisi teks<select id="kaA" ${dis}>${[["desain", "Bagian kosong desain (otomatis)"], ["tengah", "Tengah"], ["atas", "Setengah atas"], ["bawah", "Setengah bawah"], ["kiri", "Setengah kiri"], ["kanan", "Setengah kanan"]].map(([v, l]) => `<option value="${v}" ${s.kartu_area === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <p class="small muted" style="margin:0">"Grown" adalah font khusus Canva yang tidak bisa diunduh, jadi dipakai huruf gratis yang paling mirip (Gloock). Bila punya file font sendiri (.ttf / .otf), unggah di sini lalu pilih <b>Font unggahan sendiri</b>.</p>
    ${pusat ? "" : `<div class="row"><label class="btn sm" for="kaFont">Unggah file font</label><input type="file" id="kaFont" accept=".ttf,.otf,.woff,.woff2,font/*" hidden><span class="small muted" id="kaFontKet">${s.kartu_font_kode ? "Font sendiri sudah tersimpan." : ""}</span></div>`}
    <p class="small" style="margin:0"><b>Latar desain (opsional):</b> di Canva tekan <b>Bagikan → Unduh → PNG/JPG</b>, lalu pilih file itu di sini. Ucapan pelanggan dicetak di atas desain tersebut. Pilih posisi teks di bagian kosong desain.</p>
    ${pusat ? "" : `<div class="row" style="flex-wrap:wrap">${Object.entries(LATAR_BAWAAN).map(([k, d]) => `<button class="btn sm" data-bawaan="${k}" type="button">${d.ikon} Pakai desain ${esc(d.nama)} (${d.lebar} × ${d.tinggi} mm)</button>`).join("")}</div>`}
    ${pusat ? "" : `<div class="row"><label class="btn sm" for="kaFile">Pilih gambar desain</label><input type="file" id="kaFile" accept="image/png,image/jpeg" hidden><button class="btn sm ghost" id="kaHapus" type="button" ${s.kartu_latar_kode ? "" : "hidden"}>Hapus latar</button></div>`}
    <div class="kartu-pratinjau"><canvas id="kaCv"></canvas></div>
    ${pusat ? "" : `<button class="btn pri" id="kaSimpan" type="button">Simpan pengaturan kartu</button>`}`;
  const opsi = () => ({ kartu_lebar: num($("#kaL").value) || 100, kartu_tinggi: num($("#kaT").value) || 70, kartu_huruf: $("#kaH").value, kartu_warna: $("#kaW").value, kartu_area: $("#kaA").value });
  let latarImg = await ambilLatarKartu(), fontBaru, latarKode = s.kartu_latar_kode || "";
  const contoh = async () => { const c = await gambarKartu("Happy Birthday, Sinta!\nSemoga panjang umur, sehat selalu, dan semua impianmu tercapai.\n\nDari: Rina", { ...opsi(), latarImg, latarKode, fontData: fontBaru }); const cv = $("#kaCv"); if (!cv) return; cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0); };
  $$("#aKartu input:not([type=file]), #aKartu select").forEach(i => i.oninput = i.onchange = contoh);
  const f = $("#kaFile"); if (f) f.onchange = e => { const file = e.target.files[0]; if (!file) return; e.target.value = "";
    const r = new FileReader(); r.onload = async () => {
      const img = await muatGambar(String(r.result)); if (!img) return toast("Gambar tidak terbaca");
      const o = opsi(), W = Math.round(o.kartu_lebar * PX_MM), H = Math.round(o.kartu_tinggi * PX_MM);
      const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      const sk = Math.max(W / img.width, H / img.height); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(img, (W - img.width * sk) / 2, (H - img.height * sk) / 2, img.width * sk, img.height * sk);
      let q = 0.88; latarBaru = c.toDataURL("image/jpeg", q); while (latarBaru.length > 1_300_000 && q > 0.4) { q -= 0.1; latarBaru = c.toDataURL("image/jpeg", q); }
      latarImg = await muatGambar(latarBaru); latarKode = "unggah"; $("#kaHapus").hidden = false; if ($("#kaA").value === "desain") $("#kaA").value = "tengah";
      if (Math.abs(img.width / img.height - W / H) > 0.03) toast("Perbandingan gambar berbeda dengan ukuran kartu — gambar dipotong menyesuaikan. Periksa ukuran kartu.");
      contoh();
    }; r.readAsDataURL(file); };
  const hp = $("#kaHapus"); if (hp) hp.onclick = () => { latarBaru = ""; latarImg = null; latarKode = ""; hp.hidden = true; contoh(); };
  $$("[data-bawaan]", $("#aKartu")).forEach(kp => kp.onclick = async () => {
    const k = kp.dataset.bawaan, bw = LATAR_BAWAAN[k]; latarBaru = "bawaan:" + k; latarKode = latarBaru; latarImg = await muatGambar(bw.src);
    $("#kaL").value = bw.lebar; $("#kaT").value = bw.tinggi; $("#kaA").value = "desain"; $("#kaHapus").hidden = false; contoh();
    toast(`Desain ${bw.nama} dipilih. Tekan Simpan pengaturan kartu.`);
  });
  const ff = $("#kaFont"); if (ff) ff.onchange = e => { const file = e.target.files[0]; if (!file) return; e.target.value = "";
    if (file.size > 1_400_000) return toast("File font terlalu besar (maks ± 1,4 MB)");
    const r = new FileReader(); r.onload = () => { fontBaru = String(r.result); $("#kaH").value = "kustom"; $("#kaFontKet").textContent = file.name + " — belum disimpan"; contoh(); }; r.readAsDataURL(file); };
  const sv = $("#kaSimpan"); if (sv) sv.onclick = e => coba(async () => {
    const body = opsi(); if (latarBaru !== undefined) body.kartu_latar = latarBaru; if (fontBaru) body.kartu_font = fontBaru;
    await api("PUT", "/api/pengaturan", body); await muatUlang(); latarKartu = { kode: "", img: null }; toast("Pengaturan kartu tersimpan"); aturKartu();
  }, e.target);
  contoh();
}

/** Nota / invoice A4: keterangan toko, rekening, dan tanda tangan elektronik (digambar langsung di layar). */
async function aturNota(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || !$("#aNota")) return;
  const pusat = LOKAL && B.cabang;
  $("#aNota").innerHTML = `<h3 style="font-size:17px">📄 Nota / Invoice (setengah A4)</h3>
    <p class="small muted" style="margin:0">Format nota seperti invoice toko. Dibuka dari struk transaksi → <b>📄 Nota</b>; isinya bisa diedit sebelum diunduh (gambar / PDF) atau dicetak. Lebar setengah A4 (210 mm), tingginya mengikuti jumlah barang.</p>
    ${pusat ? `<p class="note" style="margin:0">Diatur di server (browser), lalu otomatis ikut ke perangkat ini.</p>` : ""}
    <label class="f">Keterangan di bawah nama toko<input type="text" id="ivTag" value="${esc(s.inv_tagline)}" ${pusat ? "disabled" : ""}></label>
    <label class="f">Info rekening (kiri bawah)<textarea id="ivBank" rows="2" ${pusat ? "disabled" : ""}>${esc(s.inv_bank)}</textarea></label>
    <div class="row"><label class="f grow">Nama penanda tangan<input type="text" id="ivNama" value="${esc(s.inv_ttd_nama)}" ${pusat ? "disabled" : ""}></label><label class="f grow">Jabatan<input type="text" id="ivJab" value="${esc(s.inv_ttd_jabatan)}" ${pusat ? "disabled" : ""}></label></div>
    <div class="small"><b>Tanda tangan elektronik</b> — ${esc(s.inv_ttd_nama || "penanda tangan")} menggambar tanda tangannya sendiri di kotak ini (jari / mouse / pena).</div>
    <div class="ttd-kotak"><canvas id="ivPad" width="560" height="200" aria-label="Kotak tanda tangan"></canvas>${s.inv_ttd ? `<img id="ivLama" src="${s.inv_ttd}" alt="Tanda tangan tersimpan">` : ""}</div>
    <div class="row">${pusat ? "" : `<button class="btn sm" id="ivUlang" type="button">${s.inv_ttd ? "Gambar ulang" : "Hapus coretan"}</button>${s.inv_ttd ? `<button class="btn sm danger" id="ivHapus" type="button">Hapus tanda tangan</button>` : ""}`}</div>
    ${pusat ? "" : `<button class="btn pri" id="ivSimpan" type="button">Simpan pengaturan nota</button>`}`;
  if (pusat) return;
  const pad = $("#ivPad"), g = pad.getContext("2d"), lama = $("#ivLama");
  let ada = false, coret = false, minX = 1e9, minY = 1e9, maxX = 0, maxY = 0;
  g.lineWidth = 3.2; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#14213d";
  const titik = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
  const catat = (x, y) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); };
  pad.style.touchAction = "none";
  pad.onpointerdown = e => { if (lama) lama.hidden = true; coret = true; ada = true; pad.setPointerCapture?.(e.pointerId); const [x, y] = titik(e); catat(x, y); g.beginPath(); g.moveTo(x, y); };
  pad.onpointermove = e => { if (!coret) return; const [x, y] = titik(e); catat(x, y); g.lineTo(x, y); g.stroke(); };
  pad.onpointerup = pad.onpointercancel = () => { coret = false; };
  const kosongkan = () => { g.clearRect(0, 0, pad.width, pad.height); ada = false; minX = minY = 1e9; maxX = maxY = 0; };
  $("#ivUlang").onclick = () => { kosongkan(); if (lama) lama.hidden = true; };
  const hp = $("#ivHapus"); if (hp) hp.onclick = () => konfirmasi("Hapus tanda tangan?", "Nota akan menampilkan nama penanda tangan saja.", "Hapus", () => coba(async () => { await api("PUT", "/api/pengaturan", { inv_ttd: "" }); await muatUlang(); aturNota(); }));
  $("#ivSimpan").onclick = e => coba(async () => {
    const body = { inv_tagline: $("#ivTag").value, inv_bank: $("#ivBank").value, inv_ttd_nama: $("#ivNama").value, inv_ttd_jabatan: $("#ivJab").value };
    if (ada && maxX > minX) { // potong ke area coretan supaya ringan
      const p = 8, x = Math.max(0, minX - p), y = Math.max(0, minY - p), w = Math.min(pad.width, maxX + p) - x, h = Math.min(pad.height, maxY + p) - y;
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(pad, x, y, w, h, 0, 0, w, h);
      body.inv_ttd = c.toDataURL("image/png");
    }
    await api("PUT", "/api/pengaturan", body); await muatUlang(); toast("Pengaturan nota tersimpan"); aturNota();
  }, e.target);
}

/** Canva: link desain kartu, akun, dan cara membuka di perangkat ini (aplikasi / browser). */
async function aturCanva(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || !$("#aCanva")) return;
  const pusat = LOKAL && B.cabang;
  $("#aCanva").innerHTML = `<h3 style="font-size:17px">🎨 Canva — kartu ucapan</h3>
    ${pusat ? `<p class="note" style="margin:0">Link & akun Canva diatur di server (browser), lalu otomatis ikut ke sini. Cara membuka bisa dipilih untuk perangkat ini.</p>` : ""}
    <p class="small muted" style="margin:0">Buka desain kartu toko di Canva → <b>Bagikan → Salin link</b>, lalu tempel di sini. Di kasir, tombol <b>Buka Canva</b> menyalin isi kartu lalu membuka desain ini: tinggal tempel teksnya.</p>
    <label class="f">Link desain / template Canva<input type="url" id="cvUrl" value="${esc(s.canva_url || "")}" placeholder="https://www.canva.com/design/…" ${pusat ? "disabled" : ""}></label>
    <label class="f">Email akun Canva toko (pengingat akun yang dipakai)<input type="email" id="cvEmail" value="${esc(s.canva_email || "")}" placeholder="toko@gmail.com" ${pusat ? "disabled" : ""}></label>
    <label class="f">Buka Canva di perangkat ini<select id="cvBuka">
      <option value="aplikasi" ${D.canvaBuka !== "web" ? "selected" : ""}>Aplikasi Canva${NATIVE ? ketAplikasi(PAKET.canva) : " (bila terpasang)"}</option>
      <option value="web" ${D.canvaBuka === "web" ? "selected" : ""}>Browser (canva.com)</option></select></label>
    <p class="small muted" style="margin:0">${NATIVE ? "Aplikasi Canva" : "Di komputer, link Canva dibuka di browser. Aplikasi Canva desktop"} langsung menampilkan desain bila sudah masuk dengan akun${s.canva_email ? " <b>" + esc(s.canva_email) + "</b>" : " Canva toko"}. Bila belum masuk, Canva meminta masuk dulu (sekali saja).${NATIVE && !bisaPilihAplikasi() ? " Untuk memaksa buka di browser, pasang aplikasi versi terbaru." : ""}</p>
    <div class="row"><button class="btn sm" id="cvUji" type="button">Buka Canva</button></div>
    ${pusat ? "" : `<button class="btn pri" id="cvSimpan" type="button">Simpan pengaturan Canva</button>`}`;
  $("#cvBuka").onchange = e => { D.canvaBuka = e.target.value; simpanD(); toast("Disimpan untuk perangkat ini"); };
  $("#cvUji").onclick = () => { const u = $("#cvUrl").value.trim() || B.toko.canva_url; if (!u) return toast("Isi link Canva dulu"); bukaCanva(u); };
  const sv = $("#cvSimpan"); if (sv) sv.onclick = e => coba(async () => {
    await api("PUT", "/api/pengaturan", { canva_url: $("#cvUrl").value.trim(), canva_email: $("#cvEmail").value.trim() });
    await muatUlang(); toast("Pengaturan Canva tersimpan"); aturCanva();
  }, e.target);
}
/** Jam operasional, shift kerja, lembur, dan tarif insentif lain. */
async function aturJam(){
  const el = $("#aJam"); if (!el) return;
  const J = await coba(() => api("GET", "/api/jam-kerja")); if (!J || !$("#aJam")) return;
  const pusat = LOKAL && B.cabang, dis = pusat ? "disabled" : "";
  const barisShift = (x, i) => `<div class="jShift stack" style="gap:6px;border:1px solid var(--line);border-radius:10px;padding:8px">
    <div class="row" style="flex-wrap:nowrap;align-items:center"><input type="text" class="jN" value="${esc(x.nama)}" maxlength="30" aria-label="Nama shift" style="flex:1;min-width:0;font-weight:700" ${dis}>
      ${pusat ? "" : `<button class="btn sm ghost" data-hapus-shift="${i}" type="button" aria-label="Hapus shift">✕</button>`}</div>
    <div class="row" style="flex-wrap:nowrap"><label class="f" style="flex:1;min-width:0">Masuk<input type="time" class="jM" value="${esc(x.masuk)}" style="padding-left:8px;padding-right:4px" ${dis}></label><label class="f" style="flex:1;min-width:0">Pulang<input type="time" class="jP" value="${esc(x.pulang)}" style="padding-left:8px;padding-right:4px" ${dis}></label></div></div>`;
  const URUT_HARI = [1, 2, 3, 4, 5, 6, 0], NM_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const jh = J.jam_hari || {};
  const opsiLibur = v => `<option value="">Tidak tetap</option>${URUT_HARI.map(h => `<option value="${h}" ${String(v ?? "") === String(h) ? "selected" : ""}>Libur ${NM_HARI[h]}</option>`).join("")}`;
  const opsiShift = v => `<option value="">Otomatis</option>${J.shifts.map((x, i) => `<option value="${i + 1}" ${String(v) === String(i + 1) ? "selected" : ""}>${esc(x.nama)} (${x.masuk}–${x.pulang})</option>`).join("")}`;
  el.innerHTML = `<h3 style="font-size:17px">⏱️ Jam kerja, lembur & insentif lain</h3>
    ${pusat ? `<p class="note" style="margin:0">Diatur di server (browser) → Pengaturan, lalu otomatis ikut ke perangkat ini.</p>` : ""}
    <div class="row"><label class="f grow">Toko buka (hari biasa)<input type="time" id="jBuka" value="${esc(J.jam_buka)}" ${dis}></label><label class="f grow">Toko tutup<input type="time" id="jTutup" value="${esc(J.jam_tutup)}" ${dis}></label></div>
    <h4 style="margin:4px 0 0">Jam toko per hari</h4>
    <p class="small muted" style="margin:0">Centang hari yang jamnya berbeda. Di hari itu semua karyawan memakai jam toko hari itu (terlambat & lembur dihitung dari situ). Hari lain memakai shift biasa.</p>
    <div class="stack" id="jHari" style="gap:6px">${URUT_HARI.map(h => { const x = jh[h]; return `<div class="row jhari" data-h="${h}" style="flex-wrap:nowrap;align-items:center;gap:8px">
      <label class="row" style="width:112px;flex:none;flex-wrap:nowrap;gap:6px"><input type="checkbox" class="jhK" ${x ? "checked" : ""} ${dis}> <b>${NM_HARI[h]}</b></label>
      <input type="time" class="jhB" value="${esc(x ? x.buka : J.jam_buka)}" ${x ? "" : "disabled"} ${dis} style="flex:1;min-width:0;padding-left:8px;padding-right:4px" aria-label="Buka ${NM_HARI[h]}">
      <span class="muted">–</span><input type="time" class="jhT" value="${esc(x ? x.tutup : J.jam_tutup)}" ${x ? "" : "disabled"} ${dis} style="flex:1;min-width:0;padding-left:8px;padding-right:4px" aria-label="Tutup ${NM_HARI[h]}"></div>`; }).join("")}</div>
    <h4 style="margin:4px 0 0">Shift karyawan</h4>
    <div class="stack" id="jShifts">${J.shifts.map(barisShift).join("")}</div>
    ${pusat ? "" : `<button class="btn sm" id="jAddShift" type="button" style="align-self:flex-start">+ Tambah shift</button>`}
    <h4 style="margin:4px 0 0">Lembur</h4>
    <p class="small muted" style="margin:0">Dihitung otomatis dari absen: datang sebelum jam masuk shift + pulang setelah jam pulang shift. Jam absen mengikuti jam saat absen (tidak bisa diisi manual).</p>
    <div class="row"><label class="f grow">Upah lembur per jam (Rp)<input type="number" id="jUpah" value="${J.lembur_per_jam}" min="0" step="500" inputmode="numeric" ${dis}></label>
      <label class="f grow">Pembulatan<select id="jBulat" ${dis}>${[[1, "Per menit"], [15, "Per 15 menit"], [30, "Per 30 menit"], [60, "Per 1 jam"]].map(([v, t]) => `<option value="${v}" ${J.lembur_bulat === v ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
    <p class="small muted" style="margin:0">Pembulatan ke bawah. Contoh per 30 menit: lembur 50 menit dihitung 30 menit. Upah bisa diubah kapan saja (tentatif); rekap insentif memakai upah yang berlaku saat dibuka.</p>
    <h4 style="margin:4px 0 0">Insentif lain (nominal bawaan per kegiatan)</h4>
    <div class="row"><label class="f grow">Jasa kurir non online<input type="number" id="jKurir" value="${J.ins_kurir}" min="0" step="500" inputmode="numeric" ${dis}></label>
      <label class="f grow">Kerja lapangan<input type="number" id="jLap" value="${J.ins_lapangan}" min="0" step="500" inputmode="numeric" ${dis}></label>
      <label class="f grow">Buat konten<input type="number" id="jKonten" value="${J.ins_konten}" min="0" step="500" inputmode="numeric" ${dis}></label>
      <label class="f grow">Dekorasi (per orang)<input type="number" id="jDekor" value="${J.ins_dekorasi ?? 100000}" min="0" step="5000" inputmode="numeric" ${dis}></label></div>
    <p class="small muted" style="margin:0">Dicatat di menu <b>Produksi</b> → Insentif lain. Nominal bisa disesuaikan saat mencatat.</p>
    <h4 style="margin:4px 0 0">Shift & hari libur tiap karyawan</h4>
    <p class="small muted" style="margin:0">"Otomatis" memilih shift yang jam masuknya paling dekat dengan jam datang. Libur 1 hari per minggu: pilih harinya — di Rekap Absen tampil siapa yang libur, dan absen di hari libur diberi tanda.</p>
    <div class="stack" id="jKary">${J.karyawan.filter(k => k.aktif).map(k => `<div class="stack" style="gap:4px;border-bottom:1px solid var(--line);padding-bottom:8px"><b>${esc(k.nama)} <span class="small muted" style="font-weight:400">${k.peran}</span></b><div class="row" style="flex-wrap:nowrap;gap:6px"><select data-uid="${k.id}" class="jkS" style="flex:1;min-width:0" aria-label="Shift ${esc(k.nama)}" ${dis}>${opsiShift(k.shift)}</select><select data-uid="${k.id}" class="jkL" style="flex:1;min-width:0" aria-label="Hari libur ${esc(k.nama)}" ${dis}>${opsiLibur(k.libur)}</select></div></div>`).join("")}</div>
    ${pusat ? "" : `<button class="btn pri" id="jSimpan" type="button">Simpan jam kerja & insentif</button>`}`;
  if (pusat) return;
  const ambilShift = () => $$("#jShifts .jShift").map(r => ({ nama: $(".jN", r).value.trim(), masuk: $(".jM", r).value, pulang: $(".jP", r).value }));
  $("#jAddShift").onclick = () => { J.shifts = ambilShift(); J.shifts.push({ nama: `Shift ${J.shifts.length + 1}`, masuk: "09:00", pulang: "17:00" }); $("#jShifts").innerHTML = J.shifts.map(barisShift).join(""); pasangHapus(); };
  const pasangHapus = () => $$("[data-hapus-shift]").forEach(b => b.onclick = () => {
    J.shifts = ambilShift(); if (J.shifts.length <= 1) return toast("Minimal satu shift");
    J.shifts.splice(+b.dataset.hapusShift, 1); $("#jShifts").innerHTML = J.shifts.map(barisShift).join(""); pasangHapus();
  });
  pasangHapus();
  $$("#jHari .jhari").forEach(r => $(".jhK", r).onchange = e => { $(".jhB", r).disabled = $(".jhT", r).disabled = !e.target.checked; });
  $("#jSimpan").onclick = e => coba(async () => {
    const jam_hari = {}; $$("#jHari .jhari").forEach(r => { if ($(".jhK", r).checked) jam_hari[r.dataset.h] = { buka: $(".jhB", r).value, tutup: $(".jhT", r).value }; });
    await api("PUT", "/api/jam-kerja", { jam_buka: $("#jBuka").value, jam_tutup: $("#jTutup").value, shifts: ambilShift(),
      lembur_per_jam: num($("#jUpah").value), lembur_bulat: +$("#jBulat").value,
      ins_kurir: num($("#jKurir").value), ins_lapangan: num($("#jLap").value), ins_konten: num($("#jKonten").value), ins_dekorasi: num($("#jDekor").value),
      jam_hari, shift_karyawan: $$("#jKary .jkS").map(x => ({ user_id: +x.dataset.uid, shift: x.value })), libur_karyawan: $$("#jKary .jkL").map(x => ({ user_id: +x.dataset.uid, libur: x.value })) });
    await muatUlang(); toast("Jam kerja & insentif tersimpan"); aturJam();
  }, e.target);
}
/** Hard reset: mulai input dari awal (butuh kode reset; bawaan "OK", bisa diganti). */
async function aturReset(){
  const el = $("#aReset"); if (!el) return;
  const pusat = LOKAL && B.cabang;
  const R = pusat ? null : await api("GET", "/api/reset").catch(() => null); if (!$("#aReset")) return;
  el.innerHTML = `<h3 style="font-size:17px">⚠️ Hard reset (mulai dari awal)</h3>
    ${pusat ? `<p class="note" style="margin:0">Perangkat ini tersambung ke server pusat. Hard reset dilakukan dari server (browser); perangkat ini ikut kosong otomatis saat sinkron.</p>` : `
    <p class="small muted" style="margin:0">Untuk input ulang dari awal. Akun karyawan, PIN, dan pengaturan toko <b>tidak</b> ikut terhapus. Simpan cadangan dulu sebelum reset.</p>
    <label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="rsT" style="margin-top:4px;flex:none"> <span><b>Hapus semua transaksi & catatan</b><br><span class="small muted">Penjualan, pesanan, riwayat stok, produksi, insentif, pengeluaran, absensi, gaji, kasbon.</span></span></label>
    <label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="rsS" style="margin-top:4px;flex:none"> <span><b>Nolkan semua stok</b><br><span class="small muted">Barang tetap ada, stoknya jadi 0 untuk diisi ulang di menu Stok.</span></span></label>
    <label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="rsK" style="margin-top:4px;flex:none"> <span><b>Hapus semua barang</b> (produk jadi & bahan baku)<br><span class="small muted">Katalog dikosongkan, barang dibuat ulang dari awal.</span></span></label>
    <button class="btn danger" id="rsGo" type="button">Hard reset…</button>
    <hr class="sep">
    <p class="small" style="margin:0"><b>Hapus transaksi lama saja.</b> Semua transaksi & catatan yang tanggalnya <u>sebelum</u> tanggal ini dihapus (penjualan, pesanan, riwayat stok, produksi, insentif, pengeluaran, absensi, gaji, kasbon). Data mulai tanggal ini tetap. Stok, barang, akun, dan pengaturan tidak berubah.</p>
    <label class="f">Hapus semua yang sebelum tanggal<input type="date" id="rsTgl" value="${today().slice(0, 8)}15"></label>
    <div class="small muted" id="rsJml">Menghitung…</div>
    <button class="btn danger" id="rsLama" type="button">Hapus transaksi lama…</button>
    <details><summary class="small"><b>Ganti kode reset</b> ${R && R.kodeBawaan ? `<span class="pill warn">masih bawaan "OK"</span>` : ""}</summary>
      <div class="stack" style="margin-top:8px">
        <label class="f">Kode reset sekarang<input type="password" id="rkL" autocomplete="off"></label>
        <label class="f">Kode reset baru<input type="password" id="rkB" autocomplete="off"></label>
        <label class="f">Ulangi kode baru<input type="password" id="rkB2" autocomplete="off"></label>
        <button class="btn" id="rkOk" type="button">Simpan kode reset</button>
      </div></details>`}`;
  if (pusat) return;
  const NAMA_TBL = { sales: "penjualan/pesanan", stock_moves: "riwayat stok", produksi: "produksi", insentif_bayar: "bayar insentif", insentif_lain: "insentif lain", kasbon: "kasbon", gaji_bayar: "gaji", expenses: "pengeluaran", absen: "absensi" };
  const teksJumlah = j => { const a = Object.entries(j || {}).filter(([, n]) => n > 0).map(([t, n]) => `${n} ${NAMA_TBL[t] || t}`); return a.length ? a.join(", ") : "tidak ada"; };
  let jml = null;
  const hitung = async () => {
    const t = $("#rsTgl").value; jml = null;
    if (!t) { $("#rsJml").textContent = "Pilih tanggal."; return; }
    $("#rsJml").textContent = "Menghitung…";
    const r = await api("GET", "/api/reset?sebelum=" + encodeURIComponent(t)).catch(() => null);
    if (!$("#rsJml") || $("#rsTgl").value !== t) return;
    jml = r && r.jumlah; $("#rsJml").innerHTML = jml ? `Akan dihapus (sebelum ${esc(tglID(t))}): <b>${esc(teksJumlah(jml))}</b>` : "Gagal menghitung.";
  };
  $("#rsTgl").onchange = hitung; hitung();
  $("#rsLama").onclick = () => {
    const t = $("#rsTgl").value; if (!t) return toast("Pilih tanggal dulu");
    modal(`<h3>⚠️ Hapus transaksi lama</h3><p>Semua transaksi & catatan <b>sebelum ${esc(tglHari(t))}</b> dihapus${jml ? `: <b>${esc(teksJumlah(jml))}</b>` : ""}. Tindakan ini <b>tidak bisa dibatalkan</b>${LOKAL ? "" : " dan perangkat kasir yang tersambung ikut menghapusnya saat sinkron"}. Stok barang tidak berubah.</p>
      <p class="small muted">Saran: unduh cadangan database dulu (bagian Cadangan di bawah).</p>
      <label class="f">Masukkan kode reset admin<input type="password" id="rsKode2" autocomplete="off" placeholder="Kode reset"></label>
      <div class="actions"><button class="btn" data-close>Batal</button><button class="btn danger" id="rsYa2" type="button">Hapus sekarang</button></div>`, m => {
      $("#rsKode2", m).focus();
      $("#rsYa2", m).onclick = e => coba(async () => {
        const r = await api("POST", "/api/reset", { sebelum: t, kode: $("#rsKode2", m).value });
        closeModal(); await muatUlang(); renderNav();
        toast("Terhapus: " + teksJumlah(r.dihapus)); vAtur();
        return r;
      }, e.target);
    });
  };
  $("#rsGo").onclick = () => {
    const pilih = { transaksi: $("#rsT").checked, stok: $("#rsS").checked, katalog: $("#rsK").checked };
    if (!pilih.transaksi && !pilih.stok && !pilih.katalog) return toast("Centang data yang mau direset");
    const daftarTeks = [pilih.transaksi && "semua transaksi & catatan", pilih.stok && "stok jadi 0", pilih.katalog && "semua barang"].filter(Boolean).join(", ");
    modal(`<h3>⚠️ Hard reset</h3><p>Yang dihapus: <b>${daftarTeks}</b>. Tindakan ini <b>tidak bisa dibatalkan</b>${LOKAL ? "" : " dan perangkat kasir yang tersambung ikut dikosongkan saat sinkron"}.</p>
      <label class="f">Masukkan kode reset admin<input type="password" id="rsKode" autocomplete="off" placeholder="Kode reset"></label>
      <div class="actions"><button class="btn" data-close>Batal</button><button class="btn danger" id="rsYa" type="button">Reset sekarang</button></div>`, m => {
      $("#rsKode", m).focus();
      $("#rsYa", m).onclick = e => coba(async () => {
        const r = await api("POST", "/api/reset", { ...pilih, kode: $("#rsKode", m).value });
        closeModal(); resetCart();
        await muatUlang(); renderNav(); toast("Hard reset selesai"); vAtur();
        return r;
      }, e.target);
    });
  };
  $("#rkOk").onclick = e => {
    if ($("#rkB").value !== $("#rkB2").value) return toast("Kode baru dan ulangannya tidak sama");
    coba(async () => { await api("PUT", "/api/reset/kode", { lama: $("#rkL").value, baru: $("#rkB").value }); toast("Kode reset diganti"); aturReset(); }, e.target);
  };
}
async function aturUser(){
  const list = await coba(() => api("GET", "/api/users")); if (!list || view !== "atur") return;
  $("#aUser").innerHTML = `<h3 style="font-size:17px">Pengguna</h3>
    <p class="small muted" style="margin:0">Karyawan tanpa PIN tetap muncul sebagai pembuat di Produksi, tapi tidak bisa masuk.</p>
    <div class="list">${list.map(u => `<div class="li click ${u.aktif ? "" : "void"}" data-id="${u.id}"><div class="main"><div class="t">${esc(u.nama)}</div><div class="small muted">${u.peran === "admin" ? "Admin" : "Karyawan"} · ${u.aktif ? (u.bisa_masuk ? "bisa masuk" : "belum punya PIN") : "nonaktif"}</div></div><span class="pill ${u.peran === "admin" ? "ok" : "mut"}">${u.peran.toUpperCase()}</span></div>`).join("")}</div>
    <button class="btn" id="uAdd" type="button">+ Tambah pengguna</button>`;
  $("#uAdd").onclick = () => formUser(null);
  $$("#aUser .li").forEach(r => r.onclick = () => formUser(list.find(u => u.id === +r.dataset.id)));
}
function formUser(u){
  modal(`<h3>${u ? "Ubah " + esc(u.nama) : "Tambah pengguna"}</h3>
    <div class="stack">
      <label class="f">Nama (dipakai untuk masuk)<input type="text" id="uN" value="${esc(u ? u.nama : "")}" maxlength="40"></label>
      <label class="f">Peran<select id="uR"><option value="karyawan" ${u?.peran !== "admin" ? "selected" : ""}>Karyawan: kasir, produksi, stok, masuk/keluar, opname</option><option value="admin" ${u?.peran === "admin" ? "selected" : ""}>Admin: semua menu termasuk laporan & pengaturan</option></select></label>
      <label class="f">${u ? "Password / PIN baru (kosongkan bila tidak diganti)" : "Password / PIN (kosongkan bila belum perlu masuk)"}<input type="password" id="uP" autocomplete="new-password"></label>
      <p class="small muted" style="margin:0">Karyawan: PIN minimal 4 angka. Admin: password minimal 8 karakter.</p>
      ${u ? `<label class="row small"><input type="checkbox" id="uA" ${u.aktif ? "checked" : ""}> Aktif</label>` : ""}
      ${u && u.bisa_masuk && u.peran !== "admin" ? `<label class="row small"><input type="checkbox" id="uX"> Cabut PIN (tidak bisa masuk lagi)</label>` : ""}
    </div>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="uOk">Simpan</button></div>`, m => {
      $("#uOk", m).onclick = e => coba(async () => {
        const body = { nama: $("#uN", m).value, peran: $("#uR", m).value };
        if ($("#uP", m).value) body.password = $("#uP", m).value;
        if (u) { body.aktif = $("#uA", m).checked; if ($("#uX", m)?.checked) body.hapusPassword = true; await api("PUT", `/api/users/${u.id}`, body); }
        else await api("POST", "/api/users", body);
        closeModal(); toast("Pengguna tersimpan"); await muatUlang(); aturUser();
      }, e.target);
    });
}
async function aturSync(){
  const s = await coba(() => api("GET", "/api/pengaturan")); if (!s || view !== "atur") return;
  const st = s.sync;
  if (LOKAL && s.cabang_url) { $("#aSync").innerHTML = `<h3 style="font-size:17px">Sinkron ke Google Sheet</h3><p class="small muted" style="margin:0">Perangkat ini tersambung ke server pusat. Server pusat yang mengirim semua transaksi ke Google Sheet.</p>`; return; }
  $("#aSync").innerHTML = `<h3 style="font-size:17px">Sinkron ke Google Sheet</h3>
    <p class="small muted" style="margin:0">${LOKAL ? "Aplikasi" : "Server"} mengirim setiap transaksi, mutasi, opname, produksi, insentif dan pengeluaran ke tab <b>APP …</b> di sheet PEMBUKUAN RG 2026${LOKAL ? " setiap kali HP terhubung internet" : ""}. Tab lama tidak diubah.</p>
    <label class="f">URL Web App Apps Script<input type="url" id="sU" value="${esc(s.sync_url)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <div class="row"><button class="btn" id="sUSave" type="button">Simpan URL</button><button class="btn pri" id="sGo" type="button">Kirim sekarang</button></div>
    <p class="small ${st.galat && st.menunggu ? "" : "muted"}" style="margin:0;${st.galat && st.menunggu ? "color:var(--bad)" : ""}">${st.menunggu} baris menunggu${st.terakhir ? " · terakhir terkirim " + new Date(st.terakhir).toLocaleString("id-ID") : ""}${st.galat && st.menunggu ? " · galat: " + esc(st.galat) : ""}</p>
    <hr class="sep">
    <label class="f">ID Google Sheet (untuk tarik daftar barang)<input type="text" id="sId" value="${esc(s.sheet_id)}"></label>
    <label class="row small"><input type="checkbox" id="pullStok"> Timpa juga angka stok dengan angka di sheet</label>
    <div class="row"><button class="btn" id="pullP" type="button">Tarik produk (READY STOK)</button><button class="btn" id="pullB" type="button">Tarik bahan (STOK OPNAME)</button></div>
    <p class="small muted" style="margin:0">Sheet harus bisa dilihat oleh siapa saja yang memiliki link.</p>`;
  $("#sUSave").onclick = e => coba(async () => { await api("PUT", "/api/pengaturan", { sync_url: $("#sU").value.trim() }); toast("URL tersimpan"); aturSync(); cekSync(); }, e.target);
  $("#sGo").onclick = e => coba(async () => { const r = await api("POST", "/api/sync/kirim"); toast(r.terkirim ? `${r.terkirim} baris terkirim` : (r.alasan || (r.galat ? "Gagal: " + r.galat : "Tidak ada yang perlu dikirim"))); aturSync(); cekSync(); }, e.target);
  const tarik = jenis => e => coba(async () => {
    await api("PUT", "/api/pengaturan", { sheet_id: $("#sId").value.trim() });
    toast("Mengambil data dari Google Sheet…");
    const r = await api("POST", "/api/sync/tarik", { jenis, timpa_stok: $("#pullStok").checked });
    await muatUlang(); toast(`${jenis === "produk" ? "Produk" : "Bahan"}: ${r.baru} baru, ${r.diperbarui} diperbarui`);
  }, e.target);
  $("#pullP").onclick = tarik("produk"); $("#pullB").onclick = tarik("bahan");
}

/* ---------- Server pusat: perangkat offline (iMin) mengirim transaksinya ke server saat bisa dihubungi ---------- */
/** Server toko di Cloudflare (gratis, menyala 24 jam). Dipakai sebagai alamat bawaan di aplikasi. */
const SERVER_TOKO = "https://pos.richgallery.my.id";
const waktuLokal = iso => iso ? new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "-";
/** Daftar perangkat kasir (aplikasi) yang tersambung ke server: izin absen, ganti nama, cabut.
 *  Tampil di server (browser) dan juga di aplikasi perangkat untuk admin (diteruskan ke server). */
async function daftarPerangkatCabang(el, kodeIni = ""){
  const muat = () => daftarPerangkatCabang(el, kodeIni);
    const d = await coba(() => api("GET", "/api/cabang/perangkat")); if (!d || view !== "atur" || !document.body.contains(el)) return;
    el.innerHTML = `<h3 style="font-size:17px">Perangkat cabang${kodeIni ? " (semua aplikasi kasir)" : ""}</h3>
      <p class="small muted" style="margin:0">Perangkat kasir (mis. iMin) yang bekerja offline dan mengirim transaksinya ke server ini. Sambungkan dari Pengaturan di perangkat itu.</p>
      ${d.length ? d.map(x => `<div class="row" style="border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:var(--surface);align-items:center">
        <div style="flex:1;min-width:0"><b>${esc(x.kode)} · ${esc(x.nama)}</b>${x.kode === kodeIni ? ` <span class="pill ok">perangkat ini</span>` : ""}${x.dicabut ? ` <span class="pill mut">dicabut</span>` : ""}
          <div class="small muted">Terakhir: ${x.terakhir ? waktuLokal(x.terakhir.replace(" ", "T") + "Z") : "belum pernah"} · ${x.diterima} transaksi diterima${x.ditolak ? ` · <span style="color:var(--bad)">${x.ditolak} ditolak</span>` : ""}</div></div>
        ${x.dicabut ? "" : `<button class="btn sm ${x.absen ? "pri" : ""}" data-absen="${x.id}" data-v="${x.absen ? 0 : 1}" type="button">${x.absen ? "✓ Boleh absen" : "Izinkan absen"}</button><button class="btn sm" data-nama="${x.id}" type="button">Ganti nama</button><button class="btn sm danger" data-cabut="${x.id}" type="button">Cabut</button>`}</div>`).join("")
        : `<div class="empty">Belum ada perangkat yang tersambung.</div>`}`;
    el.querySelectorAll("[data-absen]").forEach(b => b.onclick = () => coba(async () => {
      await api("PUT", `/api/cabang/perangkat/${b.dataset.absen}`, { absen: b.dataset.v === "1" });
      await cekKiosk(); renderNav();
      toast(b.dataset.v === "1" ? "Perangkat diizinkan untuk absen karyawan" : "Izin absen dicabut"); muat();
    }, b));
    el.querySelectorAll("[data-nama]").forEach(b => b.onclick = () => {
      const x = d.find(y => y.id === +b.dataset.nama);
      modal(`<h3>Ganti nama perangkat ${esc(x.kode)}</h3>
        <label class="f">Nama perangkat<input type="text" id="pn" value="${esc(x.nama)}" maxlength="40" placeholder="Contoh: iMin Kasir Depan"></label>
        <p class="small muted" style="margin:0">Nama baru otomatis tampil juga di perangkat itu saat sinkron berikutnya. Seri nota (${esc(x.kode)}) tidak berubah.</p>
        <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="pok" type="button">Simpan</button></div>`, m => {
        $("#pok", m).onclick = e => coba(async () => { await api("PUT", `/api/cabang/perangkat/${x.id}`, { nama: $("#pn", m).value }); closeModal(); toast("Nama perangkat diganti"); muat(); }, e.target);
      });
    });
    el.querySelectorAll("[data-cabut]").forEach(b => b.onclick = () => konfirmasi("Cabut perangkat ini?", "Perangkat tidak bisa mengirim transaksi lagi sampai disambungkan ulang. Data yang sudah diterima tetap ada.", "Cabut", async () => { await api("DELETE", `/api/cabang/perangkat/${b.dataset.cabut}`); toast("Perangkat dicabut"); muat(); }));
}
async function aturCabang(){
  const el = $("#aCabang"); if (!el) return;
  if (!LOKAL) { // di server: daftar perangkat yang tersambung
    await daftarPerangkatCabang(el);
    return;
  }
  const st = await coba(() => api("GET", "/api/cabang")); if (!st || view !== "atur") return;
  if (!st.aktif) {
    el.innerHTML = `<h3 style="font-size:17px">Server pusat (sinkron otomatis)</h3>
      <p class="small muted" style="margin:0">Perangkat ini tetap bekerja offline. Begitu server pusat bisa dihubungi, transaksi otomatis terkirim ke sana, dan harga, produk, stok serta akun dari server masuk ke sini.</p>
      <p class="note" style="margin:0"><b>Sebelum menyambung:</b> pindahkan dulu data perangkat ini ke server (Simpan cadangan di sini, lalu pulihkan di server). Setelah tersambung, produk, akun dan pengaturan toko diubah di server saja.</p>
      <label class="f">Alamat server<input type="url" id="cbUrl" value="${esc(SERVER_TOKO)}" placeholder="${esc(SERVER_TOKO)}" autocomplete="off"></label>
      <label class="f">Nama admin di server<input type="text" id="cbNama" value="${esc(B.me.nama)}" autocomplete="off"></label>
      <label class="f">Password admin di server<input type="password" id="cbPw" autocomplete="off"></label>
      <label class="f">Nama perangkat ini<input type="text" id="cbAlat" value="iMin kasir" maxlength="40"></label>
      <button class="btn pri" id="cbGo" type="button">Sambungkan ke server pusat</button>`;
    const isian = () => ({ url: $("#cbUrl").value.trim(), nama: $("#cbNama").value.trim(), password: $("#cbPw").value, perangkat: $("#cbAlat").value.trim() });
    const sambung = (opsi = {}, tombol) => coba(async () => {
      toast(opsi.unggahAwal ? "Mengirim semua data ke server… jangan tutup aplikasi" : "Menghubungi server…");
      try {
        await api("POST", "/api/cabang/sambung", { ...isian(), ...opsi });
      } catch (err) {
        if (err.status === 409 && !opsi.paksa && !opsi.unggahAwal && /belum ada di server/.test(err.message)) return tawarPindah();
        throw err;
      }
      await muatUlang(); toast(opsi.unggahAwal ? "Semua data terkirim. Tersambung ke server pusat" : "Tersambung ke server pusat"); aturCabang(); cekSync();
    }, tombol);
    // Server belum punya data perangkat ini: kirim semua (server baru), atau sambungkan saja.
    const tawarPindah = () => modal(`<h3>Server belum punya data perangkat ini</h3>
      <p>Bila server ini <b>masih baru</b> (mis. baru dipasang di Cloudflare), kirim semua data perangkat ini ke sana: produk, stok, transaksi, produksi, pengeluaran, akun dan PIN. Setelah itu masuk ke server memakai akun yang sama dengan di perangkat ini.</p>
      <p class="small muted">Bila server sudah berisi transaksi, data tidak akan ditimpa dan pengiriman ditolak dengan aman.</p>
      <div class="actions"><button class="btn" data-close>Batal</button><button class="btn" id="cbPaksa">Sambungkan tanpa memindah data</button><button class="btn pri" id="cbKirim">Kirim semua data ke server</button></div>`, m => {
        $("#cbKirim", m).onclick = e => { closeModal(); sambung({ unggahAwal: true }, $("#cbGo")); };
        $("#cbPaksa", m).onclick = e => { closeModal(); sambung({ paksa: true }, $("#cbGo")); };
      });
    $("#cbGo").onclick = e => sambung({}, e.target);
    return;
  }
  const masalah = st.galatTerakhir && st.menunggu;
  el.innerHTML = `<h3 style="font-size:17px">Server pusat (sinkron otomatis)</h3>
    <p class="small" style="margin:0">Tersambung ke <b>${esc(st.url)}</b> sebagai perangkat <b>${esc(st.kode)} · ${esc(st.nama)}</b>. Nomor nota perangkat ini: <b>${esc(B.toko.prefix)}${esc(st.kode)}-…</b></p>
    <p class="small" style="margin:0;${masalah ? "color:var(--bad)" : ""}">${st.menunggu ? `<b>${st.menunggu} transaksi menunggu dikirim.</b>` : "Semua transaksi sudah terkirim."} Terakhir sinkron: ${waktuLokal(st.terakhir)}${st.galatTerakhir ? `<br>${esc(st.galatTerakhir)}` : ""}</p>
    ${st.ditolak ? `<p class="small" style="margin:0;color:var(--bad)">${st.ditolak} transaksi ditolak server (tetap tersimpan di perangkat ini):<br>${st.ditolakDaftar.map(x => `${esc(x.aksi)}${x.no ? " " + esc(x.no) : ""}: ${esc(x.galat || "")}`).join("<br>")}</p>
      <button class="btn" id="cbUlang" type="button">Kirim ulang yang ditolak</button>` : ""}
    <p class="small muted" style="margin:0">Sinkron berjalan otomatis setiap ada transaksi, dan memeriksa data baru tiap 10 detik selama aplikasi terbuka dan ada internet. Tarik layar ke bawah untuk sinkron seketika. Produk, akun dan pengaturan toko diubah di server pusat.</p>
    ${![SERVER_TOKO, "https://rich-gallery-pos.yudi-b27fjr.workers.dev"].includes(st.url.replace(/\/+$/, "")) ? `<p class="note" style="margin:0">Server toko sekarang ada di Cloudflare: <b>${esc(SERVER_TOKO)}</b>. Untuk pindah: tekan <b>Putuskan</b> (setelah semua transaksi terkirim), lalu sambungkan lagi. Alamat Cloudflare sudah terisi otomatis.</p>` : ""}
    ${st.dicabut ? `<div class="note" style="margin:0"><b>Perangkat ini dicabut dari server pusat.</b> Transaksi di perangkat ini tetap aman dan belum hilang. Tekan <b>Sambungkan ulang</b> lalu masukkan akun admin server; transaksi yang menunggu langsung dikirim.</div>
      <button class="btn pri big" id="cbSU" type="button">🔄 Sambungkan ulang</button>` : ""}
    <div class="row"><button class="btn pri" id="cbSync" type="button">Sinkron sekarang</button><button class="btn" id="cbNama" type="button">Ganti nama perangkat</button><button class="btn" id="cbPutus" type="button">Putuskan</button></div>
    <hr class="sep"><div class="stack" id="cbPerangkat"><div class="empty small">Memuat daftar perangkat…</div></div>`;
  daftarPerangkatCabang($("#cbPerangkat"), st.kode).catch(() => { const x = $("#cbPerangkat"); if (x) x.innerHTML = `<p class="small muted" style="margin:0">Daftar perangkat belum bisa dimuat (butuh internet).</p>`; });
  $("#cbNama").onclick = () => modal(`<h3>Ganti nama perangkat</h3>
    <label class="f">Nama perangkat<input type="text" id="pn" value="${esc(st.nama)}" maxlength="40" placeholder="Contoh: iMin Kasir Depan"></label>
    <p class="small muted" style="margin:0">Nama ini tampil di server pusat. Seri nota (${esc(st.kode)}) tidak berubah. Butuh internet.</p>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="pok" type="button">Simpan</button></div>`, m => {
    $("#pok", m).onclick = e => coba(async () => { await api("POST", "/api/cabang/nama", { nama: $("#pn", m).value }); closeModal(); toast("Nama perangkat diganti"); aturCabang(); }, e.target);
  });
  const su = $("#cbSU"); if (su) su.onclick = () => modal(`<h3>Sambungkan ulang ke server pusat</h3>
    <p class="small" style="margin:0">Server: <b>${esc(st.url)}</b>. Masukkan akun <b>admin di server</b>. Transaksi yang belum terkirim (${st.menunggu}) tidak hilang dan langsung dikirim.</p>
    <label class="f">Nama admin server<input type="text" id="suN" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(B.me.peran === "admin" ? B.me.nama : "")}"></label>
    <label class="f">Password admin server<input type="password" id="suP" autocomplete="off"></label>
    <div class="actions"><button class="btn" data-close>Batal</button><button class="btn pri" id="suOk" type="button">Sambungkan ulang</button></div>`, m => {
    $("#suOk", m).onclick = e => coba(async () => {
      const r = await api("POST", "/api/cabang/sambung-ulang", { nama: $("#suN", m).value, password: $("#suP", m).value });
      closeModal(); await muatUlang();
      toast(r.galatTerakhir ? "Tersambung, tapi: " + r.galatTerakhir : r.menunggu ? `Tersambung. ${r.menunggu} transaksi masih menunggu` : "Tersambung ulang. Semua transaksi terkirim ✅");
      aturCabang(); cekSync();
    }, e.target);
  });
  const cu = $("#cbUlang"); if (cu) cu.onclick = e => coba(async () => { const r = await api("POST", "/api/cabang/kirim-ulang"); await muatUlang(); toast(r.ditolak ? `${r.ditolak} masih ditolak` : `${r.dikirimUlang} transaksi berhasil dikirim ulang`); aturCabang(); cekSync(); }, e.target);
  $("#cbSync").onclick = e => coba(async () => { const r = await api("POST", "/api/cabang/sinkron"); await muatUlang(); toast(r.galatTerakhir ? "Belum terkirim: " + r.galatTerakhir : r.menunggu ? `${r.menunggu} masih menunggu` : "Sinkron selesai"); aturCabang(); cekSync(); }, e.target);
  $("#cbPutus").onclick = () => konfirmasi("Putuskan dari server pusat?", st.menunggu ? `Masih ada ${st.menunggu} transaksi yang belum terkirim. Bila diputuskan sekarang, transaksi itu TIDAK akan dikirim.` : "Perangkat kembali bekerja sendiri. Data yang sudah terkirim tetap ada di server.", "Putuskan", async () => {
    await api("POST", "/api/cabang/putus", { paksa: !!st.menunggu }); toast("Diputuskan dari server pusat"); aturCabang(); cekSync();
  });
}

/* ---------- Pembaruan otomatis (aplikasi Android) ----------
   Native mengunduh pembaruan di latar belakang lalu memanggil window.rgPembaruan(jenis, teks):
   "web" = tampilan & aturan baru siap, tinggal muat ulang; "apk" = versi aplikasi baru; "info" = pesan biasa. */
/** Screenshot dibagikan dari TikTok/Galeri ke aplikasi Android (Bagikan → Rich Gallery) → buka Belanja TikTok Shop & baca otomatis. */
window.rgIzinBluetooth = () => { if (view === "atur") vAtur(); }; // izin "Perangkat sekitar" baru diberikan → muat daftar printer
window.rgBagikan = () => {
  const N = window.RGNative; if (!N || typeof N.ambilBagikan !== "function" || !B) return; // belum masuk: diambil lagi sesudah masuk
  let daftar = []; try { daftar = JSON.parse(N.ambilBagikan() || "[]"); } catch {}
  if (!daftar.length) return;
  const files = daftar.map((d, i) => {
    const [kepala, isi] = d.split(","), tipe = (kepala.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
    const bin = atob(isi), u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
    return new File([u], `bagikan-${i + 1}.${tipe.split("/")[1] || "jpg"}`, { type: tipe });
  });
  if (!daftarView().some(v => v[0] === "belanja")) return toast("Menu Belanja tidak tersedia untuk akun ini");
  closeModal(); pindah("belanja");
  setTimeout(() => belanjaOffline("tiktok", files), 350);
};
window.rgPembaruan = (jenis, teks) => {
  if (jenis === "info") return toast(teks);
  let b = $("#spandukUpdate");
  if (!b) { b = document.createElement("div"); b.id = "spandukUpdate"; b.className = "spanduk"; document.body.appendChild(b); }
  b.innerHTML = jenis === "web"
    ? `<span><b>Pembaruan siap.</b> ${teks ? esc(teks) + ". " : ""}Muat ulang untuk memakai versi terbaru.</span><button class="btn sm" id="sbOk" type="button">Muat ulang</button><button class="btn ghost sm" id="sbX" type="button" aria-label="Nanti">Nanti</button>`
    : `<span><b>Aplikasi versi ${esc(teks)} tersedia.</b> Pasang untuk fitur terbaru; data tetap aman.</span><button class="btn sm" id="sbOk" type="button">Pasang</button><button class="btn ghost sm" id="sbX" type="button" aria-label="Nanti">Nanti</button>`;
  $("#sbOk", b).onclick = () => { b.remove(); if (jenis === "web") location.reload(); else NATIVE?.pasangApk?.(); };
  $("#sbX", b).onclick = () => b.remove();
};

/* Mode aplikasi Android: offline (data di HP ini) atau online (membuka website server). */
function aturMode(){
  const info = (() => { try { return JSON.parse(NATIVE.info()); } catch { return {}; } })();
  $("#aMode").innerHTML = `<h3 style="font-size:17px">Mode aplikasi</h3>
    <p class="small" style="margin:0">Sekarang: <b>${info.mode === "online" ? "Online — " + esc(info.server) : "Offline — data tersimpan di HP ini"}</b></p>
    <p class="small muted" style="margin:0">Aplikasi ${esc(info.versi || "?")}${info.web ? ` · tampilan #${info.web}` : ""}. Pembaruan diperiksa otomatis saat aplikasi dibuka.</p>
    ${NATIVE.periksaPembaruan ? `<button class="btn" id="mCek" type="button">Periksa pembaruan sekarang</button>` : ""}
    ${info.mode === "online" ? `<p class="small muted" style="margin:0">Data offline di HP ini tetap tersimpan dan bisa dibuka lagi kapan saja.</p>
      <button class="btn" id="mOff" type="button">Kembali ke mode offline</button>`
    : `<p class="note" style="margin:0"><b>Disarankan:</b> tetap offline dan pakai bagian <b>Server pusat (sinkron otomatis)</b> di atas. Kasir tetap cepat walau internet putus, dan semua transaksi otomatis terkirim ke server.</p>
      <p class="small muted" style="margin:0">Atau buka website server langsung di aplikasi ini (butuh internet setiap saat):</p>
      <label class="f">Alamat server<input type="url" id="mUrl" value="${esc(SERVER_TOKO)}" placeholder="${esc(SERVER_TOKO)}"></label>
      <button class="btn pri" id="mOn" type="button">Pakai server online</button>`}`;
  const cek = $("#mCek"); if (cek) cek.onclick = () => { toast("Memeriksa pembaruan…"); NATIVE.periksaPembaruan(); };
  const off = $("#mOff"); if (off) off.onclick = () => NATIVE.setMode("offline", "");
  const on = $("#mOn"); if (on) on.onclick = () => { const u = $("#mUrl").value.trim(); if (!/^https:\/\/[^/]+/.test(u)) return toast("Alamat server harus diawali https://"); konfirmasi("Pakai server online?", `Aplikasi akan membuka ${u}. Data offline di HP ini tidak dihapus.`, "Pakai server", () => NATIVE.setMode("online", u), false); };
}

/* ================= mulai ================= */
/* ---------- Versi demo ---------- */
const GANTI_DEMO = [[/Rich Gallery POS/g, "Aplikasi Kasir"], [/Rich Gallery/g, "Toko Bunga Contoh"], [/RICH GALLERY/g, "TOKO BUNGA CONTOH"], [/nyenengin\.id/gi, "Buket & Gift"], [/Rich Hampers/g, "Hampers"], [/Rich Party/g, "Dekorasi"], [/Rich Hantaran/g, "Seserahan"], [/richgallery\.my\.id/gi, "contoh.id"]];
const waDemo = () => `https://wa.me/${DEMO_INFO.wa || ""}?text=${encodeURIComponent("Halo Yudsky Tech 👋, saya sudah coba demo aplikasi kasir. Saya tertarik dibuatkan aplikasi untuk usaha saya.")}`;
function pasangDemo(){
  document.title = "Demo Aplikasi Kasir · Yudsky Tech";
  // Unit usaha contoh (bukan merek Rich Gallery)
  const U = { bouquet: ["Buket & Gift", "Buket & Gift"], hampers: ["Hampers", "Hampers"], party: ["Dekorasi", "Dekorasi"], hantaran: ["Seserahan", "Seserahan"] };
  UNIT.forEach(u => { if (U[u.id]) { u.nama = U[u.id][0]; u.brand = U[u.id][1]; } });
  const ganti = t => GANTI_DEMO.reduce((x, [a, b]) => x.replace(a, b), t);
  const rapikan = root => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (/Rich|RICH|nyenengin|richgallery/.test(n.nodeValue)) n.nodeValue = ganti(n.nodeValue); }
    (root.querySelectorAll ? root.querySelectorAll('img[src="/logo.png"], img[src="/monogram.png"]') : []).forEach(i => { i.src = i.getAttribute("src") === "/logo.png" ? "/demo/logo.svg" : "/demo/monogram.svg"; i.alt = "Toko Bunga Contoh"; });
  };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType === 1) rapikan(n); else if (n.nodeType === 3 && /Rich|nyenengin/.test(n.nodeValue)) n.nodeValue = ganti(n.nodeValue); } }).observe(document.body, { childList: true, subtree: true });
  rapikan(document.body);
  // Pita promosi di setiap layar
  const pita = document.createElement("a");
  pita.className = "demo-pita"; pita.target = "_blank"; pita.rel = "noopener"; pita.href = waDemo();
  pita.innerHTML = `<b>DEMO</b><span>Mau aplikasi seperti ini untuk usahamu?</span><i>💬 Yudsky Tech</i>`;
  document.body.appendChild(pita); document.body.classList.add("ada-demo");
}
function tampilDemo(pesan = ""){
  B = null; $("#cartbar").hidden = true; closeModal();
  const FITUR = [["🧾", "Kasir & struk", "Cetak struk, QRIS, transfer"], ["📅", "Pesanan", "Ambil / antar, pengingat"], ["📦", "Stok & produksi", "Stok otomatis berkurang"], ["🙂", "Absen wajah", "Lokasi + foto, tanpa mesin"], ["💰", "Gaji & insentif", "Hitung otomatis tiap bulan"], ["📊", "Laporan", "Omzet, laba, per unit usaha"]];
  $("#root").innerHTML = `<div class="auth demo-masuk"><div class="card">
    <div class="merek"><img src="/demo/logo.svg" alt="" width="96" height="96"></div>
    <div><span class="demo-lencana">VERSI DEMO</span><h1 style="margin:6px 0 4px">Aplikasi Kasir Toko</h1>
      <p class="muted" style="margin:0">Satu aplikasi untuk kasir, stok, pesanan, absen karyawan, gaji &amp; laporan. Semua data di sini <b>contoh</b> — bebas dicoba, tidak ada yang rusak.</p></div>
    <div class="demo-fitur">${FITUR.map(([i, a, b]) => `<div><span>${i}</span><b>${a}</b><small>${b}</small></div>`).join("")}</div>
    <div class="err">${esc(pesan)}</div>
    <button class="btn pri big" id="dmAdmin" type="button">👑 Coba sebagai Pemilik toko</button>
    <button class="btn big" id="dmKasir" type="button">🧑‍💼 Coba sebagai Kasir</button>
    <a class="btn big demo-wa" href="${waDemo()}" target="_blank" rel="noopener">💬 Pesan aplikasi seperti ini</a>
    <p class="small muted" style="margin:0;text-align:center">Bisa dibuat sesuai usaha Anda: toko, kafe, laundry, salon, klinik, dll. Bisa dipakai di HP, tablet, &amp; mesin kasir.</p>
    ${TAG_PEMBUAT}</div></div>`;
  const masuk = (peran, el) => coba(async () => { el.disabled = true; el.textContent = "Menyiapkan toko contoh…"; await api("POST", "/api/demo/masuk", { peran }); await mulai(); }, el);
  $("#dmAdmin").onclick = e => masuk("admin", e.currentTarget);
  $("#dmKasir").onclick = e => masuk("kasir", e.currentTarget);
}
async function mulai(){
  try { const h = location.hash.slice(1); if (h.includes("?")) sessionStorage.setItem("rg_tujuan", h); } catch {} // dibuka dari notifikasi: diingat sampai selesai login
  try {
    if (LOKAL && !window.RG_LOKAL) await import("/lokal/mesin.js");
    if (DEMO && !mulai.demoSiap) { // versi demo: ambil nomor WA promosi & pasang pita sekali
      mulai.demoSiap = true;
      try { DEMO_INFO = { ...DEMO_INFO, ...(await api("GET", "/api/demo/info")) }; } catch {}
      pasangDemo();
    }
    const st = await api("GET", "/api/status");
    // Layar setup/masuk juga berarti halaman berhasil tampil, supaya pembaruan tidak dibatalkan otomatis.
    if (st.perluSetup) { tampilSetup(); return halamanTampil(); }
    if (!st.masuk && DEMO) { tampilDemo(); return halamanTampil(); }
    if (!st.masuk) {
      // Penyambungan perangkat baru sempat gagal (mis. internet putus): lanjutkan dari layar sambungkan, bukan layar masuk.
      let sem = null; try { sem = JSON.parse(localStorage.getItem("rg_setup_sementara") || "null"); } catch {}
      if (LOKAL && sem && !st.cabang) { try { await api("POST", "/api/login", sem); tampilSetupKasir(); return halamanTampil(); } catch { try { localStorage.removeItem("rg_setup_sementara"); } catch {} } }
      tampilLogin(); return halamanTampil();
    }
    await muatUlang();
  } catch (e) {
    if (e.status === 401) return;
    $("#root").innerHTML = `<div class="auth"><div class="card"><h1>Tidak terhubung</h1><p>${esc(e.message)}</p><button class="btn pri" id="ulang">Coba lagi</button></div></div>`;
    $("#ulang").onclick = mulai; return;
  }
  view = "beranda"; // tampilan awal selalu menu utama (5 unit Rich Gallery); tautan notifikasi (#…?…) dibuka sesudahnya
  try { if (!location.hash.includes("?")) history.replaceState(null, "", "#beranda"); } catch {}
  await cekKiosk();
  pPer = null; shell(); render();
  halamanTampil();
  bukaTautanNotif();
  selesaiSambungSosmed();
  if (window.rgBagikan) setTimeout(window.rgBagikan, 300); // aplikasi dibuka lewat "Bagikan" sebelum halaman siap
  setTimeout(async () => { if (dariNotif) return; await pengingatPesanan(); setTimeout(pengingatTugas, 400); }, 800); // dibuka dari notifikasi: jangan ditutupi pengingat
}
/** Ketuk notifikasi → langsung ke halamannya: transaksi & pesanan → halaman Transaksi (baris transaksinya disorot),
 *  absen → Rekap Absen tanggal itu (baris karyawannya disorot). */
const sorotBaris = el => { if (!el) return; el.scrollIntoView({ block: "center" }); el.classList.remove("sorot"); void el.offsetWidth; el.classList.add("sorot"); };
let dariNotif = false;
/** Ketuk notifikasi → langsung ke halaman yang sesuai (tujuan disimpan dulu bila harus login). */
async function bukaTautanNotif(){
  let h = location.hash.slice(1);
  if (!h.includes("?")) {
    let t = ""; try { t = sessionStorage.getItem("rg_tujuan") || ""; } catch {}
    if (t) h = t;
    else { if (B && h && h !== view && daftarView().some(x => x[0] === h)) pindah(h); return; } // alamat biasa (mis. tombol kembali)
  }
  try { sessionStorage.removeItem("rg_tujuan"); } catch {}
  const [v, q = ""] = h.split("?");
  if (!B || !v) return;
  const p = new URLSearchParams(q);
  const tujuan = v === "pesanan" && p.get("id") ? "pesanan" : SEMUA_VIEW.some(x => x[0] === v) ? v : q ? "riwayat" : "";
  if (!tujuan) return;
  try { history.replaceState(null, "", "#" + tujuan); } catch {}
  if (!daftarView().some(x => x[0] === tujuan)) { toast("Halaman itu tidak tersedia di akun / perangkat ini"); return; }
  dariNotif = true; closeModal();
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(p.get("tgl") || "") ? p.get("tgl") : "";
  if (tujuan === "absen") {
    if (tgl) aDari = aSampai = tgl;
    view = "absen"; await render();
    sorotBaris($(`#aIsi .li[data-k="${p.get("tgl")}|${+p.get("u") || 0}"]`));
    return;
  }
  if (tujuan === "produksi" && tgl) pPer = periodeDari(tgl, B.toko.periode_mulai);
  if (tujuan === "belanja") blStatus = p.get("status") || "kirim";
  if (tujuan === "atur" && p.get("bagian")) aturBuka = p.get("bagian");
  if (tujuan === "riwayat") { rQ = ""; if (isAdmin()) rDari = rSampai = tgl || today(); } // notifikasi = transaksi baru: tampilkan tanpa saringan
  view = tujuan; await render();
  if (tujuan === "riwayat" && p.get("id")) setTimeout(() => sorotBaris($(`#rList .li[data-id="${+p.get("id") || 0}"]`)), 400);
}
// Aplikasi sudah terbuka saat notifikasi diketuk: alamat berubah tanpa memuat ulang / pesan dari sw.js.
window.addEventListener("hashchange", () => { const h = location.hash.slice(1).split("?")[0]; if (location.hash.includes("?") || (h && h !== view)) bukaTautanNotif(); });
if (!LOKAL && "serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", e => {
    const u = e.data && e.data.rgBuka; if (!u) return;
    try { const h = new URL(u, location.origin).hash; if (h.length > 1) { history.replaceState(null, "", h); bukaTautanNotif(); } } catch { /* abaikan */ }
  });
  // Pakai sw.js terbaru (aturan buka notifikasi bisa berubah).
  navigator.serviceWorker.getRegistration("/").then(r => r && r.update()).catch(() => {});
}
/** Halaman berhasil tampil: konfirmasi ke aplikasi (jaring pengaman pembaruan), lalu tampilkan pembaruan yang menunggu. */
function halamanTampil(){
  try { NATIVE?.webSiap?.(); const s = NATIVE?.statusPembaruan?.(); if (s) { const o = JSON.parse(s); if (o.jenis === "web") tawarkanWebBila(o.teks); else window.rgPembaruan(o.jenis, o.teks); } } catch {}
}
/** Aplikasi mengingat pesan "pembaruan siap" sampai ditutup. Setelah dimuat ulang, halaman ini sudah versi terbaru:
 *  bandingkan versi halaman ini dengan versi yang aktif di aplikasi, jangan tawarkan lagi bila sudah sama. */
async function tawarkanWebBila(teks){
  try {
    const aktif = Number(JSON.parse(NATIVE.info()).web || 0);
    const r = await fetch("/versi-web.json", { cache: "no-store" });
    const halaman = Number((await r.json()).web || 0);
    if (halaman && aktif && halaman >= aktif) return; // sudah memakai versi terbaru
  } catch { /* tidak bisa memastikan: tetap tawarkan */ }
  window.rgPembaruan("web", teks);
}
mulai();
/* ================= data selalu terbaru =================
   - Perangkat cabang: begitu data dari server masuk (transaksi perangkat lain, produksi, pengeluaran), layar dimuat ulang.
   - Server (browser): memeriksa penanda versi data tiap 15 detik; bila berubah, layar dimuat ulang.
   - Tarik layar ke bawah: sinkron sekarang juga (perangkat cabang) lalu muat ulang.
   Isian formulir yang sedang diketik tidak pernah tertimpa. */
let formKotor = false, sedangSegarkan = false;
document.addEventListener("input", e => {
  const t = e.target;
  if (!t || !t.closest || !t.closest("#main") || t.closest(".view-head")) return;
  if (["search", "date", "month"].includes(t.type)) return; // filter tampilan disimpan terpisah, aman dimuat ulang
  formKotor = true;
}, true);
const _render = render;
render = function(){ formKotor = false; return _render(); };
const bisaGambarUlang = () => !formKotor && !$("#modalRoot .modal") &&
  !(document.activeElement && document.activeElement.closest && document.activeElement.closest("#main") && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !["search", "date", "month"].includes(document.activeElement.type));
/** Ambil data terbaru dari server (paksa: dari tarikan layar) lalu tampilkan. */
async function segarkan({ paksa = false } = {}){
  if (!B || sedangSegarkan) return false;
  sedangSegarkan = true;
  let pesan = "";
  try {
    if (paksa && LOKAL) {
      try {
        const c = await api("POST", "/api/cabang/sinkron");
        if (c && c.aktif) pesan = c.galatTerakhir ? "Belum tersinkron: " + c.galatTerakhir : c.menunggu ? `${c.menunggu} transaksi masih menunggu dikirim` : "Sudah sinkron dengan server";
      } catch (e) { pesan = e.message; }
    }
    await muatUlang();
    const main = $("#main"), atas = main ? main.scrollTop : 0;
    if (view === "kasir") drawGrid(); // keranjang & isian kasir tidak disentuh
    else if (bisaGambarUlang()) { await render(); if ($("#main")) $("#main").scrollTop = atas; }
    else if (paksa) pesan = (pesan ? pesan + ". " : "") + "Simpan atau batalkan isian dulu untuk melihat data terbaru";
    if (paksa) toast(pesan || "Data terbaru sudah dimuat");
    if (isAdmin()) cekSync();
    return true;
  } catch (e) { if (paksa) toast(e.message); return false; }
  finally { sedangSegarkan = false; }
}
window.addEventListener("rg-data-baru", () => { if (!document.hidden) segarkan(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && B && !$("#modalRoot .modal")) segarkan(); });
// Pemeriksaan versi data: murah (satu angka kecil). Di perangkat cabang ini memeriksa database lokal.
setInterval(async () => {
  if (document.hidden || !B || sedangSegarkan) return;
  try {
    const v = (await api("GET", "/api/versi")).versi || "";
    if (v !== versiLayar) segarkan();
  } catch {}
}, LOKAL ? 5_000 : 15_000);

/* Website (browser / ikon di layar utama iPhone): bila tampilan baru sudah terpasang di server, tawarkan muat ulang.
   Dicek dari tanda versi file app.js (ETag) saat aplikasi dibuka lagi dan tiap 5 menit. */
let tandaTampilan = null;
async function cekTampilanBaru(){
  if (NATIVE || LOKAL || $("#spandukUpdate")) return;
  try {
    const tanda = r => r.headers.get("etag") || r.headers.get("last-modified") || "";
    // Patokan: salinan app.js yang dipakai halaman ini (dari cache browser), dibanding versi di server sekarang.
    if (tandaTampilan === null) tandaTampilan = tanda(await fetch("/app.js", { cache: "force-cache" }));
    const server = tanda(await fetch("/app.js", { method: "HEAD", cache: "no-store" }));
    if (tandaTampilan && server && server !== tandaTampilan) window.rgPembaruan("web", "Tampilan baru tersedia");
  } catch { /* offline */ }
}
cekTampilanBaru(); setInterval(cekTampilanBaru, 5 * 60_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) cekTampilanBaru(); });

/* Tarik ke bawah untuk sinkron (layar sentuh). */
(function tarikSegarkan(){
  let mulaiY = null, jarak = 0, aktif = false;
  const AMBANG = 70;
  const tanda = () => {
    let el = document.getElementById("tarikSegar");
    if (!el) { el = document.createElement("div"); el.id = "tarikSegar"; el.className = "tarik-segar"; document.body.appendChild(el); }
    return el;
  };
  const sembunyi = () => { const el = document.getElementById("tarikSegar"); if (el) { el.style.opacity = "0"; el.style.transform = "translate(-50%, -60px)"; } };
  document.addEventListener("touchstart", e => {
    const main = e.target && e.target.closest && e.target.closest("#main");
    mulaiY = main && main.scrollTop <= 0 && e.touches.length === 1 && !$("#modalRoot .modal") ? e.touches[0].clientY : null;
    jarak = 0; aktif = false;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (mulaiY === null) return;
    const main = $("#main");
    jarak = e.touches[0].clientY - mulaiY;
    if (jarak <= 0 || (main && main.scrollTop > 0)) { if (aktif) sembunyi(); aktif = false; return; }
    aktif = true;
    const el = tanda(), geser = Math.min(jarak, 120);
    el.textContent = sedangSegarkan ? "Menyinkronkan…" : jarak >= AMBANG ? "↻ Lepas untuk sinkron" : "↓ Tarik untuk sinkron";
    el.classList.toggle("siap", jarak >= AMBANG);
    el.style.opacity = String(Math.min(1, jarak / AMBANG));
    el.style.transform = `translate(-50%, ${geser * 0.6 - 20}px)`;
  }, { passive: true });
  document.addEventListener("touchend", async () => {
    if (mulaiY === null) return;
    const lepas = aktif && jarak >= AMBANG;
    mulaiY = null; aktif = false;
    if (!lepas) { sembunyi(); return; }
    const el = tanda();
    el.textContent = "Menyinkronkan…"; el.classList.add("siap");
    try { await segarkan({ paksa: true }); } finally { sembunyi(); }
  });
})();
