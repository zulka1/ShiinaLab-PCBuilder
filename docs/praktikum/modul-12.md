# Dokumen Teknis Modul 12 — Pengujian Otomatis

Nama/NIM   : Ubaidulloh Zulkarnain / 105224024  
Repositori : https://github.com/zulka1/ShiinaLab-PCBuilder.git  
Branch     : `week-12`

---

## 1. Strategi Pengujian

Pengujian otomatis pada **ShiinaLab PC Builder** disusun mengikuti piramida pengujian: banyak *unit test* cepat tanpa basis data di lapisan bawah, *integration test* Data Access Layer (DAL) terhadap PostgreSQL uji di lapisan tengah, dan *end-to-end (E2E) test* Playwright terhadap *build* produksi Next.js di lapisan atas.

### Tabel Pemetaan Fitur Inti ke Lapisan Pengujian

| Fitur Inti | Unit Test (Vitest — `unit`) | Integration Test (Vitest — `integrasi`) | End-to-End Test (Playwright — `chromium`) | Skenario Negatif |
| :--- | :--- | :--- | :--- | :--- |
| **Validasi & Penambahan Komponen** (`/shop/tambah`, `simpanKomponen`, `POST /api/v1/komponen`) | `lib/skema.test.ts` (15 kasus: nilai sah, batas 3 & 2 karakter, spasi saja, kategori salah, `z.strictObject` menolak `pemilikId`); `app/shop/actions.test.ts` (mock sesi, DAL, `next/cache`, `next/navigation`) | `tests/integrasi/dal-komponen.test.ts` (`buatKomponenMilik` mengikat `pemilikId` dari sesi pemanggil, `cariKomponen`) | `e2e/komponen.spec.ts` (login `pengguna1`, isi formulir `/shop/tambah`, verifikasi tampil di detail `/shop/[id]` dan katalog `/shop`) | Tambah komponen tanpa sesi (`simpanKomponen` ditolak, DAL tidak dipanggil; `GET /shop/tambah` dialihkan ke `/masuk`; `POST /api/v1/komponen` mengembalikan `401` dan tidak menambah data); injeksi `pemilikId` ditolak skema dan diabaikan oleh Server Action |
| **Kontrol Kepemilikan & Anti-IDOR Komponen** (`lib/layanan/komponen.ts`, `ubahKomponen`, `hapusKomponen`, `PATCH /api/v1/komponen/[id]`) | `lib/otorisasi.test.ts` (`cakupanKomponen`: `PENGGUNA` → `{ pemilikId }`, `ADMIN` → `{}`); `app/shop/actions.test.ts` (`ubahKomponen` & `hapusKomponen` tanpa sesi / bukan pemilik) | `tests/integrasi/dal-komponen.test.ts` (`daftarKomponenMilik`, `ambilKomponenMilik` milik orang lain → `null`, `hapusKomponenMilik` milik orang lain → `false` & data utuh, hapus milik sendiri → `true`) | `e2e/akses.spec.ts` (`pengguna1` memanggil `PATCH /api/v1/komponen/9002` milik `pengguna2`) | `ambilKomponenMilik` & `hapusKomponenMilik` menolak objek milik pengguna lain; `PATCH /api/v1/komponen/9002` mengembalikan `404` tanpa membocorkan nama komponen dan mencatat log `akses_ditolak` |
| **Otorisasi Berbasis Peran / RBAC** (`lib/otorisasi.ts`, `GET /api/v1/pengguna`) | `lib/otorisasi.test.ts` (8 kasus matriks `boleh(pengguna, izin)` untuk `PENGGUNA` dan `ADMIN`, termasuk seluruh baris `false`) | — *(logika murni diuji di unit; integrasi HTTP diuji di E2E)* | `e2e/akses.spec.ts` (`pengguna1` vs `admin` pada `GET /api/v1/pengguna`) | `PENGGUNA` mengakses `GET /api/v1/pengguna` ditolak `403` dan respons tidak memuat email `@uji.local`; `ADMIN` mengembalikan `200` (kontrol positif agar `403` tidak lulus semu karena endpoint rusak) |

