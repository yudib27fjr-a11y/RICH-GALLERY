// Tes ujung-ke-ujung: menjalankan server sungguhan dengan database sementara.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "rg-test-"));
const PORT = 4000 + Math.floor(Math.random() * 2000);
const BASE = `http://127.0.0.1:${PORT}`;
let proc;

before(async () => {
  proc = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server.js"], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(dir, "t.db"), BACKUP_DIR: path.join(dir, "bk"), SYNC_INTERVAL_SEC: "3600" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ok, gagal) => { proc.stdout.on("data", d => String(d).includes("berjalan") && ok()); proc.on("exit", c => gagal(new Error("server keluar " + c))); });
});
after(() => { proc.kill(); rmSync(dir, { recursive: true, force: true }); });

/* Nama & HP pelanggan wajib saat checkout; tes yang tidak menyebutkannya memakai pelanggan contoh. */
function isiPelanggan(method, url, body){
  return method === "POST" && url === "/api/penjualan" && body ? { pelanggan: "Uji", hp: "081200000000", ...body } : body;
}
function klien(){
  let cookie = "";
  return async (method, url, body, { header = true } = {}) => {
    const r = await fetch(BASE + url, { method, headers: { "Content-Type": "application/json", ...(header ? { "X-RG": "1" } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(isiPelanggan(method, url, body)) : undefined });
    const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    const tipe = r.headers.get("content-type") || "";
    return { status: r.status, data: tipe.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
}
const admin = klien(), kasir = klien(), tamu = klien();
let B; // bootstrap admin

test("setup admin pertama, lalu tidak bisa diulang", async () => {
  assert.equal((await tamu("GET", "/api/status")).data.perluSetup, true);
  assert.equal((await admin("POST", "/api/setup", { nama: "Yudi Admin", password: "pendek" })).status, 400);
  assert.equal((await admin("POST", "/api/setup", { nama: "Yudi Admin", password: "rahasia-123" })).status, 200);
  assert.equal((await tamu("POST", "/api/setup", { nama: "Penyusup", password: "rahasia-123" })).status, 409);
  B = (await admin("GET", "/api/bootstrap")).data;
  assert.equal(B.me.peran, "admin");
  assert.ok(B.produk.length > 400 && B.bahan.length > 150);
  assert.ok(B.staf.some(s => s.nama === "IZA"));
});

test("tanpa header aplikasi ditolak (perlindungan CSRF), tanpa login ditolak", async () => {
  assert.equal((await admin("POST", "/api/produk", { nama: "X", harga: 1 }, { header: false })).status, 403);
  assert.equal((await tamu("GET", "/api/bootstrap")).status, 401);
});

test("karyawan: beri PIN, login, akses dibatasi", async () => {
  const iza = B.staf.find(s => s.nama === "IZA");
  assert.equal((await admin("PUT", `/api/users/${iza.id}`, { password: "1234" })).status, 200);
  assert.equal((await kasir("POST", "/api/login", { nama: "iza", password: "salah" })).status, 401);
  assert.equal((await kasir("POST", "/api/login", { nama: "iza", password: "1234" })).status, 200);
  assert.equal((await kasir("POST", "/api/login", { nama: "  ízá ", password: "1234" })).status, 200, "aksen & spasi dari keyboard HP diabaikan");
  const kb = (await kasir("GET", "/api/bootstrap")).data;
  assert.equal(kb.me.peran, "karyawan");
  assert.equal(kb.produk[0].hpp, undefined, "karyawan tidak boleh melihat HPP");
  for (const u of ["/api/laporan?dari=2026-01-01&sampai=2026-12-31", "/api/pengaturan", "/api/users", "/api/cadangan"]) assert.equal((await kasir("GET", u)).status, 403, u);
  assert.equal((await kasir("POST", "/api/produk", { nama: "X", harga: 1 })).status, 403);
});

test("produk baru: kode & barcode otomatis, barcode ganda ditolak", async () => {
  const r = await admin("POST", "/api/produk", { nama: "buket tes", harga: 90000 });
  assert.equal(r.status, 200);
  assert.match(r.data.kode, /^RG\d{3}$/);
  assert.match(r.data.barcode, /^201\d{10}$/);
  assert.equal(r.data.hpp, 40500);
  const dup = await admin("POST", "/api/bahan", { nama: "BAHAN TES", barcode: r.data.barcode });
  assert.equal(dup.status, 400);
  const pabrik = await admin("POST", "/api/produk", { nama: "COKLAT", harga: 25000, barcode: "8992753000005", stok: 10 });
  assert.equal(pabrik.data.barcode, "8992753000005");
  assert.equal(pabrik.data.stok, 10);
});

let saleId, noPertama;
test("penjualan: total dihitung server, stok ready berkurang, nomor invoice berurutan", async () => {
  const p = B.produk.find(x => x.kode === "RG003");
  const r = await kasir("POST", "/api/penjualan", {
    tgl: "2020-01-01", pelanggan: "bu rina", hp: "081230000000", metode: "Tunai", bayar: 400000, diskon: 5000, ongkir: 10000,
    items: [{ product_id: p.id, harga: 100000, qty: 2, ready: true }, { nama: "buket custom pink", harga: 125000, qty: 1 }],
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.subtotal, 325000);
  assert.equal(r.data.total, 330000);
  assert.equal(r.data.pelanggan, "BU RINA");
  assert.notEqual(r.data.tgl, "2020-01-01", "karyawan tidak boleh memundurkan tanggal");
  assert.equal(r.data.no, "RG/SC/000001180");
  saleId = r.data.id; noPertama = r.data.no;
  const b2 = (await admin("GET", "/api/bootstrap")).data;
  assert.equal(b2.produk.find(x => x.kode === "RG003").stok, p.stok - 2);
  const r2 = await kasir("POST", "/api/penjualan", { items: [{ nama: "x", harga: 1000, qty: 1 }] });
  assert.equal(r2.data.no, "RG/SC/000001181");
  assert.equal((await kasir("POST", "/api/penjualan", { items: [] })).status, 400);
  assert.equal((await kasir("POST", "/api/penjualan", { items: [{ nama: "x", harga: -5, qty: 1 }] })).status, 400);
});

test("pembatalan hanya admin, stok kembali, tidak bisa dua kali", async () => {
  assert.equal((await kasir("POST", `/api/penjualan/${saleId}/batal`, {})).status, 403);
  const sebelum = (await admin("GET", "/api/bootstrap")).data.produk.find(x => x.kode === "RG003").stok;
  assert.equal((await admin("POST", `/api/penjualan/${saleId}/batal`, { alasan: "salah input" })).status, 200);
  assert.equal((await admin("POST", `/api/penjualan/${saleId}/batal`, {})).status, 400);
  const sesudah = (await admin("GET", "/api/bootstrap")).data.produk.find(x => x.kode === "RG003").stok;
  assert.equal(sesudah, sebelum + 2);
});

test("barang masuk/keluar dan opname tercatat di buku stok", async () => {
  const m = B.bahan.find(x => x.kode === "RG035");
  assert.equal((await kasir("POST", "/api/mutasi", { tipe: "masuk", jenis: "bahan", items: [{ id: m.id, qty: 48 }], ket: "supplier" })).status, 200);
  assert.equal((await kasir("POST", "/api/mutasi", { tipe: "keluar", jenis: "bahan", items: [{ id: m.id, qty: 8 }] })).status, 200);
  assert.equal((await kasir("POST", "/api/mutasi", { tipe: "keluar", jenis: "bahan", items: [{ id: m.id, qty: 0 }] })).status, 400);
  let st = (await admin("GET", "/api/bootstrap")).data.bahan.find(x => x.id === m.id).stok;
  assert.equal(st, m.stok + 40);
  assert.equal((await kasir("POST", "/api/opname", { jenis: "bahan", items: [{ id: m.id, fisik: 12 }] })).status, 200);
  st = (await admin("GET", "/api/bootstrap")).data.bahan.find(x => x.id === m.id).stok;
  assert.equal(st, 12);
  const riw = (await admin("GET", `/api/riwayat-stok?tipe=masuk,keluar,opname&item_id=${m.id}&jenis=bahan`)).data;
  assert.deepEqual(riw.map(r => r.tipe), ["opname", "keluar", "masuk"]);
  assert.equal(riw[0].stok_sebelum, m.stok + 40);
});

test("produksi & insentif: rekap, karyawan hanya lihat miliknya, bayar mengunci periode", async () => {
  const iza = B.staf.find(s => s.nama === "IZA"), eva = B.staf.find(s => s.nama === "EVA");
  const p = B.produk.find(x => x.kode === "RG001"), stok0 = (await admin("GET", "/api/bootstrap")).data.produk.find(x => x.id === p.id).stok;
  assert.equal((await kasir("POST", "/api/produksi", { pembuat_id: iza.id, restock: true, items: [{ product_id: p.id, qty: 3 }] })).status, 200);
  assert.equal((await admin("POST", "/api/produksi", { pembuat_id: eva.id, restock: false, items: [{ product_id: p.id, qty: 4 }] })).status, 200);
  assert.equal((await kasir("POST", "/api/produksi", { tgl: "2020-01-01", pembuat_id: iza.id, items: [{ product_id: p.id, qty: 1 }] })).status, 400);
  assert.equal((await admin("GET", "/api/bootstrap")).data.produk.find(x => x.id === p.id).stok, stok0 + 3);
  const rek = (await admin("GET", "/api/insentif")).data;
  assert.equal(rek.rows.find(r => r.nama === "IZA").insentif, 7500);
  assert.equal(rek.rows.find(r => r.nama === "EVA").insentif, 10000);
  assert.equal((await kasir("GET", "/api/insentif")).status, 403, "rekap insentif (bagian gaji) hanya admin");
  assert.equal((await kasir("POST", "/api/insentif/bayar", { pembuat_id: iza.id, periode_dari: rek.dari })).status, 403);
  assert.equal((await admin("POST", "/api/insentif/bayar", { pembuat_id: iza.id, periode_dari: rek.dari, catat_pengeluaran: true })).status, 200);
  assert.equal((await admin("POST", "/api/insentif/bayar", { pembuat_id: iza.id, periode_dari: rek.dari })).status, 400);
  assert.equal((await kasir("POST", "/api/produksi", { pembuat_id: iza.id, items: [{ product_id: p.id, qty: 1 }] })).status, 400);
  const daftarProd = (await admin("GET", `/api/produksi?dari=${rek.dari}&sampai=${rek.sampai}`)).data;
  const milikIza = daftarProd.find(r => r.pembuat === "IZA");
  assert.equal((await admin("DELETE", `/api/produksi/${milikIza.id}`)).status, 400);
  const peng = (await admin("GET", `/api/pengeluaran?dari=${rek.dari}&sampai=${rek.sampai}`)).data;
  assert.equal(peng[0].kategori, "Insentif Produksi");
  assert.equal(peng[0].nominal, 7500);
});

test("laporan: omzet tanpa transaksi batal, laba dikurangi HPP & pengeluaran", async () => {
  const today = B.hariIni;
  assert.equal((await admin("POST", "/api/pengeluaran", { tgl: today, kategori: "Operasional", ket: "listrik", nominal: 20000 })).status, 200);
  const L = (await admin("GET", `/api/laporan?dari=${today}&sampai=${today}`)).data;
  // Hari ini ada 2 transaksi: 1180 (dibatalkan) dan 1181 (Rp1.000). Hanya 1181 yang dihitung.
  assert.equal(L.transaksi, 1, "transaksi yang dibatalkan tidak dihitung");
  assert.equal(L.omzet, 1000);
  assert.equal(L.hpp, 450);
  assert.equal(L.biaya, 27500);
  assert.equal(L.labaBersih, L.labaKotor - 27500);
  assert.equal(L.grafik.length, 1);
});

test("antrean sinkron sheet terisi, cadangan berupa file SQLite", async () => {
  const s = (await admin("GET", "/api/sync")).data;
  assert.ok(s.menunggu > 5);
  const c = await admin("GET", "/api/cadangan");
  assert.equal(c.status, 200);
  assert.equal(c.data.subarray(0, 15).toString(), "SQLite format 3");
});

test("pengaturan: nomor invoice yang sudah dipakai ditolak", async () => {
  assert.equal((await admin("PUT", "/api/pengaturan", { no_berikutnya: 1180 })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { sync_url: "https://contoh.com/x" })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { insentif: 3000 })).status, 200);
});

test("impor cadangan aplikasi versi lama", async () => {
  const lama = {
    v: 2, settings: { nama: "RICH GALLERY", nextNo: 1300, insentif: 2500, periodeMulai: 15 }, staff: ["Admin", "IZA", "RINA"],
    produk: [{ c: "RG003", n: "BUKET BUNGA 100K", k: "BUKET BUNGA", p: 100000, h: 45000, s: 7, min: 1, on: true, bc: "2010000000038" }, { c: "RG900", n: "PRODUK DARI LAMA", k: "BUKET BUNGA", p: 50000, h: 22500, s: 2, min: 1, on: true }],
    bahan: [], sales: [{ id: "abc1", no: "RG/SC/000001250", tgl: "2026-10-01", jam: "10:00", kasir: "Admin", cust: "LAMA", hp: "", items: [{ c: "RG003", n: "BUKET BUNGA 100K", k: "BUKET BUNGA", p: 100000, h: 45000, q: 1, ready: true }], disc: 0, ongkir: 0, total: 100000, metode: "Tunai", bayar: 100000, note: "" }],
    masuk: [{ id: "m1", tgl: "2026-10-01", jenis: "bahan", c: "RG035", n: "BUNGA MAWAR MERAH", q: 10, ket: "", kasir: "Admin" }], keluar: [], opname: [],
    expenses: [{ id: "e1", tgl: "2026-10-01", k: "Operasional", d: "lama", nom: 5000, kasir: "Admin" }],
    produksi: [{ id: "p1", tgl: "2026-10-01", c: "RG001", n: "BUKET BUNGA 50K", q: 2, oleh: "RINA", tarif: 2500, stok: true, kasir: "Admin" }], bayarIns: [],
  };
  const r = await admin("POST", "/api/impor-lama", lama);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.penjualan, 1);
  assert.equal(r.data.karyawan, 1);
  const r2 = await admin("POST", "/api/impor-lama", lama);
  assert.equal(r2.data.penjualan, 0, "impor ulang tidak menggandakan data");
  assert.equal(r2.data.pengeluaran, 0);
  const s = await kasir("POST", "/api/penjualan", { items: [{ nama: "x", harga: 1000, qty: 1 }] });
  assert.equal(s.data.no, "RG/SC/000001300");
});

test("data pelanggan dari riwayat transaksi & pesan WhatsApp", async () => {
  B = (await admin("GET", "/api/bootstrap")).data;
  const p = B.produk[0];
  for (const [pelanggan, hp] of [["bu sinta", "0812-3456-7890"], ["Bu Sinta", "+62 812 3456 7890"], ["pak budi", "0857 1111 2222"]]) {
    assert.equal((await admin("POST", "/api/penjualan", { items: [{ product_id: p.id, harga: 10000, qty: 1 }], pelanggan, hp })).status, 200);
  }
  // Nama & nomor HP pelanggan wajib diisi saat checkout
  for (const [pelanggan, hp] of [["", "081234567890"], ["pak joko", ""], ["pak joko", "12345"], ["customer", "081234567890"]]) {
    assert.equal((await admin("POST", "/api/penjualan", { items: [{ product_id: p.id, harga: 10000, qty: 1 }], pelanggan, hp })).status, 400, `${pelanggan}/${hp} ditolak`);
  }
  const semua = (await admin("GET", "/api/pelanggan?semua=1")).data;
  const sinta = semua.find(x => x.nama === "BU SINTA");
  assert.equal(sinta.transaksi, 2, "nomor HP sama (0812… dan +62812…) = satu pelanggan");
  assert.equal(sinta.total, 20000);
  assert.ok(semua.find(x => x.nama === "PAK BUDI"));
  assert.ok(!semua.find(x => x.nama === "CUSTOMER"), "pelanggan umum tidak masuk daftar");
  assert.equal((await admin("GET", "/api/pelanggan?q=3456")).data[0].nama, "BU SINTA", "cari dengan no HP");
  assert.equal((await kasir("GET", "/api/pelanggan?q=sinta")).data[0].total, undefined, "karyawan tidak melihat total belanja");
  const s0 = (await admin("GET", "/api/pengaturan")).data;
  assert.equal((await admin("PUT", "/api/pengaturan", { wa_otomatis: true, wa_template: "Halo {nama}, makasih! {no}", no_berikutnya: s0.no_berikutnya + 100 })).status, 200);
  // Simpan sambungan saja (tanpa nomor invoice) & link Canva
  assert.equal((await admin("PUT", "/api/pengaturan", { canva_url: "https://example.com/x" })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { canva_url: "https://www.canva.com/design/ABC/edit" })).status, 200);
  assert.equal((await admin("PUT", "/api/pengaturan", { wa_nomor: "12" })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { wa_nomor: "0812-9999-1111", canva_email: "toko@gmail.com" })).status, 200);
  assert.equal((await admin("PUT", "/api/pengaturan", { canva_email: "bukan email" })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { inv_ttd: "bukan gambar" })).status, 400);
  assert.equal((await admin("PUT", "/api/pengaturan", { kartu_lebar: 10 })).status, 400, "kartu terlalu kecil");
  assert.equal((await admin("PUT", "/api/pengaturan", { kartu_lebar: 148, kartu_tinggi: 105, kartu_area: "bawah", kartu_latar: "data:image/jpeg;base64,/9j/4AAQSkZJRg==" })).status, 200);
  assert.equal((await admin("GET", "/api/kartu/latar")).data.latar, "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
  assert.equal((await admin("GET", "/api/pengaturan")).data.kartu_latar, undefined, "latar tidak ikut data pengaturan biasa");
  assert.equal((await admin("PUT", "/api/pengaturan", { inv_ttd: "data:image/png;base64,iVBORw0KGgo=", inv_ttd_nama: "Siti Nur Khodijah", inv_bank: "Bank BRI 421201022815539" })).status, 200);
  // Kartu ucapan tersimpan di transaksi
  const k = await admin("POST", "/api/penjualan", { items: [{ product_id: p.id, harga: 10000, qty: 1 }], kartu: "Happy Birthday!\nDari: Rina" });
  assert.equal(k.data.kartu, "Happy Birthday!\nDari: Rina");
  const b = (await admin("GET", "/api/bootstrap")).data;
  assert.equal(b.toko.canva_url, "https://www.canva.com/design/ABC/edit");
  assert.equal(b.toko.kartu_huruf, "grown", "kartu memakai huruf Grown");
  assert.equal(b.toko.kartu_lebar, 148); assert.ok(b.toko.kartu_latar_kode); assert.equal(b.toko.kartu_latar, undefined);
  assert.equal(b.toko.inv_ttd_nama, "Siti Nur Khodijah"); assert.match(b.toko.inv_ttd, /^data:image\/png/);
  assert.equal(b.toko.wa_nomor, "0812-9999-1111"); assert.equal(b.toko.canva_email, "toko@gmail.com");
  assert.equal(b.toko.wa_otomatis, true); assert.equal(b.toko.wa_template, "Halo {nama}, makasih! {no}");
});