### Alasan Pemilihan Lapisan Pengujian
1. **Unit Test (`lib/skema.ts`, `lib/otorisasi.ts`, `app/shop/actions.ts`)**: Logika validasi Zod, matriks izin RBAC, dan alur percabangan Server Action bersifat murni atau dapat diisolasi dengan `vi.mock`. Menjalankannya di lingkungan `node` tanpa basis data menghasilkan umpan balik dalam hitungan milidetik dan langsung menunjuk fungsi yang bermasalah.
2. **Integration Test (`lib/layanan/komponen.ts`)**: Filter kepemilikan (`where: { id, ...cakupanKomponen(p) }`) dan transaksi penghapusan Prisma harus dibuktikan terhadap PostgreSQL nyata agar perilaku kueri SQL, relasi, dan *constraint* basis data terverifikasi.
3. **End-to-End Test (Playwright)**: Next.js *async Server Component*, *cookie* sesi Better Auth, pengalihan halaman (`redirect`), formulir klien, serta kode status HTTP (`401`, `403`, `404`, `200`) hanya dapat dibuktikan secara utuh pada *build* produksi (`next build && next start`) dengan peramban nyata. Status `401` dipakai untuk permintaan tanpa kredensial sah, `403` untuk pengguna terautentikasi namun tidak berwenang (peran salah), dan `404` untuk objek milik pengguna lain agar keberadaan ID milik akun lain tidak terungkap (anti-enumerasi sesuai RFC 9110).

---

## 2. Konfigurasi dan Data Uji

### Project Vitest dan `fileParallelism: false`
Konfigurasi `vitest.config.mts` memisahkan pengujian ke dalam dua *project* inline:
- **`unit`**: mencakup `{lib,app,components}/**/*.test.{ts,tsx}`, berjalan cepat di lingkungan `node` tanpa menyentuh basis data.
- **`integrasi`**: mencakup `tests/integrasi/**/*.test.ts`, memuat variabel dari `.env.test` melalui `loadEnv(mode, process.cwd(), "")`, menjalankan `setupFiles: ["./tests/setup-integrasi.ts"]`, dan mengatur **`fileParallelism: false`**.

Opsi `fileParallelism: false` wajib diaktifkan pada *project* integrasi karena seluruh berkas uji integrasi berbagi satu basis data PostgreSQL uji (`produk_uji`) dan memanggil `bersihkanDb()` pada `beforeEach`. Jika beberapa berkas uji berjalan paralel, *race condition* antar transaksi penghapusan/penyisipan akan memicu kegagalan acak (*flaky*) seperti `Unique constraint failed on the fields: (email)`.

### Basis Data Uji Terpisah, Penjaga, Fixture, dan Seed Sintetis
- **Basis data terpisah**: Pengujian integrasi dan E2E berjalan eksklusif pada basis data PostgreSQL **`produk_uji`** (terpisah dari basis data pengembangan `shiinalab`), dengan konfigurasi disimpan di `.env.test` (dikecualikan oleh `.gitignore`; templat aman disimpan di `.env.test.example`).
- **Penjaga berlapis (*guard*)**:
  1. `scripts/cek-db-uji.ts` (dijalankan di awal skrip `db:uji`) memeriksa keberadaan `.env.test` dan memastikan nama basis data pada `DATABASE_URL` memuat `_uji` sebelum `prisma migrate reset --force` dieksekusi, tanpa mencetak isi URL.
  2. `tests/setup-integrasi.ts` melakukan `vi.mock("server-only", () => ({}))`, melempar galat bila `process.env.DATABASE_URL` tidak memuat `_uji`, dan memutus koneksi `prisma.$disconnect()` di `afterAll`.
  3. `tests/fixture.ts` kembali memvalidasi `DATABASE_URL.includes("_uji")` di `pastikanDbUji()` sebelum `bersihkanDb()`, `buatAkunUji()`, atau `buatKomponenUji()` dijalankan.
- **Fixture & Seed Sintetis (`tests/fixture.ts` & `prisma/seed-uji.ts`)**: Karena autentikasi menggunakan **Better Auth**, akun sintetis (`pengguna1@uji.local`, `pengguna2@uji.local`, `admin@uji.local`) dibuat melalui `auth.api.signUpEmail` dengan kata sandi dari `process.env.SANDI_UJI`, lalu peran `admin` diubah melalui `prisma.user.update`. Seed juga menyisipkan dua komponen ber-ID tetap: `9001` (`AMD Ryzen 7 9800X3D Uji`, milik `pengguna1`) dan `9002` (`RTX 5090 Rahasia Pengguna 2`, milik `pengguna2`), sehingga uji IDOR tidak bergantung pada urutan *autoincrement*. Tidak ada data pribadi atau akun nyata yang digunakan.

### Konfigurasi Playwright (`playwright.config.ts`)
- **`setup` project & `storageState`**: `e2e/auth.setup.ts` melakukan login sekali per akun melalui halaman `/masuk` dan menyimpan *cookie* sesi ke `playwright/.auth/<akun>.json` (folder ini masuk `.gitignore`). Proyek `chromium` bergantung pada `setup` (`dependencies: ["setup"]`), dan tiap blok `test.describe` memilih peran via `test.use({ storageState })` (atau `{ cookies: [], origins: [] }` untuk skenario tanpa login).
- **`webServer`**: Menjalankan `npm run build && npx next start -p 3100` (port terpisah dari server pengembangan `3000`, `timeout: 180_000`, `reuseExistingServer: !process.env.CI`). Karena `config({ path: ".env.test" })` dimuat di awal `playwright.config.ts`, Next.js tidak menimpa variabel lingkungan yang sudah ada sehingga *build* dan server uji otomatis terhubung ke `produk_uji`.
- **Stabilitas & CI**: `workers: 1`, `fullyParallel: false`, `forbidOnly: !!process.env.CI`, `retries: process.env.CI ? 2 : 0`, `trace: "on-first-retry"`, serta reporter `list` dan `html` (`open: "never"`).

---

## 3. Hasil Vitest

### Keluaran `npm run test:unit` (3 berkas, 33 uji lulus)
```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓  unit  lib/otorisasi.test.ts (10 tests) 8ms
 ✓  unit  lib/skema.test.ts (15 tests) 20ms
 ✓  unit  app/shop/actions.test.ts (8 tests) 36ms

 Test Files  3 passed (3)
      Tests  33 passed (33)
```

### Keluaran `npm run test:integrasi` (1 berkas, 6 uji lulus)
```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓  integrasi  tests/integrasi/dal-komponen.test.ts (6 tests) 1491ms
   ✓ DAL komponen dengan basis data uji (6)
     ✓ daftarKomponenMilik hanya mengembalikan komponen milik pemanggil 466ms
     ✓ komponen milik pengguna lain menghasilkan null
     ✓ menghapus komponen milik pengguna lain tidak menghapus apa pun
     ✓ buatKomponenMilik menetapkan pemilikId dari pengguna pemanggil
     ✓ hapusKomponenMilik menghapus komponen milik sendiri beserta ulasannya
     ✓ cariKomponen menemukan komponen tersedia berdasarkan kata kunci

 Test Files  1 passed (1)
      Tests  6 passed (6)
```

### Bukti Uji Merah 1 (Unit Test Server Action — Kontrol Kepemilikan Dirusak)
Sumber `id` pemilik pada `app/shop/actions.ts` diubah sementara dari `pengguna` (sesi) menjadi `{ ...pengguna, id: String(formData.get("pemilikId")) }`, lalu dijalankan `npm run test:unit`:

```text
 ❯  unit  app/shop/actions.test.ts (2 tests | 1 failed) 96ms
   ❯ simpanKomponen (2)
     ✓ tanpa sesi: ditolak dan DAL tidak dipanggil 59ms
     × pemilik diambil dari sesi, bukan dari formulir 32ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL   unit  app/shop/actions.test.ts > simpanKomponen > pemilik diambil dari sesi, bukan dari formulir
AssertionError: expected "vi.fn()" to be called with arguments: [ { id: 'u-1', …(3) }, …(1) ]

Received:

  1st vi.fn() call:

@@ -1,9 +1,9 @@
  [
    {
      "email": "pengguna1@uji.local",
-     "id": "u-1",
+     "id": "u-2",
      "name": "Pengguna Satu",
      "peran": "PENGGUNA",
    },
    {
      "deskripsi": "Kartu grafis generasi terbaru untuk pengujian unit aksi.",

 ❯ app/shop/actions.test.ts:67:31

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 15 passed (16)
```

Setelah kode dikembalikan ke `buatKomponenMilik(pengguna, ...)`, seluruh uji unit kembali hijau.

### Bukti Uji Merah 2 (Integration Test DAL — Filter `pemilikId` Dirusak)
Filter `...cakupanKomponen(p)` pada `ambilKomponenMilik` di `lib/layanan/komponen.ts` dihapus sementara menjadi `where: { id }`, lalu dijalankan `npm run test:integrasi`:

```text
 ❯  integrasi  tests/integrasi/dal-komponen.test.ts (3 tests | 1 failed) 1094ms
   ❯ DAL komponen dengan basis data uji (3)
     ✓ daftarKomponenMilik hanya mengembalikan komponen milik pemanggil 576ms
     × komponen milik pengguna lain menghasilkan null 253ms
     ✓ menghapus komponen milik pengguna lain tidak menghapus apa pun 260ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL   integrasi  tests/integrasi/dal-komponen.test.ts > DAL komponen dengan basis data uji > komponen milik pengguna lain menghasilkan null
AssertionError: expected { id: 10, …(8) } to be null

- Expected:
null

+ Received:
{
  "deskripsi": "Data sintetis untuk pengujian otomatis Modul 12.",
  "dibuatPada": 2026-12-26T18:14:55.166Z,
  "gambar": null,
  "harga": 5250000,
  "id": 10,
  "kategori": "Memory",
  "nama": "Komponen Rahasia B",
  "pemilikId": "OdpgKMvBgshlwZohTYeaDVlcN7p6AA2U",
  "tersedia": true,
}

 ❯ tests/integrasi/dal-komponen.test.ts:32:52

 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
```

Setelah filter `...cakupanKomponen(p)` dikembalikan, seluruh uji integrasi kembali hijau.

---

## 4. Hasil Playwright

### Keluaran Asli `npx playwright test` (9/9 lulus dalam 24.5s)
```text
Running 9 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:10:3 › masuk sebagai pengguna1 (2.3s)
  ok 2 [setup] › e2e\auth.setup.ts:10:3 › masuk sebagai pengguna2 (930ms)
  ok 3 [setup] › e2e\auth.setup.ts:10:3 › masuk sebagai admin (1.2s)
  ok 4 [chromium] › e2e\akses.spec.ts:6:3 › tanpa login › halaman tambah komponen dialihkan ke /masuk (326ms)
  ok 5 [chromium] › e2e\akses.spec.ts:11:3 › tanpa login › POST /api/v1/komponen ditolak 401 (139ms)
  ok 6 [chromium] › e2e\akses.spec.ts:33:3 › sebagai pengguna1 › peran salah: GET /api/v1/pengguna ditolak 403 tanpa email (99ms)
[WebServer] {"waktu":"2026-12-26T18:17:58.054Z","jenis":"akses_ditolak","userId":"ZPaleFCBu44yY6NLsCKBhwJYc6iz4TFE","itemId":9002,"rute":"PATCH /api/v1/komponen/[id]"}
  ok 7 [chromium] › e2e\akses.spec.ts:39:3 › sebagai pengguna1 › objek milik pengguna2: PATCH /api/v1/komponen/9002 menghasilkan 404 tanpa data (93ms)
  ok 8 [chromium] › e2e\akses.spec.ts:53:3 › sebagai admin (kontrol positif) › daftar pengguna dapat dibaca oleh admin (91ms)
  ok 9 [chromium] › e2e\komponen.spec.ts:5:1 › pengguna menambah komponen dan melihatnya di katalog (1.1s)

  9 passed (24.5s)
```