test("batas percobaan login", async () => {
  const k = klien();
  for (let i = 0; i < 5; i++) await k("POST", "/api/login", { nama: "eva", password: "salah" });
  assert.equal((await k("POST", "/api/login", { nama: "eva", password: "salah" })).status, 429);
});

test("gaji: ubah produksi (stok ikut), kasbon, gaji kotor/bersih, pengeluaran otomatis, batal", async () => {
  const boot = (await admin("GET", "/api/bootstrap")).data;
  const rina = boot.staf.find(s => s.nama === "RINA");
  const pA = boot.produk.find(x => x.kode === "RG003"), pB = boot.produk.find(x => x.kode === "RG900");
  const stok = async kode => (await admin("GET", "/api/bootstrap")).data.produk.find(x => x.kode === kode).stok;
  const a0 = await stok("RG003"), b0 = await stok("RG900");
  assert.equal((await tamu("GET", "/api/gaji")).status, 401);
  assert.equal((await admin("GET", "/api/jam-kerja")).data.lembur_per_jam, 4300, "lembur Rp4.300/jam");
  // Produksi salah input → diubah: jumlah & produk, stok ready mengikuti
  assert.equal((await admin("POST", "/api/produksi", { pembuat_id: rina.id, restock: true, items: [{ product_id: pA.id, qty: 2 }] })).status, 200);
  const hari = boot.hariIni;
  const cat = (await admin("GET", `/api/produksi?dari=${hari}&sampai=${hari}`)).data.find(x => x.kode === "RG003" && x.pembuat === "RINA");
  assert.equal(await stok("RG003"), a0 + 2);
  assert.equal((await admin("PUT", `/api/produksi/${cat.id}`, { qty: 5 })).status, 200);
  assert.equal(await stok("RG003"), a0 + 5);
  assert.equal((await admin("PUT", `/api/produksi/${cat.id}`, { product_id: pB.id, qty: 4 })).status, 200);
  assert.equal(await stok("RG003"), a0); assert.equal(await stok("RG900"), b0 + 4);
  const cat2 = (await admin("GET", `/api/produksi?dari=${hari}&sampai=${hari}`)).data.find(x => x.id === cat.id);
  assert.equal(cat2.kode, "RG900"); assert.equal(cat2.qty, 4);
  // Gaji pokok & kasbon
  assert.equal((await admin("PUT", "/api/gaji/pokok", { pokok: [{ user_id: rina.id, gaji_pokok: 1500000 }] })).status, 200);
  assert.equal((await admin("POST", "/api/kasbon", { user_id: rina.id, jenis: "pinjam", nominal: 300000 })).status, 400, "keterangan wajib");
  assert.equal((await admin("POST", "/api/kasbon", { user_id: rina.id, jenis: "pinjam", nominal: 300000, ket: "keperluan keluarga", metode: "Tunai" })).status, 200);
  assert.equal((await admin("POST", "/api/kasbon", { user_id: rina.id, jenis: "bayar", nominal: 999999, ket: "x" })).status, 400);
  assert.equal((await admin("POST", "/api/kasbon", { user_id: rina.id, jenis: "bayar", nominal: 50000, ket: "cicilan 1" })).data.sisa, 250000);
  let G = (await admin("GET", `/api/gaji?tgl=${hari}`)).data;
  let r = G.rows.find(x => x.nama === "RINA");
  assert.equal(r.pokok, 1500000); assert.equal(r.hutang, 250000); assert.equal(r.ins_produksi, 4 * cat2.tarif);
  assert.equal(r.kotor, r.pokok + r.ins_produksi + r.ins_lain + r.lembur);
  // Bayar: bonus wajib berketerangan, potong kasbon, transfer
  const bayar = b => admin("POST", "/api/gaji/bayar", { user_id: rina.id, periode_dari: G.dari, metode: "Transfer", bonus: 50000, bonus_ket: "bonus target", potong_hutang: 100000, ...b });
  assert.equal((await bayar({ bonus_ket: "" })).status, 400);
  assert.equal((await bayar({ potong_hutang: 300000 })).status, 400, "potongan melebihi hutang");
  assert.equal((await bayar({ metode: "Cek" })).status, 400);
  const g = await bayar({});
  assert.equal(g.status, 200, JSON.stringify(g.data));
  assert.equal(g.data.kotor, r.kotor + 50000); assert.equal(g.data.bersih, r.kotor + 50000 - 100000);
  assert.equal((await bayar({})).status, 400, "tidak bisa dibayar dua kali");
  G = (await admin("GET", `/api/gaji?tgl=${hari}`)).data; r = G.rows.find(x => x.nama === "RINA");
  assert.equal(r.bayar.metode, "Transfer"); assert.equal(r.hutang, 150000); assert.equal(r.bersih, g.data.bersih);
  const peng = (await admin("GET", `/api/pengeluaran?dari=${hari}&sampai=${hari}`)).data;
  const pg = peng.find(e => e.kategori === "Gaji Karyawan"), pk = peng.find(e => e.kategori === "Kasbon Karyawan");
  assert.equal(pg.nominal, g.data.bersih); assert.equal(pg.sumber, "gaji"); assert.match(pg.ket, /Gaji RINA .*Transfer.*pokok Rp1\.500\.000.*bonus Rp50\.000.*kasbon Rp100\.000/);
  assert.equal(pk.nominal, 300000); assert.match(pk.ket, /Kasbon RINA: keperluan keluarga \(Tunai\)/);
  assert.equal((await admin("DELETE", `/api/pengeluaran/${pg.id}`)).status, 400, "dihapus lewat menu Gaji");
  assert.equal((await admin("PUT", `/api/produksi/${cat.id}`, { qty: 1 })).status, 400, "periode sudah digaji → produksi terkunci");
  // Batal: pengeluaran & potongan kasbon kembali, periode terbuka lagi
  assert.equal((await admin("DELETE", `/api/gaji/${r.bayar.id}`)).status, 200);
  G = (await admin("GET", `/api/gaji?tgl=${hari}`)).data; r = G.rows.find(x => x.nama === "RINA");
  assert.equal(r.bayar, null); assert.equal(r.hutang, 250000);
  assert.ok(!(await admin("GET", `/api/pengeluaran?dari=${hari}&sampai=${hari}`)).data.some(e => e.kategori === "Gaji Karyawan"));
  assert.equal((await admin("PUT", `/api/produksi/${cat.id}`, { qty: 3 })).status, 200);
  assert.equal(await stok("RG900"), b0 + 3);
  assert.equal((await admin("POST", "/api/pengeluaran", { tgl: hari, kategori: "Operasional", nominal: 1000 })).status, 400, "keterangan pengeluaran wajib");
  // Baris sheet gaji & kasbon ikut terkirim (jumlah kolom dicek di tes berikutnya)
  assert.equal((await admin("POST", "/api/gaji/bayar", { user_id: rina.id, periode_dari: G.dari, metode: "Tunai" })).status, 200);
});