### Tabel Skenario Akses Tidak Sah dan Kontrol Positif

| Permintaan | Akun | Status Diharapkan | Status Aktual | Asersi Tambahan |
| :--- | :--- | :--- | :--- | :--- |
| `GET /shop/tambah` | Tanpa login (`storageState` kosong) | Dialihkan ke `/masuk` | Dialihkan ke `/masuk` | URL akhir cocok `/\/masuk/` |
| `POST /api/v1/komponen` | Tanpa login (`storageState` kosong) | `401` | `401` | Komponen baru tidak muncul saat `GET /api/v1/komponen?q=...` |
| `GET /api/v1/pengguna` | `pengguna1` (`PENGGUNA`) | `403` | `403` | Isi respons tidak memuat `@uji.local` |
| `PATCH /api/v1/komponen/9002` | `pengguna1` (objek milik `pengguna2`) | `404` | `404` | Isi respons tidak memuat `"RTX 5090 Rahasia Pengguna 2"` & tercatat log JSON `akses_ditolak` |
| `GET /api/v1/pengguna` | `admin` (`ADMIN` — kontrol positif) | `200` | `200` | Daftar pengguna memuat `admin@uji.local` |

*(Catatan penyesuaian produk: `GET /api/v1/komponen/[id]` pada ShiinaLab PC Builder sengaja bersifat publik sebagai detail katalog komponen, sehingga skenario IDOR lintas pemilik diuji pada endpoint mutasi `PATCH /api/v1/komponen/9002` yang menerapkan filter kepemilikan.)*

### Tangkapan Layar Laporan HTML Playwright

![Laporan HTML Playwright — 9 Passed, 0 Failed](../bukti/playwright-report-modul-12.png)

---

## 5. Cakupan Kode dan Audit Dependensi

### Ringkasan Laporan Cakupan (`npm run test:cakupan`)
Pengujian cakupan dijalankan menggunakan `@vitest/coverage-v8` dengan ambang `lines: 70` dan `branches: 60` pada modul inti Modul 12 (`lib/skema.ts`, `lib/otorisasi.ts`, `lib/layanan/komponen.ts`, `app/shop/actions.ts`):

```text
 Test Files  4 passed (4)
      Tests  39 passed (39)

 % Coverage report from v8
---------------|---------|----------|---------|---------|-------------------
File           | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
---------------|---------|----------|---------|---------|-------------------
All files      |   85.85 |    67.12 |   94.73 |   85.26 |
 app/shop      |   85.71 |    58.62 |     100 |   85.71 |
  actions.ts   |   85.71 |    58.62 |     100 |   85.71 | 24,76-84,118,156
 lib           |     100 |      100 |     100 |     100 |
  otorisasi.ts |     100 |      100 |     100 |     100 |
  skema.ts     |     100 |      100 |     100 |     100 |
 lib/layanan   |      65 |      100 |   85.71 |   63.15 |
  komponen.ts  |      65 |      100 |   85.71 |   63.15 | 8-37
---------------|---------|----------|---------|---------|-------------------
```

Seluruh ambang terpenuhi: **Lines `85.26%` (≥ 70%)** dan **Branches `67.12%` (≥ 60%)**.

**Analisis baris yang belum tercakup:**
- `app/shop/actions.ts` (baris `24`, `76–84`, `118`, `156`):
  - Baris `24`: cabang `if (!boleh(pengguna, "komponen:buat"))` — saat ini kedua peran (`PENGGUNA` dan `ADMIN`) memiliki izin `komponen:buat`, sehingga cabang ini merupakan *defensive guard* apabila peran baru tanpa izin ditambahkan.
  - Baris `76–84`: blok `catch` pada `simpanKomponen` untuk galat duplikasi `P2002` dan kegagalan koneksi DB tak terduga.
  - Baris `118` & `156`: cabang validasi gagal pada `ubahKomponen` dan pengalihan ketika `hapusKomponenMilik` mengembalikan `false` pada `hapusKomponen`.
- `lib/layanan/komponen.ts` (baris `8–37`): fungsi `daftarKomponenPublik()` menggunakan direktif `"use cache"`, `cacheLife("hours")`, dan `cacheTag("komponen")` milik runtime Next.js sehingga tidak dapat dieksekusi langsung di Vitest tanpa runtime App Router; alur publik katalognya dibuktikan di E2E Playwright (`e2e/komponen.spec.ts` pada `/shop`).

### Keluaran `npm audit` dan Tindak Lanjut
Perintah:
```bash
npm audit --omit=dev --audit-level=high > docs/bukti/audit-modul-12.txt
```
- **Kode keluar**: `1`
- **Ringkasan temuan** (lengkap tersimpan di `docs/bukti/audit-modul-12.txt`): **5 kerentanan (4 high, 1 critical)**:
  1. `effect <=3.22.0` (`high`, ReDoS) & `mysql2 <=3.24.6` (`high`, SQL injection pada mode MySQL tertentu) — keduanya merupakan dependensi transitif dari `@prisma/config` / `prisma@7.10.1`. Perbaikan otomatis membutuhkan `npm audit fix --force` yang menaikkan mayor ke `prisma@8.0.1` (*breaking change*).
  2. `next 16.0.0 - 16.4.4` (`critical`, 10 advisory pada `next@16.4.0`). Perbaikan membutuhkan `next@16.5.3` di luar versi ter-pin (`"16.4.0"`).
- **Tindak lanjut & mitigasi** (juga didokumentasikan pada `docs/keamanan.md` Bagian 6):
  - `npm audit fix --force` **tidak** dijalankan demi mencegah *breaking change* mayor di tengah praktikum.
  - Untuk `mysql2` & `effect`: produk **tidak memakai MySQL** (hanya PostgreSQL melalui `@prisma/adapter-pg`), dan `effect` hanya dijalankan oleh CLI konfigurasi Prisma saat build/migrasi, bukan pada *runtime request* publik.
  - Untuk `next@16.4.0`: dijadwalkan pembaruan terverifikasi ke `16.5.3` (bersama `eslint-config-next`) pada cabang terpisah disertai pengujian penuh fitur `use cache` dan `next build`.