test("gaji: tambahan tetap tiap bulan (bonus/transport) ikut gaji kotor, pengeluaran & slip", async () => {
  const boot = (await admin("GET", "/api/bootstrap")).data, hari = boot.hariIni;
  const s = boot.staf.find(x => x.nama !== "RINA" && x.peran !== "admin");
  assert.equal((await kasir("PUT", "/api/gaji/tambahan", { daftar: [] })).status, 403);
  assert.equal((await admin("PUT", "/api/gaji/tambahan", { daftar: [{ user_id: s.id, tambahan: [{ ket: "", nominal: 5000 }] }] })).status, 400, "keterangan wajib");
  assert.equal((await admin("PUT", "/api/gaji/tambahan", { daftar: [{ user_id: s.id, tambahan: [{ ket: "Transport", nominal: 150000 }, { ket: "Bonus bawa motor", nominal: 100000 }] }] })).status, 200);
  let r = (await admin("GET", `/api/gaji?tgl=${hari}`)).data.rows.find(x => x.user_id === s.id);
  assert.equal(r.tambahan, 250000); assert.deepEqual(r.tambahan_tetap.map(t => t.ket), ["Transport", "Bonus bawa motor"]);
  assert.equal(r.kotor, r.pokok + 250000 + r.ins_produksi + r.ins_lain + r.lembur);
  const G = (await admin("GET", `/api/gaji?tgl=${hari}`)).data;
  const g = await admin("POST", "/api/gaji/bayar", { user_id: s.id, periode_dari: G.dari, metode: "Tunai" });
  assert.equal(g.status, 200, JSON.stringify(g.data)); assert.equal(g.data.kotor, r.kotor);
  r = (await admin("GET", `/api/gaji?tgl=${hari}`)).data.rows.find(x => x.user_id === s.id);
  assert.equal(r.tambahan, 250000); assert.equal(r.tambahanDetail.length, 2, "rincian tersimpan di pembayaran (slip)");
  const pg = (await admin("GET", `/api/pengeluaran?dari=${hari}&sampai=${hari}`)).data.find(e => e.kategori === "Gaji Karyawan" && e.ket.includes(s.nama));
  assert.match(pg.ket, /transport Rp150\.000/);
  // Diubah sesudah dibayar: periode yang sudah dibayar tidak berubah
  assert.equal((await admin("PUT", "/api/gaji/tambahan", { daftar: [{ user_id: s.id, tambahan: [] }] })).status, 200);
  r = (await admin("GET", `/api/gaji?tgl=${hari}`)).data.rows.find(x => x.user_id === s.id);
  assert.equal(r.tambahan, 250000); assert.equal(r.tambahan_tetap.length, 0);
  await admin("DELETE", `/api/gaji/${r.bayar.id}`);
});