### Konfigurasi Dependabot (`.github/dependabot.yml`)
```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

---

## 6. Kendala dan Penyelesaian

1. **Konflik binary `dotenv` v18 dengan `dotenv-cli`**: Karena `dotenv@^18.0.9` terpasang di `dependencies` dan menyediakan binary `dotenv` sendiri (`dotenv run ...`), perintah `dotenv -e .env.test -- ...` menolak flag `-e`. **Penyelesaian**: menggunakan binary eksplisit `dotenv-cli -e .env.test -- ...` pada skrip `db:uji` di `package.json`.
2. **Paket `server-only` gagal saat dijalankan di `tsx` dan Vitest**: `lib/prisma.ts`, `lib/dal.ts`, dan `lib/layanan/komponen.ts` mengimpor `"server-only"` yang melempar galat di luar lingkungan React Server Component. **Penyelesaian**: tanpa menghapus `"server-only"` dari kode produk, pada Vitest ditambahkan `vi.mock("server-only", () => ({}))` di `tests/setup-integrasi.ts` dan `app/shop/actions.test.ts`, sedangkan pada `prisma/seed-uji.ts` dijalankan dengan `tsx --conditions=react-server` (memanfaatkan *export condition* `"react-server": "./empty.js"` resmi dari paket `server-only`).
3. **Prisma 7 menolak `migrate reset --force` saat dijalankan oleh agen AI**: Prisma mendeteksi eksekusi agen AI dan menghentikan proses demi keamanan. **Penyelesaian**: sesuai aturan, penolakan tidak diakali; perintah `npm run db:uji` dijalankan langsung secara manual oleh mahasiswa pada terminal lokal terhadap basis data `produk_uji`.
4. **Hoisting `vi.mock` dan perilaku `redirect()` di unit test**: Variabel `prismaMock` sempat memicu `ReferenceError` sebelum inisialisasi karena `vi.mock` diangkat (*hoisted*) ke atas berkas, dan mock `redirect` yang tidak melempar galat membuat kode setelah `if (!pengguna) redirect("/masuk")` tetap lanjut berjalan. **Penyelesaian**: membungkus `prismaMock` dengan `vi.hoisted(...)` dan membuat mock `redirect` melempar `Error("NEXT_REDIRECT:...")` seperti perilaku asli Next.js, lalu memverifikasinya dengan `await expect(...).rejects.toThrow(...)`.
5. **Peringatan keamanan Next.js saat `next build` pertama**: Pada eksekusi `npx playwright test` pertama, `next build` berhenti sekali dengan `SecurityFatalError` sebagai pengingat pembaruan keamanan Next.js `16.4.0`. **Penyelesaian**: menjalankan ulang `npx playwright test` melanjutkan *build* normal dan seluruh 9 uji E2E lulus.
6. **Galat ESLint `react-hooks/preserve-manual-memoization` di `app/components/BuilderWorkspace.tsx:203`**: Terdapat 1 galat lint lama pada *manual memoization* `useMemo` di komponen builder yang menghalangi `npm run lint`. **Penyelesaian**: mengekstrak logika pembuatan peta produk ke fungsi murni `buildSelectedProducts(selectedIds, allProducts)` agar React Compiler dapat mempertahankan memoisasi dan `npm run lint` lolos dengan kode keluar `0`.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan**: Antigravity (asisten pengodean AI di IDE).
- **Perintah utama**: Memeriksa struktur repo `shiinalab-pcbuilder`, memetakan entitas `Item` di modul ke `Komponen` di produk, menyiapkan konfigurasi Vitest 2 *project* dan Playwright, menulis *unit test*, *integration test* DAL, *fixture/seed* Better Auth, *E2E test* termasuk 4 skenario negatif + 1 kontrol positif, audit dependensi, serta menyusun draf dokumen teknis.
- **Bagian yang dibuat/dibantu AI**: `vitest.config.mts`, `playwright.config.ts`, `scripts/cek-db-uji.ts`, `.env.test.example`, `lib/skema.test.ts`, `lib/otorisasi.test.ts`, `app/shop/actions.test.ts`, `tests/setup-integrasi.ts`, `tests/fixture.ts`, `tests/integrasi/dal-komponen.test.ts`, `prisma/seed-uji.ts`, `e2e/auth.setup.ts`, `e2e/komponen.spec.ts`, `e2e/akses.spec.ts`, `.github/dependabot.yml`, pembaruan `lib/skema.ts` (`z.strictObject`), `lib/layanan/komponen.ts` (`ambilKomponenMilik`), `docs/keamanan.md`, dan `docs/praktikum/modul-12.md`.
- **Cara verifikasi**:
  1. **Merusak kontrol secara sengaja (Uji merah 1 & 2)**: memverifikasi bahwa uji unit benar-benar gagal saat `pemilikId` diambil dari `formData`, dan uji integrasi benar-benar gagal saat filter `cakupanKomponen(p)` dihapus dari `ambilKomponenMilik`, lalu mengembalikan kode hingga hijau kembali.
  2. **Eksekusi mandiri basis data uji**: menjalankan `npm run db:uji` secara manual di terminal lokal terhadap `produk_uji`.
  3. **Verifikasi seluruh lapisan & laporan visual**: memeriksa keluaran asli `npm run test:unit`, `npm run test:integrasi`, `npm run test:cakupan`, `npx playwright test`, membuka dan mengambil tangkapan layar laporan HTML via `npx playwright show-report`, serta memverifikasi `docs/bukti/audit-modul-12.txt` dan `git status` agar tidak ada rahasia (`.env.test`, `playwright/.auth/`) yang ikut terlacak.