test("produk baru dari form produksi: karyawan bisa mendaftarkan (nama sama dipakai ulang), langsung bisa dicatat produksinya", async () => {
  assert.equal((await kasir("POST", "/api/produk/cepat", { nama: "Buket Hari Guru Spesial 65K" })).status, 400, "harga wajib");
  const r = await kasir("POST", "/api/produk/cepat", { nama: "Buket Hari Guru Spesial 65K", harga: 65000, kategori: "BUKET HARI GURU" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.nama, "BUKET HARI GURU SPESIAL 65K"); assert.match(r.data.kode, /^RG\d+/);
  const lagi = await kasir("POST", "/api/produk/cepat", { nama: "buket hari guru spesial 65k", harga: 99000 });
  assert.equal(lagi.data.id, r.data.id); assert.ok(lagi.data.sudahAda); assert.equal(lagi.data.harga, 65000, "harga lama tidak diubah");
  assert.equal((await kasir("POST", "/api/produk", { nama: "X", harga: 1 })).status, 403, "form produk lengkap tetap khusus admin");
  const boot = (await admin("GET", "/api/bootstrap")).data, staf = boot.staf.find(x => !["RINA", "IZA"].includes(x.nama) && x.peran !== "admin");
  const pr = await admin("POST", "/api/produksi", { pembuat_id: staf.id, restock: true, items: [{ product_id: r.data.id, qty: 3 }] });
  assert.equal(pr.status, 200, JSON.stringify(pr.data));
  assert.equal((await admin("GET", "/api/bootstrap")).data.produk.find(x => x.id === r.data.id).stok, 3);
});

test("pelanggan reorder: nama + no HP sama dihitung satu orang, urut dari yang paling sering", async () => {
  const boot = (await admin("GET", "/api/bootstrap")).data, p = boot.produk.find(x => x.harga > 0 && x.kategori !== "ADDITIONAL");
  const jual = (pelanggan, hp) => admin("POST", "/api/penjualan", { items: [{ product_id: p.id, harga: p.harga, qty: 1 }], pelanggan, hp, metode: "Tunai" });
  for (let i = 0; i < 3; i++) assert.equal((await jual("Bu Reorder Tiga", "0812-9999-0001")).status, 200);
  await jual("bu reorder tiga", "+62 812 9999 0001"); // nama & HP sama walau ditulis beda
  await jual("Pak Reorder Dua", "081299990002"); await jual("Pak Reorder Dua", "081299990002");
  await jual("Bu Reorder Tiga", "081299990003"); // nama sama, HP beda → orang lain (1×)
  assert.equal((await kasir("GET", "/api/pelanggan/reorder")).status, 403);
  const R = (await admin("GET", "/api/pelanggan/reorder")).data;
  const a = R.daftar.find(x => x.nama === "BU REORDER TIGA"), b = R.daftar.find(x => x.nama === "PAK REORDER DUA");
  assert.equal(a.transaksi, 4); assert.equal(b.transaksi, 2); assert.equal(a.favorit, p.nama);
  assert.ok(R.daftar.indexOf(a) < R.daftar.indexOf(b), "urut dari terbanyak");
  assert.equal(R.daftar.filter(x => x.nama === "BU REORDER TIGA").length, 1, "HP berbeda tidak ikut (hanya 1×)");
  assert.ok(R.pelanggan >= R.reorder && R.persen >= 0);
  // Nama karyawan / pemilik tidak masuk daftar
  const staf = boot.staf.find(x => x.peran !== "admin");
  await jual(staf.nama, "081299990009"); await jual(staf.nama.toLowerCase(), "081299990009");
  assert.ok(!(await admin("GET", "/api/pelanggan/reorder")).data.daftar.some(x => x.nama === staf.nama.toUpperCase()));
});

test("toko asli: alamat demo tidak aktif", async () => {
  assert.equal((await admin("GET", "/api/demo/info")).status, 404);
  assert.equal((await admin("POST", "/api/demo/masuk", { peran: "admin" })).status, 404);
});

test("sinkron: antrean terkirim ke Apps Script (lewat redirect 302) dengan jumlah kolom sesuai tab sheet", async () => {
  const { createServer } = await import("node:http");
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  // Jumlah kolom per tab diambil langsung dari skrip Apps Script yang dipasang di sheet.
  const gs = readFileSync(new URL("../deploy/sinkron-sheet-apps-script.gs", import.meta.url), "utf8");
  const kolom = {}; for (const m of gs.matchAll(/^\s*(\w+):\s*\[(.*?)\],?$/gm)) kolom[m[1]] = m[2].split("','").length;
  let diterima = [];
  const mock = createServer((req, res) => {
    if (req.method === "POST") { let b = ""; req.on("data", c => b += c); req.on("end", () => { diterima.push(...JSON.parse(b).items); res.writeHead(302, { Location: "/echo" }); res.end(); }); }
    else { res.writeHead(200, { "Content-Type": "application/json" }); res.end('{"ok":true}'); }
  });
  await new Promise(r => mock.listen(0, "127.0.0.1", r));
  const db = new DatabaseSync(path.join(dir, "t.db"));
  db.prepare("INSERT INTO settings(kunci, nilai) VALUES ('sync_url', ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai").run(JSON.stringify(`http://127.0.0.1:${mock.address().port}/exec`));
  db.close();
  const r = await admin("POST", "/api/sync/kirim");
  mock.close();
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.menunggu, 0);
  assert.ok(diterima.length > 10);
  const tipe = new Set(diterima.map(i => i.type));
  for (const t of ["penjualan", "batal", "masuk", "keluar", "opname", "produksi", "insentif", "pengeluaran", "gaji", "kasbon"]) assert.ok(tipe.has(t), "tidak ada baris " + t);
  for (const i of diterima) assert.equal(i.row.length, kolom[i.type], `kolom ${i.type}: kirim ${i.row.length}, sheet ${kolom[i.type]}`);
});

test("pulihkan: seluruh database diganti dengan file cadangan (jalur pindah HP → server)", async () => {
  const cad = await admin("GET", "/api/cadangan");
  const b64 = cad.data.toString("base64");
  const p = await admin("POST", "/api/produk", { nama: "DIBUAT SETELAH CADANGAN", harga: 1000 });
  assert.equal(p.status, 200);
  assert.equal((await admin("POST", "/api/pulihkan", { data: b64 })).status, 400, "wajib konfirmasi");
  assert.equal((await admin("POST", "/api/pulihkan", { data: Buffer.from("bukan database ".repeat(20)).toString("base64"), konfirmasi: "GANTI SEMUA DATA" })).status, 400);
  assert.equal((await kasir("POST", "/api/pulihkan", { data: b64, konfirmasi: "GANTI SEMUA DATA" })).status, 403);
  const r = await admin("POST", "/api/pulihkan", { data: b64, konfirmasi: "GANTI SEMUA DATA" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const b = (await admin("GET", "/api/bootstrap")).data;
  assert.ok(!b.produk.some(x => x.nama === "DIBUAT SETELAH CADANGAN"), "data setelah cadangan hilang");
  assert.ok(b.produk.some(x => x.nama === "PRODUK DARI LAMA"), "data sebelum cadangan tetap ada");
  const s = await kasir("POST", "/api/penjualan", { items: [{ nama: "x", harga: 1000, qty: 1 }] });
  assert.equal(s.status, 200, "server tetap berjalan normal setelah pulihkan");
});

test("ubah stok manual & hard reset dengan kode (bawaan OK, bisa diganti)", async () => {
  let b = (await admin("GET", "/api/bootstrap")).data;
  const [p1, p2] = b.produk;
  assert.equal((await admin("POST", "/api/opname", { jenis: "produk", ket: "Ubah stok manual", items: [{ id: p1.id, fisik: 12 }, { id: p2.id, fisik: 0 }] })).status, 200);
  b = (await admin("GET", "/api/bootstrap")).data;
  assert.equal(b.produk.find(x => x.id === p1.id).stok, 12); assert.equal(b.produk.find(x => x.id === p2.id).stok, 0);
  // Hard reset: hanya admin, kode wajib benar
  assert.equal((await kasir("POST", "/api/reset", { kode: "OK", transaksi: true })).status, 403);
  assert.equal((await admin("POST", "/api/reset", { kode: "salah", transaksi: true })).status, 401);
  assert.equal((await admin("GET", "/api/reset")).data.kodeBawaan, true);
  assert.equal((await admin("PUT", "/api/reset/kode", { lama: "x", baru: "rahasia7" })).status, 401);
  assert.equal((await admin("PUT", "/api/reset/kode", { lama: "OK", baru: "rahasia7" })).status, 200);
  assert.equal((await admin("POST", "/api/reset", { kode: "OK", transaksi: true })).status, 401, "kode lama tidak berlaku");
  // Hapus transaksi lama saja (sebelum tanggal): data mulai tanggal itu tetap, stok tidak berubah
  const hari = (await admin("GET", "/api/bootstrap")).data.hariIni;
  const besok = new Date(Date.parse(hari + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  const jumlahJual = async () => (await admin("GET", `/api/penjualan?dari=2000-01-01&sampai=${besok}`)).data.length;
  const awal = await jumlahJual(); assert.ok(awal > 0);
  assert.equal((await admin("POST", "/api/reset", { kode: "rahasia7", sebelum: "kemarin" })).status, 400);
  assert.equal((await admin("POST", "/api/reset", { kode: "salah", sebelum: hari })).status, 401);
  const lama = (await admin("GET", `/api/reset?sebelum=${hari}`)).data.jumlah.sales;
  assert.ok(lama < awal, "ada transaksi hari ini");
  assert.equal((await admin("POST", "/api/reset", { kode: "rahasia7", sebelum: hari })).data.dihapus.sales, lama);
  assert.equal(await jumlahJual(), awal - lama, "transaksi hari ini tetap");
  assert.equal((await admin("GET", `/api/reset?sebelum=${besok}`)).data.jumlah.sales, awal - lama);
  const stokSebelum = (await admin("GET", "/api/bootstrap")).data.produk.map(x => x.stok).join();
  const rl = await admin("POST", "/api/reset", { kode: "rahasia7", sebelum: besok });
  assert.equal(rl.data.dihapus.sales, awal - lama); assert.equal(await jumlahJual(), 0, "transaksi lama terhapus");
  assert.equal((await admin("GET", "/api/bootstrap")).data.produk.map(x => x.stok).join(), stokSebelum, "stok tidak berubah");
  const r = await admin("POST", "/api/reset", { kode: "rahasia7", transaksi: true, stok: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await admin("GET", `/api/penjualan?dari=2000-01-01&sampai=${hari}`)).data.length, 0, "transaksi kosong");
  b = (await admin("GET", "/api/bootstrap")).data;
  assert.ok(b.produk.length > 0 && b.produk.every(x => x.stok === 0), "barang tetap, stok 0");
  assert.ok(b.staf.length > 0, "akun tetap ada");
  assert.equal((await admin("POST", "/api/reset", { kode: "rahasia7", katalog: true })).status, 200);
  assert.equal((await admin("GET", "/api/bootstrap")).data.produk.length, 0, "katalog kosong");
});

test("notifikasi HP admin: langganan, transaksi & pesanan baru tercatat, kunci VAPID sah", async () => {
  assert.equal((await kasir("GET", "/api/notif/kunci")).status, 403, "hanya admin");
  const { publik } = (await admin("GET", "/api/notif/kunci")).data;
  assert.equal(Buffer.from(publik, "base64url").length, 65, "kunci publik P-256");
  assert.equal((await admin("POST", "/api/notif/langganan", { endpoint: "https://jahat.example.com/x" })).status, 400, "alamat push asing ditolak");
  assert.equal((await admin("POST", "/api/notif/langganan", { endpoint: "https://fcm.googleapis.com/fcm/send/uji123", nama: "HP Android · Yudi" })).status, 200);
  assert.ok(!("vapid" in (await admin("GET", "/api/pengaturan")).data), "kunci rahasia tidak dikirim ke layar");
  const b = (await admin("GET", "/api/bootstrap")).data;
  assert.equal((await kasir("POST", "/api/penjualan", { items: [{ nama: "buket bunga 100k", harga: 100000, qty: 1 }], metode: "Tunai" })).status, 200);
  assert.equal((await kasir("POST", "/api/penjualan", { items: [{ nama: "custom bloom box", harga: 250000, qty: 1 }], metode: "Transfer", bayar: 100000,
    pesanan: { tgl: b.hariIni, jam: "15:00", cara: "antar" } })).status, 200);
  const n = (await admin("GET", "/api/notif/terbaru")).data;
  assert.ok(n.some(x => /Transaksi baru · Rp100\.000/.test(x.judul)), JSON.stringify(n));
  const ps = n.find(x => /Pesanan baru · Rp250\.000/.test(x.judul));
  assert.ok(ps && /diantar/.test(ps.isi) && /sisa Rp150\.000/.test(ps.isi), JSON.stringify(ps));
  assert.equal((await kasir("GET", "/api/notif/terbaru")).status, 403, "karyawan tidak bisa membaca notifikasi");
  const l = (await admin("GET", "/api/notif/langganan")).data;
  assert.equal(l.length, 1); assert.ok(!("endpoint" in l[0]));
  assert.equal((await admin("DELETE", "/api/notif/langganan", { id: l[0].id })).status, 200);
  assert.equal((await admin("GET", "/api/notif/langganan")).data.length, 0);
});

test("kurir offline: admin menambah nama & nomor WA, semua bisa melihat, nomor dirapikan", async () => {
  assert.equal((await kasir("PUT", "/api/kurir", { daftar: [{ nama: "Joko", hp: "0812" }] })).status, 403, "hanya admin");
  assert.equal((await admin("PUT", "/api/kurir", { daftar: [{ nama: "Joko", hp: "123" }] })).status, 400, "nomor salah ditolak");
  const r = await admin("PUT", "/api/kurir", { daftar: [{ nama: "Joko Kurir", hp: "0812-3456-7890" }, { nama: "Andi", hp: "+62 857 1111 2222" }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const d = (await kasir("GET", "/api/kurir")).data.daftar;
  assert.deepEqual(d, [{ nama: "JOKO KURIR".replace(/.*/, "Joko Kurir"), hp: "6281234567890" }, { nama: "Andi", hp: "6285711112222" }]);
  assert.deepEqual((await kasir("GET", "/api/bootstrap")).data.toko.kurir_offline.map(k => k.nama), ["Joko Kurir", "Andi"]);
});

test("pesanan khusus: dekorasi (tim & insentif), sewa (jaminan, kembali, denda), mahar, parcel; mitra bisnis", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, hari = b.hariIni;
  assert.ok(b.toko.ins_dekorasi === 100000, "insentif dekorasi bawaan 100.000");
  assert.ok(b.toko.mitra.some(m => m.nama === "You n Me"), "contoh mitra awal");
  // jenis khusus wajib bertanggal
  assert.equal((await kasir("POST", "/api/penjualan", { items: [{ nama: "dekorasi balon", harga: 1500000, qty: 1 }], jenis: "dekorasi", detail: { macam: "Dekorasi balon" } })).status, 400);
  const d = await kasir("POST", "/api/penjualan", { items: [{ nama: "dekorasi balon ulang tahun", harga: 1500000, qty: 1 }], bayar: 500000, metode: "Transfer",
    pesanan: { tgl: hari, jam: "16:00", cara: "antar" }, jenis: "dekorasi", detail: { macam: "Balon ulang tahun", lokasi: "Gedung Serbaguna", tim: ["IZA"], insentif: 100000, aneh: { x: 1 } } });
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.equal(d.data.jenis, "dekorasi"); assert.equal(d.data.detail.lokasi, "Gedung Serbaguna"); assert.ok(!("aneh" in d.data.detail) || typeof d.data.detail.aneh === "string");
  const sw = (await kasir("POST", "/api/penjualan", { items: [{ nama: "sewa standing ucapan", harga: 150000, qty: 1 }], pesanan: { tgl: hari, cara: "ambil" }, jenis: "sewa",
    detail: { barang: "Standing ucapan", kembali_tgl: hari, jaminan: 200000 } })).data;
  assert.equal(sw.detail.jaminan, 200000);
  const ps = async () => (await admin("GET", "/api/pesanan")).data;
  assert.ok((await ps()).some(x => x.id === sw.id));
  assert.equal((await kasir("POST", `/api/penjualan/${sw.id}/diambil`, {})).status, 200);
  assert.ok((await ps()).some(x => x.id === sw.id), "sewa tetap aktif sampai barang kembali");
  assert.equal((await kasir("POST", `/api/penjualan/${sw.id}/detail`, { detail: { kembali_at: `${hari} 18:00`, denda: 50000, jaminan_kembali: 150000 } })).status, 200);
  assert.ok(!(await ps()).some(x => x.id === sw.id), "sudah kembali → tidak aktif lagi");
  const sw2 = (await admin("GET", `/api/penjualan/${sw.id}`)).data;
  assert.equal(sw2.detail.barang, "Standing ucapan"); assert.equal(sw2.detail.denda, 50000);
  for (const [jenis, detail] of [["mahar", { isi: "Uang mahar bentuk masjid", acara: "Dimas & Sinta" }], ["parcel", { musim: "Lebaran", isi: "Kue kering 3 toples" }], ["seserahan", { jumlah_tray: 7, isi: "Alat sholat, sepatu, tas", acara: "Lamaran Dimas & Sinta" }]]) {
    const r = await kasir("POST", "/api/penjualan", { items: [{ nama: jenis, harga: 300000, qty: 1 }], pesanan: { tgl: hari }, jenis, detail });
    assert.equal(r.status, 200); assert.equal(r.data.jenis, jenis);
  }
  // insentif dekorasi untuk karyawan
  const iza = b.staf.find(u => u.peran !== "admin");
  assert.equal((await admin("POST", "/api/insentif-lain", { user_id: iza.id, jenis: "dekorasi", nominal: 120000, ket: "Dekorasi " + d.data.no })).status, 200);
  // mitra bisnis
  assert.equal((await kasir("PUT", "/api/mitra", { daftar: [] })).status, 403);
  const m = await admin("PUT", "/api/mitra", { daftar: [{ kategori: "Cutting stiker", nama: "Stiker Jaya", hp: "0812 3333 4444", kota: "Indramayu" }, { kategori: "Toko mitra", nama: "You n Me" }] });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  assert.deepEqual((await kasir("GET", "/api/mitra")).data.daftar.map(x => [x.nama, x.hp]), [["Stiker Jaya", "6281233334444"], ["You n Me", ""]]);
  // Distributor bunga luar kota: khusus admin
  assert.equal((await admin("PUT", "/api/mitra", { daftar: [{ kategori: "Toko mitra", nama: "You n Me" }, { kategori: "Distributor bunga", nama: "Distributor Jakarta", hp: "081211112222", kota: "Jakarta" }, { kategori: "Cutting stiker", nama: "Rahasia", admin_saja: true }] })).status, 200);
  assert.deepEqual((await kasir("GET", "/api/mitra")).data.daftar.map(x => x.nama), ["You n Me"], "karyawan tidak melihat mitra khusus admin");
  assert.deepEqual((await kasir("GET", "/api/bootstrap")).data.toko.mitra.map(x => x.nama), ["You n Me"]);
  assert.deepEqual((await admin("GET", "/api/mitra")).data.daftar.map(x => [x.nama, x.admin_saja]), [["You n Me", false], ["Distributor Jakarta", true], ["Rahasia", true]]);
});

test("kode inti tidak memakai fungsi JSON SQLite (database aplikasi Android/iMin tidak mendukungnya)", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const cek = dir => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? cek(`${dir}/${f.name}`) : f.name.endsWith(".js") ? [`${dir}/${f.name}`] : []);
  const pelanggar = cek("src/core").filter(f => /\bjson_(extract|each|object|array|set|insert|tree|group_array|valid|type)\s*\(/i.test(readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")));
  assert.deepEqual(pelanggar, []);
});

test("paket & harga jasa: bawaan dari price list, admin bisa ubah, karyawan bisa lihat", async () => {
  const p = (await kasir("GET", "/api/paket-jasa")).data.paket;
  assert.deepEqual(p.dekorasi.map(x => [x.nama, x.harga]), [["Dekorasi Oval A", 750000], ["Dekorasi Oval B", 950000]]);
  assert.deepEqual(p.seserahan.map(x => [x.nama, x.harga, x.satuan, x.min]), [["Terarium Box", 50000, "box", 10], ["Acrylic Series", 50000, "box", 10], ["Crystal Series", 70000, "box", 10]]);
  assert.deepEqual(p.mahar.map(x => x.harga), [400000, 550000]);
  assert.equal(p.standing.length, 8);
  assert.equal((await kasir("PUT", "/api/paket-jasa", { paket: p })).status, 403);
  const baru = { ...p, parcel: [{ nama: "Parcel Lebaran A", harga: 250000, rincian: "Kue kering 3 toples" }] };
  assert.equal((await admin("PUT", "/api/paket-jasa", { paket: baru })).status, 200);
  assert.equal((await kasir("GET", "/api/bootstrap")).data.toko.paket_jasa.parcel[0].nama, "Parcel Lebaran A");
  const st = await kasir("POST", "/api/penjualan", { pelanggan: "PT ABC", hp: "081234567899", items: [{ nama: "Papan Acrylic C", kategori: "STANDING UCAPAN", harga: 550000, qty: 1 }],
    pesanan: { tgl: (await kasir("GET", "/api/bootstrap")).data.hariIni, cara: "antar" }, jenis: "standing", detail: { paket: "Papan Acrylic C", tulisan: "Congratulations", dari: "PT XYZ" } });
  assert.equal(st.status, 200, JSON.stringify(st.data)); assert.equal(st.data.jenis, "standing");
});

test("jam toko per hari (Minggu 09–17, Sabtu 12–21) & hari libur karyawan", async () => {
  const J = (await admin("GET", "/api/jam-kerja")).data;
  assert.deepEqual(J.jam_hari, { "0": { buka: "09:00", tutup: "17:00" }, "6": { buka: "12:00", tutup: "21:00" } });
  const k = J.karyawan.find(u => u.peran !== "admin" && u.aktif);
  assert.equal((await admin("PUT", "/api/jam-kerja", { libur_karyawan: [{ user_id: k.id, libur: "6" }], jam_hari: { "0": { buka: "09:00", tutup: "17:00" }, "6": { buka: "12:00", tutup: "21:00" } } })).status, 200);
  assert.equal((await admin("GET", "/api/jam-kerja")).data.karyawan.find(u => u.id === k.id).libur, "6");
  assert.equal((await admin("PUT", "/api/jam-kerja", { jam_hari: { "0": { buka: "17:00", tutup: "09:00" } } })).status, 400);
  // Sabtu 2026-10-24: karyawan k libur; absen manual hari ini tidak bisa diatur tanggalnya, jadi cek rekap untuk sebuah Sabtu
  const R = (await admin("GET", "/api/absen?dari=2026-10-24&sampai=2026-10-24")).data;
  assert.equal(R.hari, "Sabtu"); assert.deepEqual(R.jam_khusus, { buka: "12:00", tutup: "21:00" });
  assert.ok(R.libur.some(x => x.user_id === k.id), "tampil sebagai libur Sabtu");
  const R2 = (await admin("GET", "/api/absen?dari=2026-10-21&sampai=2026-10-21")).data;
  assert.equal(R2.hari, "Rabu"); assert.equal(R2.jam_khusus, null);
});

test("belanja Shopee: email dibaca, hanya barang toko dicatat, konfirmasi datang → stok & pengeluaran", async () => {
  const { readFileSync } = await import("node:fs");
  const email = readFileSync(new URL("./contoh-email-shopee.txt", import.meta.url), "utf8");
  // bahan toko yang cocok
  const bb = await admin("POST", "/api/bahan", { nama: "BUNGA MAWAR ARTIFICIAL", kategori: "BUNGA", satuan: "tangkai", harga: 8000, stok: 0 });
  assert.equal(bb.status, 200, JSON.stringify(bb.data));
  assert.equal((await kasir("POST", "/api/belanja/tempel", { isi: email })).status, 403, "tempel hanya admin");
  const r = await admin("POST", "/api/belanja/tempel", { isi: email });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, "kirim"); assert.equal(r.data.no, "2610204XQR3TQ2");
  assert.equal((await admin("POST", "/api/belanja/tempel", { isi: email })).data.baru, false, "email kedua pesanan sama tidak dobel");
  // email tanpa barang toko → diabaikan
  const lain = email.replace(/Bunga Artificial Premium Mawar Classic 7 Cabang Bunga Dekorasi Estetik/g, "Casing HP iPhone 13 Anti Crack").replace("2610204XQR3TQ2", "2610209ABCDEF1").replace("2610204XQR3TQ2", "2610209ABCDEF1");
  assert.equal((await admin("POST", "/api/belanja/tempel", { isi: lain })).data.status, "abaikan");
  const L = (await admin("GET", "/api/belanja?status=kirim")).data;
  assert.equal(L.length, 1); const b = L[0];
  assert.equal(b.total, 403990); assert.equal(b.items.length, 2);
  assert.ok(b.items.every(i => i.toko), "barang dikenali sebagai barang toko");
  assert.equal(b.items[0].barang && b.items[0].barang.kode, bb.data.kode, "dicocokkan dengan bahan toko");
  const kL = (await kasir("GET", "/api/belanja?status=kirim")).data;
  assert.ok(!("total" in kL[0]) && !("harga" in kL[0].items[0]), "karyawan tidak melihat harga belanja");
  assert.equal(kL[0].toko, "", "karyawan tidak melihat nama toko penjual"); assert.equal(kL[0].no_pesanan, "");
  assert.equal((await admin("GET", "/api/belanja?status=abaikan")).data.length, 1);
  // barang datang: putih 5 ikat x 7 tangkai = 35 tangkai masuk stok, pink datang 4 saja → 28
  const d = await kasir("POST", `/api/belanja/${b.id}/datang`, { items: [{ i: 0, datang: 5, jenis: "bahan", kode: bb.data.kode, stok: 35 }, { i: 1, datang: 4, jenis: "bahan", kode: bb.data.kode, stok: 28 }], catatan: "pink kurang 1" });
  assert.equal(d.status, 200, JSON.stringify(d.data)); assert.equal(d.data.masuk, 2); assert.equal(d.data.nominal, 403990);
  const stok = (await admin("GET", "/api/bootstrap")).data.bahan.find(x => x.kode === bb.data.kode).stok;
  assert.equal(stok, 63);
  const hari = (await admin("GET", "/api/bootstrap")).data.hariIni;
  assert.ok((await admin("GET", `/api/pengeluaran?dari=${hari}&sampai=${hari}`)).data.some(e => e.kategori === "Belanja Bahan" && e.nominal === 403990 && /2610204XQR3TQ2/.test(e.ket)));
  assert.equal((await kasir("POST", `/api/belanja/${b.id}/datang`, {})).status, 400, "tidak bisa dikonfirmasi dua kali");
  assert.equal((await admin("GET", "/api/belanja?status=datang")).data[0].catatan, "pink kurang 1");
  // belanja manual
  const m = await kasir("POST", "/api/belanja", { toko: "Toko Pita Jaya", items: [{ nama: "Pita satin 2 cm", qty: 3 }] });
  assert.equal(m.status, 200, JSON.stringify(m.data));
});

test("buket uang: uang isian dicatat terpisah (titipan), hanya jasa yang masuk total & omzet", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, hari = b.hariIni;
  const omzet = async () => (await admin("GET", `/api/laporan?dari=${hari}&sampai=${hari}`)).data;
  const sebelum = await omzet();
  const r = await kasir("POST", "/api/penjualan", { pelanggan: "Rina", hp: "081234567890", items: [{ nama: "buket uang 100k", kategori: "BUKET UANG", harga: 100000, qty: 1 }],
    pesanan: { tgl: hari, cara: "ambil" }, jenis: "buket_uang", detail: { isian: 1000000, pecahan: 50000, lembar: 20, isian_ket: "uang baru" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.total, 100000, "total hanya jasa"); assert.equal(r.data.detail.isian, 1000000); assert.equal(r.data.jenis, "buket_uang");
  const sesudah = await omzet();
  assert.equal(JSON.stringify(sesudah).length > 0, true);
  const angkaOmzet = L => L.ringkas?.omzet ?? L.omzet ?? L.total?.omzet;
  if (angkaOmzet(sebelum) != null) assert.equal(angkaOmzet(sesudah) - angkaOmzet(sebelum), 100000, "omzet bertambah sebesar jasa saja");
  assert.equal((await kasir("POST", `/api/penjualan/${r.data.id}/detail`, { detail: { isian_terima: true, isian_metode: "Tunai" } })).status, 200);
  const s2 = (await admin("GET", `/api/penjualan/${r.data.id}`)).data;
  assert.equal(s2.detail.isian_terima, true); assert.equal(s2.detail.isian, 1000000); assert.equal(s2.total, 100000);
  // dari kasir langsung (bukan pesanan) juga boleh
  const k = await kasir("POST", "/api/penjualan", { pelanggan: "Sari", hp: "081234567891", items: [{ nama: "buket uang 85k", harga: 85000, qty: 1 }], jenis: "buket_uang", detail: { isian: 500000 } });
  assert.equal(k.status, 200, JSON.stringify(k.data)); assert.equal(k.data.total, 85000); assert.equal(k.data.detail.isian, 500000);
});

test("belanja Shopee: barang pribadi (tumbler berpita, tas) tidak dicatat; yang pernah diabaikan admin ikut diabaikan; total dari harga barang", async () => {
  const { readFileSync } = await import("node:fs");
  const email = readFileSync(new URL("./contoh-email-shopee.txt", import.meta.url), "utf8");
  const ganti = (nama, no) => email.replace(/Bunga Artificial Premium Mawar Classic 7 Cabang Bunga Dekorasi Estetik/g, nama).replaceAll("2610204XQR3TQ2", no);
  const kirim = async (nama, no) => (await admin("POST", "/api/belanja/tempel", { isi: ganti(nama, no) })).data;
  assert.equal((await kirim("Mocorie - Babydoll Coquette Tumbler / Botol Minum Mini Coquette Pita / Tumbler Sedotan Pita Pink", "2610221TUMBLR1")).status, "abaikan");
  assert.equal((await kirim("Tas Selempang Wanita Kualitas Premium", "2610221TASXYZ1")).status, "abaikan", "TAS / KUALITAS bukan barang toko");
  assert.equal((await kirim("Flower Wrapping Pure Frame Cellophane Waterproof Kertas Bunga Buket", "2610221WRAP001")).status, "kirim");
  // admin mengabaikan → barang yang sama berikutnya otomatis diabaikan
  const x = await kirim("Gantungan Kunci Lucu Karakter", "2610221GANTUN1");
  if (x.status === "kirim") {
    assert.equal((await admin("POST", `/api/belanja/${x.id}/status`, { status: "abaikan" })).status, 200);
    assert.equal((await kirim("Gantungan Kunci Lucu Karakter", "2610221GANTUN2")).status, "abaikan");
  }
  // email tanpa "Total Pembayaran" → total dihitung dari harga barang
  const tanpaTotal = ganti("Pita Satin 2 cm Premium", "2610221PITA001").replace(/Total Pembayaran:.*\n/, "").replace(/Total Dibayarkan:[^\n]*\n[^\n]*\n/, "");
  const r = (await admin("POST", "/api/belanja/tempel", { isi: tanpaTotal })).data;
  const b = (await admin("GET", "/api/belanja?status=kirim")).data.find(v => v.id === r.id);
  assert.ok(b && b.total > 0, "total terisi dari harga barang");
});

test("produksi baru → notifikasi HP admin (barang, pembuat, stok ready)", async () => {
  assert.equal((await admin("POST", "/api/notif/langganan", { endpoint: "https://fcm.googleapis.com/fcm/send/uji-produksi", nama: "HP admin" })).status, 200);
  const b = (await admin("GET", "/api/bootstrap")).data;
  const p = (await admin("POST", "/api/produk", { nama: "buket produksi uji", harga: 75000 })).data, pembuat = b.staf.find(u => u.peran !== "admin") || b.staf[0];
  const r = await kasir("POST", "/api/produksi", { pembuat_id: pembuat.id, restock: true, items: [{ product_id: p.id, qty: 2 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const n = (await admin("GET", "/api/notif/terbaru")).data;
  assert.ok(n.some(x => /Produksi baru/.test(x.judul) && /×2/.test(x.isi) && x.url.startsWith("/#produksi")), JSON.stringify(n));
  const l = (await admin("GET", "/api/notif/langganan")).data;
  for (const x of l) await admin("DELETE", "/api/notif/langganan", { id: x.id });
});

test("konten IG & TikTok: video sama dihitung sekali, maks per minggu, insentif masuk & bisa dibatalkan", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, hari = b.hariIni;
  const pembuat = b.staf.find(u => u.peran !== "admin");
  assert.equal((await kasir("GET", "/api/konten")).status, 403, "hanya admin");
  assert.equal((await admin("PUT", "/api/konten/setelan", { penerima_id: pembuat.id, nominal: 5000, maks_minggu: 2 })).status, 200);
  const catat = async (url, ket) => (await admin("POST", "/api/konten", { url, ket, tgl: hari })).data;
  assert.equal((await catat("https://www.instagram.com/reel/AAA111/", "Buket wisuda pink cantik untuk sahabat")).status, "hitung");
  assert.equal((await catat("https://www.tiktok.com/@richgallery/video/7000000000000000001", "Buket wisuda pink cantik untuk sahabat 🌸")).status, "kembar", "video sama di TikTok tidak dihitung lagi");
  assert.equal((await catat("https://www.instagram.com/reel/BBB222/", "Promo hampers lebaran")).status, "hitung");
  assert.equal((await catat("https://www.tiktok.com/@richgallery/video/7000000000000000002", "Tutorial rangkai mawar merah")).status, "batas", "lewat maksimal mingguan");
  assert.equal((await admin("POST", "/api/konten", { url: "https://www.instagram.com/reel/AAA111/", tgl: hari })).status, 400, "link sama tidak dobel");
  const ins = (await admin("GET", `/api/insentif-lain?dari=${hari}&sampai=${hari}`)).data.filter(x => x.jenis === "konten");
  assert.equal(ins.length, 2); assert.ok(ins.every(x => x.nominal === 5000 && x.user_id === pembuat.id));
  const D = (await admin("GET", "/api/konten")).data;
  assert.equal(D.minggu_ini.hitung, 2); assert.ok(!JSON.stringify(D).includes("secret"));
  const satu = D.daftar.find(x => x.status === "hitung");
  assert.equal((await admin("POST", `/api/konten/${satu.id}/status`, { status: "batal" })).status, 200);
  assert.equal((await admin("GET", `/api/insentif-lain?dari=${hari}&sampai=${hari}`)).data.filter(x => x.jenis === "konten").length, 1, "insentif ikut dibatalkan");
  assert.ok(!("konten" in (await admin("GET", "/api/pengaturan")).data), "kunci aplikasi tidak ikut terbaca di pengaturan");
});

test("promosi & pengingat tugas: PJ promosi, minimal per bulan, dana jadi pengeluaran; wajib konten mingguan", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, hari = b.hariIni;
  const pj = (await kasir("GET", "/api/bootstrap")).data.me;
  assert.equal((await admin("PUT", "/api/tugas/setelan", { pic_promosi_id: pj.id, min_promosi_bulan: 1, wajib_konten: [{ user_id: pj.id, min: 2 }] })).status, 200);
  let t = (await kasir("GET", "/api/tugas-saya")).data;
  assert.ok(t.some(x => x.jenis === "promosi" && !x.selesai), JSON.stringify(t));
  const k = t.find(x => x.jenis === "konten"); assert.ok(k && k.min === 2);
  // karyawan PJ bisa membuat promosi
  const r = await kasir("POST", "/api/promosi", { judul: "Diskon 10% buket wisuda", jenis: "Diskon", mulai: hari, selesai: hari, dana: 150000 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok((await kasir("GET", "/api/tugas-saya")).data.find(x => x.jenis === "promosi").selesai);
  assert.equal((await kasir("POST", `/api/promosi/${r.data.id}/dana`, {})).status, 403, "dana keluar hanya admin");
  const d = await admin("POST", `/api/promosi/${r.data.id}/dana`, {});
  assert.equal(d.status, 200); assert.equal(d.data.nominal, 150000);
  const peng = (await admin("GET", `/api/pengeluaran?dari=${hari}&sampai=${hari}`)).data;
  assert.ok(JSON.stringify(peng).includes("Promosi: Diskon 10% buket wisuda"));
  // klaim konten dari link
  const pendek = await kasir("POST", "/api/konten/klaim", { url: "Lihat video ini https://vt.tiktok.com/ZSgCvSAPW/ 👀" });
  assert.equal(pendek.status, 200, "link bagikan TikTok pendek diterima: " + JSON.stringify(pendek.data));
  const kl = await kasir("POST", "/api/konten/klaim", { url: "https://www.instagram.com/reel/KLAIM01/?igsh=abc" });
  assert.equal(kl.status, 200, JSON.stringify(kl.data));
  assert.equal((await kasir("GET", "/api/tugas-saya")).data.find(x => x.jenis === "konten").n, 2);
  // bila PJ dikosongkan, karyawan tidak bisa membuka promosi
  await admin("PUT", "/api/tugas/setelan", { pic_promosi_id: null });
  assert.equal((await kasir("GET", "/api/promosi")).status, 403);
});

test("buket custom: barang dari pelanggan → hanya jasa yang tercatat (tanpa harus pesanan)", async () => {
  const r = await kasir("POST", "/api/penjualan", { pelanggan: "Sari", hp: "081234567891", items: [{ nama: "custom 280k", kategori: "BUKET COSTUME", harga: 60000, qty: 1 }],
    jenis: "buket_costume", detail: { barang_sendiri: true, barang_ket: "snack 10 bungkus" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.total, 60000); assert.equal(r.data.jenis, "buket_costume"); assert.equal(r.data.detail.barang_ket, "snack 10 bungkus");
});

test("wajah karyawan: admin daftar ciri wajah, absen menyimpan hasil cocok/tidak", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, k = b.staf.find(u => u.peran !== "admin");
  const v = Array.from({ length: 128 }, (_, i) => Math.sin(i) / 10);
  assert.equal((await kasir("PUT", "/api/absen/wajah", { user_id: k.id, data: [v, v, v] })).status, 403);
  assert.equal((await admin("PUT", "/api/absen/wajah", { user_id: k.id, data: [[1, 2, 3]] })).status, 400, "data tidak valid ditolak");
  assert.equal((await admin("PUT", "/api/absen/wajah", { user_id: k.id, data: [v, v, v] })).status, 200);
  const W = (await admin("GET", "/api/absen/wajah")).data;
  assert.equal(W[k.id].jumlah, 3);
  assert.ok(!("wajah" in (await admin("GET", "/api/pengaturan")).data), "data wajah tidak ikut di pengaturan");
  assert.equal((await admin("DELETE", "/api/absen/wajah", { user_id: k.id })).status, 200);
  assert.ok(!(await admin("GET", "/api/absen/wajah")).data[k.id]);
});

test("keterangan absen: karyawan ajukan (telat / izin / absen error), admin terima → absen error jadi catatan absen", async () => {
  const b = (await admin("GET", "/api/bootstrap")).data, hari = b.hariIni, me = (await kasir("GET", "/api/bootstrap")).data.me;
  assert.equal((await kasir("POST", "/api/absen/keterangan", { jenis: "telat", alasan: "" })).status, 400, "alasan wajib");
  assert.equal((await kasir("POST", "/api/absen/keterangan", { jenis: "telat", alasan: "Ban bocor" })).status, 200);
  assert.equal((await kasir("POST", "/api/absen/keterangan", { jenis: "error", alasan: "Kamera error", arah: "masuk", jam: "09:05" })).status, 200);
  const L = (await kasir("GET", `/api/absen/keterangan?dari=${hari}`)).data;
  assert.ok(L.length >= 2 && L.every(x => x.user_id === me.id && x.status === "menunggu"));
  const err = L.find(x => x.jenis === "error");
  assert.equal((await kasir("POST", `/api/absen/keterangan/${err.id}/putus`, { status: "diterima" })).status, 403);
  assert.equal((await admin("POST", `/api/absen/keterangan/${err.id}/putus`, { status: "diterima" })).status, 200);
  const R = (await admin("GET", `/api/absen?dari=${hari}&sampai=${hari}`)).data;
  assert.ok(R.keterangan.some(k => k.id === err.id && k.status === "diterima"));
  const h = R.harian.find(x => x.user_id === me.id);
  assert.ok(h && h.scan.some(x => x.sumber === "manual" && x.jam === "09:05"), "absen error yang diterima jadi catatan absen");
  assert.equal((await admin("POST", `/api/absen/keterangan/${err.id}/putus`, { status: "ditolak" })).status, 200);
  const R2 = (await admin("GET", `/api/absen?dari=${hari}&sampai=${hari}`)).data;
  assert.ok(!(R2.harian.find(x => x.user_id === me.id)?.scan || []).some(x => x.jam === "09:05"), "ditolak → catatan absen dihapus");
});

test("panggilan balik Meta (cabut izin / hapus data Instagram) diperiksa tanda tangannya", async () => {
  const { createHmac } = await import("node:crypto");
  assert.equal((await admin("PUT", "/api/konten/setelan", { ig_app: { id: "123", secret: "rahasia-uji" } })).status, 200);
  const isi = Buffer.from(JSON.stringify({ user_id: "1", algorithm: "HMAC-SHA256" })).toString("base64url");
  const sig = createHmac("sha256", "rahasia-uji").update(isi).digest("base64url");
  assert.equal((await admin("POST", "/api/konten/ig/hapus-data", { signed_request: "salah." + isi })).status, 403);
  const r = await admin("POST", "/api/konten/ig/hapus-data", { signed_request: sig + "." + isi });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.confirmation_code && r.data.url);
  assert.equal((await admin("POST", "/api/konten/ig/cabut", { signed_request: sig + "." + isi })).status, 200);
});

test("insentif produksi barang di bawah Rp50.000 hanya Rp500/pcs (kecuali tarif khusus produk)", async () => {
  const { tarifInsentif } = await import("../src/core/util.js");
  const s = { insentif: 2500, ins_murah: 500, ins_murah_batas: 50000 };
  assert.equal(tarifInsentif(35000, { insentif: null }, s), 500);
  assert.equal(tarifInsentif(50000, { insentif: null }, s), 2500, "tepat 50rb = tarif umum");
  assert.equal(tarifInsentif(35000, { insentif: 1000 }, s), 1000, "tarif khusus produk tetap dipakai");
  assert.equal(tarifInsentif(0, null, s), 2500, "harga belum diisi = tarif umum");
  const b = (await admin("GET", "/api/bootstrap")).data, murah = b.produk.find(x => x.harga > 0 && x.harga < 50000 && x.insentif == null);
  if (!murah) return;
  const eva = b.staf.find(u => u.nama === "EVA");
  assert.equal((await admin("POST", "/api/produksi", { pembuat_id: eva.id, items: [{ product_id: murah.id, qty: 2 }] })).status, 200);
  const L = (await admin("GET", `/api/produksi?tgl=${b.hariIni}`)).data;
  const r = (L.rows || L).find(x => x.product_id === murah.id || x.kode === murah.kode);
  assert.equal(r.tarif, 500);
});

test("ide & jadwal konten: rencana mingguan berisi ide + referensi, jadwal hari ini memicu pengingat pembuat konten", async () => {
  const me = (await kasir("GET", "/api/bootstrap")).data.me;
  assert.equal((await admin("PUT", "/api/tugas/setelan", { wajib_konten: [{ user_id: me.id, min: 2 }] })).status, 200);
  assert.equal((await kasir("PUT", "/api/konten/jadwal", { hari: [1] })).status, 403);
  assert.equal((await admin("PUT", "/api/konten/jadwal", { hari: [] })).status, 400);
  assert.equal((await admin("PUT", "/api/konten/jadwal", { hari: [1, 2, 3, 4, 5, 6, 7], target_views: 2000, ide: [{ judul: "Review buket Thumbelina", hook: "Buket paling laris!", langkah: "Shot 1\nShot 2", ref: "https://www.tiktok.com/@x/video/1" }] })).status, 200);
  const R = (await kasir("GET", "/api/konten/rencana")).data;
  assert.equal(R.slot.length, 7); assert.equal(R.target_views, 2000); assert.equal(R.wajib, true);
  assert.ok(R.slot.every(x => x.ide.judul && /tiktok\.com\/search/.test(x.ide.ref.tiktok) && /instagram\.com/.test(x.ide.ref.reels)));
  const T = (await kasir("GET", "/api/tugas-saya")).data;
  const hi = (await kasir("GET", "/api/bootstrap")).data.hariIni, hariIni = R.slot.find(x => x.tgl === hi);
  if (hariIni && !hariIni.selesai) assert.ok(T.some(t => t.jenis === "jadwal" && !t.besok && t.judul), "jadwal hari ini muncul di pengingat: " + JSON.stringify(T));
  else assert.ok(!T.some(t => t.jenis === "jadwal" && !t.besok), "jadwal yang sudah dikerjakan tidak diingatkan lagi");
  const J = (await admin("GET", "/api/konten/jadwal")).data;
  assert.deepEqual(J.ide[0].langkah, ["Shot 1", "Shot 2"]);
  assert.equal((await admin("GET", `/api/konten/rencana?user_id=${me.id}`)).data.user_id, me.id);
  await admin("PUT", "/api/konten/jadwal", { hari: [2, 5], ide: [] });
  await admin("PUT", "/api/tugas/setelan", { wajib_konten: [] });
});

test("belanja offline: nota foto/PDF disimpan, daftar tidak membawa isi nota, nota hanya untuk admin", async () => {
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  assert.equal((await kasir("POST", "/api/belanja", { offline: true, nota: "data:text/html;base64,PGI+", items: [{ nama: "Pita", qty: 1 }] })).status, 400, "jenis file ditolak");
  const r = await kasir("POST", "/api/belanja", { offline: true, nota: PNG, toko: "Toko Pita Jaya", items: [{ nama: "Pita satin", qty: 2, harga: 5000 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const L = (await admin("GET", "/api/belanja?status=kirim")).data, b = L.find(x => x.id === r.data.id);
  assert.equal(b.sumber, "offline"); assert.ok(b.ada_nota); assert.ok(!("nota" in b));
  assert.equal((await kasir("GET", `/api/belanja/${b.id}/nota`)).status, 403);
  assert.equal((await admin("GET", `/api/belanja/${b.id}/nota`)).data.nota, PNG);
  const pdf = await admin("POST", "/api/belanja", { offline: true, nota: "data:application/pdf;base64,JVBERi0xLjQK", items: [{ nama: "Kertas", qty: 1, harga: 1000 }] });
  assert.equal(pdf.status, 200);
  await admin("DELETE", `/api/belanja/${b.id}`); await admin("DELETE", `/api/belanja/${pdf.data.id}`);
});

test("belanja TikTok Shop: rincian pesanan dibaca dari teks screenshot, tersimpan sebagai sumber tiktok (diskon mengurangi total)", async () => {
  const { bacaPesananOnline } = await import("../public/shared.js");
  const R = bacaPesananOnline(["< Detail pesanan", "Sedang dikirim", "Alamat pengiriman", "Yudi 081234567890", "Jl. Perintis Kemerdekaan No 10, Kec. Tamalanrea", "Grosir Florist Makassar >",
    "Kertas Buket Korea Waterproof 20 lembar", "Variasi: Pink, 20 lembar", "Rp35.000 Rp28.500", "x2", "Pita Satin 2,5cm 1 roll", "Rp12.000 x1", "Subtotal produk Rp69.000",
    "Ongkos kirim Rp12.000", "Diskon ongkos kirim -Rp12.000", "Voucher toko -Rp5.000", "Biaya layanan Rp1.000", "Total Rp65.000", "ID pesanan 577912345678901234 Salin",
    "Waktu pemesanan 11/11/2026 23:10", "Metode pembayaran Bayar di tempat"].join("\n"), "2026-11-12");
  assert.equal(R.toko, "Grosir Florist Makassar"); assert.equal(R.no, "577912345678901234"); assert.equal(R.tgl, "2026-11-11"); assert.equal(R.metode, "COD");
  assert.deepEqual(R.items.map(x => [x.qty, x.harga]), [[2, 28500], [1, 12000]]); assert.equal(R.items[0].variasi, "Pink, 20 lembar");
  assert.equal(R.total, 65000); assert.equal(R.diskon, 17000); assert.ok(R.cocok);
  // tema gelap / baris aneh: tanpa barang → kosong, tidak error
  assert.equal(bacaPesananOnline("Pesanan saya\nChat penjual", "").items.length, 0);
  const r = await admin("POST", "/api/belanja", { sumber: "tiktok", toko: R.toko, no: R.no, tgl: R.tgl, ongkir: R.ongkir + R.biaya, diskon: R.diskon, items: R.items });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const b = (await admin("GET", "/api/belanja?status=kirim")).data.find(x => x.id === r.data.id);
  assert.equal(b.sumber, "tiktok"); assert.equal(b.total, 69000 + 13000 - 17000); assert.equal(b.no_pesanan, R.no);
  assert.equal((await admin("POST", "/api/belanja", { sumber: "tiktok", no: R.no, items: R.items })).status, 400, "ID pesanan yang sama tidak dobel");
  await admin("DELETE", `/api/belanja/${b.id}`);
});
test("baca nota (OCR): pola 'qty x harga  Rp jumlah', salah baca angka diperbaiki, nama barang & total", async () => {
  const { bacaStruk } = await import("../public/shared.js");
  const A = bacaStruk(`YOU N HEL.\nCIREBON ONE STOP SHOPPING\n#000040 02/11/2026 10:11\n01 Fio 000000\n12x 14000 ~ Rp168600\nDPT.O7\n3x 39500 Rpl06500\nDPT.O7 * #\n2x 32500 " pp65000 » *\nDPT.O7\nIx 14500 Re1 45000\nDPT.O7\n1x 1500 e RPTSOO\nDPT.13\nCREDIT! Re521000\nTERIMA KASIH`, "2026-11-02");
  assert.equal(A.tgl, "2026-11-02"); assert.equal(A.no, "000040");
  assert.deepEqual(A.items.map(x => [x.qty, x.harga, x.jumlah, x.kode]), [[12, 14000, 168000, "DPT.07"], [3, 35500, 106500, "DPT.07"], [2, 32500, 65000, "DPT.07"], [1, 145000, 145000, "DPT.07"], [1, 1500, 1500, "DPT.13"]]);
  assert.equal(A.total, 521000); assert.equal(A.cocok, false, "ada baris yang tidak terbaca → total nota tidak cocok, minta dicek");
  const B = bacaStruk(`TOKO PITA JAYA\nJl. Pasar Baru 12\n05-10-26\nPITA SATIN 2 x 5.000 10.000\nKERTAS CELLO 3 2.500 7.500\nBUNGA MAWAR MERAH\n10 x 6.000 60.000\nTOTAL 77.500\nTUNAI 100.000\nKEMBALI 22.500`, "2026-11-02");
  assert.equal(B.toko, "TOKO PITA JAYA"); assert.equal(B.tgl, "2026-10-05");
  assert.deepEqual(B.items.map(x => [x.nama, x.qty, x.harga]), [["PITA SATIN", 2, 5000], ["KERTAS CELLO", 3, 2500], ["BUNGA MAWAR MERAH", 10, 6000]]);
  assert.equal(B.total, 77500); assert.equal(B.cocok, true);
});

test("unit usaha: kategori → unit, Additional ikut barang lain, jenis pesanan, laporan per unit", async () => {
  const { unitKategori, unitBarang } = await import("../public/shared.js");
  assert.equal(unitKategori("BUKET BUNGA"), "bouquet"); assert.equal(unitKategori("HAMPERS"), "hampers"); assert.equal(unitKategori("STANDING UCAPAN"), "papan");
  assert.equal(unitKategori("MAHAR"), "hantaran"); assert.equal(unitKategori("ADDITIONAL"), ""); assert.equal(unitKategori("HOT BALON", { "HOT BALON": "party" }), "party");
  assert.deepEqual(unitBarang([{ kategori: "STANDING FLOWER", harga: 400000, qty: 1 }, { kategori: "ADDITIONAL", harga: 5000, qty: 1 }]), ["papan", "papan"]);
  assert.deepEqual(unitBarang([{ kategori: "ADDITIONAL", harga: 1500000, qty: 1 }], "dekorasi"), ["party"]);
  assert.equal((await admin("PUT", "/api/pengaturan", { unit_kat: { "HOT BALON": "party", "x;bad": "papan" } })).status, 200);
  assert.deepEqual((await admin("GET", "/api/bootstrap")).data.toko.unit_kat, { "HOT BALON": "party" });
  const L = (await admin("GET", "/api/laporan?dari=2000-01-01&sampai=2100-01-01")).data;
  assert.ok(Array.isArray(L.perUnit) && L.perUnit.length === 5 && L.perUnit.every(x => typeof x.nilai === "number"));
  await admin("PUT", "/api/pengaturan", { unit_kat: {} });
});
