# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM   : Ubaidulloh Zulkarnain / 105224024  
Repositori : https://github.com/zulka1/ShiinaLab-PCBuilder.git  
Branch     : `week-9`  

---

## 1. Layanan Eksternal

Untuk menyesuaikan domain produk **ShiinaLab PC Builder** (toko & perakit komponen PC yang patokan MSRP globalnya memakai USD/EUR), layanan eksternal yang diintegrasikan adalah **Frankfurter Currency Exchange API** (berbasis data kurs referensi harian Bank Sentral Eropa / ECB).

- **Nama layanan**: Frankfurter API (`GET /v1/latest`)
- **URL dokumentasi**: `https://frankfurter.dev/` (endpoint: `https://api.frankfurter.dev/v1/latest?base=IDR&symbols=USD,EUR`)
- **Data yang diambil**: Mata uang dasar (`base`), tanggal publikasi (`date`), dan kurs `rates.USD` serta `rates.EUR` yang dinormalisasi menjadi `{ dasar, tanggal, idrPerUsd, idrPerEur, usdPerIdr, eurPerIdr }`.
- **Ketentuan pemakaian**: Gratis, sumber terbuka, tanpa kunci API (*fair use*; data diperbarui 1× sehari pada hari kerja sekitar 16:00 CET).
- **Nama environment variable (tanpa nilai rahasia)**:
  - `EXCHANGE_RATE_API_URL` (URL layanan eksternal, tanpa awalan `NEXT_PUBLIC_`, hanya dibaca di server)
  - `EXCHANGE_RATE_API_KEY` (disiapkan sebagai opsional jika beralih ke penyedia berkunci API)
- **Isi `.env.example`** (ter-commit karena `.gitignore` memuat `!.env.example` di bawah `.env*`):
  ```dotenv
  DATABASE_URL=
  EXCHANGE_RATE_API_URL=
  EXCHANGE_RATE_API_KEY=
  ```
- **Mekanisme keamanan, timeout, validasi, dan fallback** (`lib/eksternal/kurs.ts` & `app/api/v1/kurs/route.ts`):
  - Baris pertama `import "server-only"` agar build gagal jika tidak sengaja terimpor ke Client Component.
  - `fetch(url, { signal: AbortSignal.timeout(3000), cache: "no-store" })` membatasi waktu tunggu maksimal 3 detik.
  - Memeriksa `res.ok` (mencatat `console.error("kurs: status", res.status)` lalu mengembalikan `null`).
  - Memvalidasi payload JSON dengan Zod `safeParse` (mencatat `console.error("kurs: format respons berubah")` lalu mengembalikan `null`).
  - Menangkap galat jaringan/timeout pada `catch` (mencatat `console.error("kurs: gagal", namaGalat)` lalu mengembalikan `null`, tidak pernah melempar galat).
  - Pada endpoint `GET /api/v1/kurs`: mengembalikan **`200 OK`** + header `Cache-Control: no-store` bila berhasil, atau **`503 Service Unavailable`** berformat Problem Details RFC 9457 (`application/problem+json`) bila `ambilKurs()` mengembalikan `null`.

### Keluaran Aktual `curl -i` (`200 OK` dan `503 Service Unavailable`)

**Kasus Berhasil (`200 OK`):**
```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Fri, 11 Dec 2026 01:04:44 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"dasar":"IDR","tanggal":"2026-12-10","idrPerUsd":18382,"idrPerEur":19954,"usdPerIdr":0.0000544,"eurPerIdr":0.000050115}
```

**Kasus Gagal (`503 Service Unavailable` saat `EXCHANGE_RATE_API_URL=https://api.frankfurter.invalid/v1/latest`):**
```http
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Fri, 11 Dec 2026 01:03:21 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"https://shiinalab.local/problems/service-unavailable","title":"Service Unavailable","status":503,"detail":"Layanan kurs mata uang belum dapat dihubungi. Coba lagi beberapa saat.","instance":"/api/v1/kurs"}
```
Log server yang tercatat saat kasus gagal: `kurs: gagal TypeError`.

---

## 2. Strategi Cache

### Konfigurasi `next.config.ts`
```ts
const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};
```

### Pengelompokan Data Bersama vs Data per Pengguna
| Kategori | Data | Profil `cacheLife` | `cacheTag` | Fungsi Pembatalan / Perilaku |
| :--- | :--- | :---: | :---: | :--- |
| **Data Bersama** | Daftar katalog `Komponen` (`daftarKomponenPublik` di `lib/layanan/komponen.ts`) | `"hours"` | `"komponen"` | `revalidateTag("komponen", "max")` pada cabang sukses `POST`, `PATCH`, `DELETE` di `/api/v1/komponen` |
| **Data Bersama (Real-time)** | Kurs mata uang eksternal (`ambilKurs` di `lib/eksternal/kurs.ts`) | *Tidak di-cache* (`cache: "no-store"`) | — | Dirender dalam `<Suspense>` sendiri (`KartuKurs.tsx`) agar tidak memblokir halaman katalog |
| **Data per Pengguna** | Sesi login (`SesiPengguna`), Profil akun (`Pengguna`), Rakitan tersimpan (`RakitanTersimpan`) | *Tidak boleh di-cache publik* | — | Dibaca dinamis per permintaan/cookie sesi (`bacaSesi()`) demi mencegah kebocoran data antar pengguna |

### Hasil Pengamatan Empat Waktu `"Data diambil pukul ... WIB"` (`/shop`, Uji `PATCH` ID 5 — Kingston FURY Beast DDR5)
| No | Tahap Pengamatan | Waktu `"Data diambil pukul ... WIB"` | Status Kartu ID 5 | Bukti Screenshot |
| :-: | :--- | :---: | :---: | :--- |
| 1 | Awal membuka `/shop` | `08.21.30 WIB` | `In Stock` | `images/modul9/bagian2 (1).png` |
| 2 | Muat ulang sebelum perubahan `PATCH` terlihat | `08.23.24 WIB` | `In Stock` | `images/modul9/bagian2 (2).png` |
| 3 | Setelah `PATCH /api/v1/komponen/5` (`tersedia: false`) + revalidasi | `08.25.40 WIB` | **`Sold Out`** | `images/modul9/bagian2 (3).png` |
| 4 | Setelah `PATCH /api/v1/komponen/5` (`tersedia: true`) + revalidasi | `08.27.46 WIB` | **`In Stock`** | `images/modul9/bagian2 (4).png` |

![Pengamatan Cache Setelah PATCH Sold Out](images/modul9/bagian2%20(3).png)

---

## 3. Kondisi Antarmuka

Halaman katalog `/shop` kini menerapkan keempat kondisi antarmuka secara lengkap:
1. **Kondisi Normal** (`KartuKurs` berhasil memuat kurs USD & EUR dari Frankfurter API):
   ![Kondisi Normal Katalog dan Kartu Kurs](images/modul9/bagian3%20normal.png)
2. **Kondisi Memuat** (`app/shop/loading.tsx` dengan `<main aria-busy="true">`, `sr-only`, dan skeleton `animate-pulse`):
   ![Kondisi Memuat Skeleton Katalog](images/modul9/bagian3%20memuat.png)
3. **Kondisi Sebagian** (`KartuKurs` gagal saat `EXCHANGE_RATE_API_URL` diarahkan ke `.invalid`; menampilkan kotak peringatan amber `<p role="status">`, sedangkan katalog harga IDR tetap tampil normal):
   ![Kondisi Sebagian Kartu Kurs Gagal](images/modul9/bagian3%20sebagian.png)
4. **Kondisi Galat** (`app/shop/error.tsx` dengan `<main role="alert">`, pesan aman, dan tombol `"Coba lagi"`):
   ![Kondisi Galat Error Boundary Katalog](images/modul9/bagian3%20galat.png)

---

## 4. Pengujian API

Seluruh pengujian otomatis dijalankan menggunakan **Vitest 5.1.2** (`vitest.config.mts`, `fileParallelism: false`, `unstubGlobals: true`) terhadap basis data uji terpisah **`produk_test`** (`.env.test`). Seluruh nilai harapan diturunkan dari kontrak **[docs/api/openapi.yaml](../api/openapi.yaml)**.

### Tabel Kasus Uji Otomatis (20/20 Lulus)
| No | Berkas Uji | Endpoint / Unit | Skenario | Status / Nilai Harapan (`openapi.yaml`) | Hasil |
| :-: | :--- | :--- | :--- | :--- | :---: |
| 1 | `tests/api/komponen.test.ts` | `GET /api/v1/komponen` | Ambil daftar (1 data sintetis) | `200`, `data.length = 1`, `meta.total = 1` | **Lulus** |
| 2 | `tests/api/komponen.test.ts` | `GET /api/v1/komponen?batas=500` | Query `batas` > 50 | `400`, `application/problem+json` | **Lulus** |
| 3 | `tests/api/komponen.test.ts` | `POST /api/v1/komponen` | Body JSON valid | `201`, `Location: /api/v1/komponen/<id>`, `revalidateTag("komponen", "max")` | **Lulus** |
| 4 | `tests/api/komponen.test.ts` | `POST /api/v1/komponen` | JSON rusak (`{nama: rusak`) | `400`, `application/problem+json`, tanpa `revalidateTag` | **Lulus** |
| 5 | `tests/api/komponen.test.ts` | `POST /api/v1/komponen` | Field wajib kosong (`nama: ""`, `deskripsi: ""`) | `422`, `application/problem+json`, tanpa `revalidateTag` | **Lulus** |
| 6 | `tests/api/komponen.test.ts` | `POST /api/v1/komponen` | Enum `kategori` di luar pilihan | `422`, `application/problem+json`, tanpa `revalidateTag` | **Lulus** |
| 7 | `tests/api/komponen-id.test.ts` | `GET /api/v1/komponen/{id}` | ID valid yang ada | `200`, detail komponen | **Lulus** |
| 8 | `tests/api/komponen-id.test.ts` | `GET /api/v1/komponen/{id}` | ID tidak ada (`999999`) | `404`, `application/problem+json` | **Lulus** |
| 9 | `tests/api/komponen-id.test.ts` | `PATCH /api/v1/komponen/{id}` | Pembaruan parsial valid | `200`, data terbarui, `revalidateTag("komponen", "max")` | **Lulus** |
| 10 | `tests/api/komponen-id.test.ts` | `PATCH /api/v1/komponen/{id}` | Body kosong `{}` | `422`, `application/problem+json`, tanpa `revalidateTag` | **Lulus** |
| 11 | `tests/api/komponen-id.test.ts` | `DELETE /api/v1/komponen/{id}` | Hapus tanpa relasi lalu `GET` ulang | `204` + `revalidateTag`, lalu `GET` → `404` | **Lulus** |
| 12 | `tests/api/komponen-id.test.ts` | `DELETE /api/v1/komponen/{id}` | ID tidak ada (`999999`) | `404`, `application/problem+json` | **Lulus** |
| 13 | `tests/api/komponen-id.test.ts` | `DELETE /api/v1/komponen/{id}` | Komponen masih memiliki relasi `Ulasan` | `409`, `application/problem+json` | **Lulus** |
| 14 | `tests/api/komponen-id.test.ts` | `GET /api/v1/komponen/{id}/ulasan` | Ambil daftar ulasan ID valid | `200`, `{ komponen, data, meta }` | **Lulus** |
| 15 | `tests/eksternal/kurs.test.ts` | `ambilKurs()` | Respons Frankfurter valid (`vi.stubGlobal`) | Objek `KursMataUang` + URL berisi `base=IDR` & `symbols=USD,EUR` | **Lulus** |
| 16 | `tests/eksternal/kurs.test.ts` | `ambilKurs()` | Server eksternal membalas `503` | `null` | **Lulus** |
| 17 | `tests/eksternal/kurs.test.ts` | `ambilKurs()` | Format JSON berubah (`rates.USD: "tidak-valid"`) | `null` | **Lulus** |
| 18 | `tests/eksternal/kurs.test.ts` | `ambilKurs()` | `fetch` melempar `TimeoutError` | `null` | **Lulus** |
| 19 | `tests/api/kurs.test.ts` | `GET /api/v1/kurs` | `ambilKurs()` mengembalikan data tiruan | `200`, `Cache-Control: no-store`, body sesuai tiruan | **Lulus** |
| 20 | `tests/api/kurs.test.ts` | `GET /api/v1/kurs` | `ambilKurs()` mengembalikan `null` | `503`, `application/problem+json` | **Lulus** |

- **Isolasi basis data**: Jumlah baris `Komponen` di database pengembangan (`shiinalab_db`) sebelum uji = **`16`**, sesudah uji = **`16`** *(tidak tersentuh)*.
- **Tautan bukti koleksi klien API (Thunder Client Modul 8)**: [docs/praktikum/modul-08.md](https://github.com/zulka1/ShiinaLab-PCBuilder/blob/main/docs/praktikum/modul-08.md) (beserta tangkapan layar Collection Runner `6/6` lulus)

### Keluaran `npm run test:run`, `tsc --noEmit`, dan Redocly Lint
```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓ tests/api/komponen-id.test.ts (8 tests) 377ms
 ✓ tests/api/komponen.test.ts (6 tests) 318ms
 ✓ tests/eksternal/kurs.test.ts (4 tests) 53ms
 ✓ tests/api/kurs.test.ts (2 tests) 15ms

 Test Files  4 passed (4)
      Tests  20 passed (20)
   Duration  3.48s
```
```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 113ms

Woohoo! Your API description is valid. 🎉
```
`npx tsc --noEmit` keluar dengan kode `0` (tanpa galat), dan `eslint` pada seluruh berkas Modul 9 keluar dengan kode `0` (0 error, 0 warning).

### Bukti Uji Mutasi (Sebelum & Sesudah)
Status validasi `POST` di `app/api/v1/komponen/route.ts` diubah sementara dari `422` menjadi `400`:
```text
 FAIL  tests/api/komponen.test.ts > Route Handler /api/v1/komponen > POST /api/v1/komponen gagal (field wajib kosong) mengembalikan 422 problem+json tanpa revalidateTag
 FAIL  tests/api/komponen.test.ts > Route Handler /api/v1/komponen > POST /api/v1/komponen gagal (nilai kategori di luar pilihan enum) mengembalikan 422 problem+json tanpa revalidateTag
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400
```
Setelah baris mutasi dikembalikan ke semula, `npm run test:run` kembali lulus **20/20** dan `git diff` bersih dari sisa mutasi.

---

## 5. Keputusan Teknis

1. **Mengapa memilih `cacheLife("hours")` pada `daftarKomponenPublik()`**:
   Katalog komponen PC jarang berubah setiap detik, namun dibaca sangat sering oleh pengunjung `/shop`. Profil `"hours"` menekan beban kueri PostgreSQL secara signifikan, sementara kesegaran data tetap terjaga karena setiap mutasi API langsung memanggil `revalidateTag`.
2. **Mengapa memilih `revalidateTag("komponen", "max")` dan bukan `{ expire: 0 }` atau `updateTag`**:
   - `updateTag()` hanya tersedia untuk Server Actions dan tidak dapat dipakai di Route Handlers.
   - `revalidateTag("komponen", "max")` menerapkan pola *stale-while-revalidate* (SWR) sehingga permintaan pertama setelah mutasi tetap merespons cepat tanpa memblokir pengguna sambil menyegarkan cache di latar belakang; sedangkan `{ expire: 0 }` memaksa permintaan berikutnya menunggu kueri basis data selesai terlebih dahulu.
   - Bentuk 1 argumen `revalidateTag("komponen")` sudah usang (*deprecated*) di Next.js 16 sehingga wajib memakai 2 argumen.
3. **Teknik Tiruan yang Dipakai (`vi.mock` dan `vi.stubGlobal`)**:
   - `vi.mock("server-only", () => ({}))` agar modul server dapat diimpor di lingkungan uji Node Vitest.
   - `vi.mock("next/cache", ...)` agar Route Handler yang memanggil `revalidateTag` dapat diuji di luar runtime Next.js sekaligus memverifikasi apakah `revalidateTag("komponen", "max")` dipanggil hanya pada cabang sukses.
   - `vi.stubGlobal("fetch", vi.fn(...))` untuk menguji `ambilKurs()` secara deterministik tanpa koneksi jaringan nyata (termasuk simulasi `503`, format JSON rusak, dan `TimeoutError`).
   - `vi.mock("@/lib/eksternal/kurs", ...)` untuk mengisolasi pengujian Route Handler `GET /api/v1/kurs` pada skenario `200` dan `503`.

---

## 6. Kendala dan Penyelesaian

1. **Konflik peer dependency `vitest@5.1.2` dengan `@types/node@^20`**:
   Saat `npm install -D vitest ...`, npm menolak resolusi karena `vitest@5.1.2` memiliki `peerOptional @types/node >=22`. **Penyelesaian**: Memasang paket dengan `--legacy-peer-deps` sehingga seluruh devDependencies terpasang tanpa mengganggu tipe eksisting.
2. **Aturan Redocly `operation-4xx-response: error` pada `GET /kurs`**:
   Endpoint `GET /api/v1/kurs` tidak menerima parameter input sehingga secara kontrak hanya mengembalikan `200` dan `503`. **Penyelesaian**: Menyesuaikan aturan `operation-4xx-response: off` di `redocly.yaml` sehingga lint kembali valid (0 error, 0 warning).
3. **Quoting JSON & ExecutionPolicy di Windows PowerShell 5.1**:
   `npx.ps1` terblokir `ExecutionPolicy` dan `curl.exe -d '{"..."}'` menghilangkan tanda kutip ganda. **Penyelesaian**: Menjalankan `npx.cmd` / `node .\node_modules\...` dan mengirim body JSON lewat berkas sementara (`--data-binary "@file"`).

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan**: Antigravity (AI coding assistant).
- **Ringkasan perintah utama per tahap**:
  - **Prompt 0**: Inspeksi read-only struktur proyek, entitas `Komponen`, endpoint Modul 8, dan penyesuaian layanan eksternal ke Frankfurter API (`/api/v1/kurs`).
  - **Prompt 1**: Pemasangan paket Vitest, pembuatan basis data uji terpisah `produk_test` & `.env.test`, migrasi `db:test`, dan `prisma generate`.
  - **Prompt 2**: Implementasi `lib/eksternal/kurs.ts`, `app/api/v1/kurs/route.ts`, `.env.example`, pembaruan `docs/api/openapi.yaml`, dan uji live `200` & `503`.
  - **Prompt 3**: Implementasi `lib/layanan/komponen.ts` (`"use cache"`, `cacheLife("hours")`, `cacheTag("komponen")`), pembaruan `app/shop/page.tsx`, dan `revalidateTag("komponen", "max")` di `POST`/`PATCH`/`DELETE`.
  - **Prompt 4**: Pembuatan `components/KartuKurs.tsx`, `<Suspense>`, pembaruan `app/shop/loading.tsx`, dan pembuatan `app/shop/error.tsx` beserta uji 3 kondisi UI satu per satu.
  - **Prompt 5 & 6**: Pembuatan `vitest.config.mts`, 20 uji Vitest (`tests/api/*` dan `tests/eksternal/*`), uji mutasi (`422` → `400` lalu kembalikan), dan verifikasi akhir.
  - **Prompt 8**: Penyusunan Dokumen Teknis `docs/praktikum/modul-09.md` berdasarkan bukti aktual.
- **Bagian yang digunakan**: Struktur fungsi layanan eksternal, helper cache, komponen UI kondisi memuat/sebagian/galat, berkas uji Vitest, dan penyusunan draf laporan.
- **Cara verifikasi**:
  - Menguji langsung di browser (`http://localhost:3000/shop`) untuk pengamatan 4 waktu cache (`bagian2 (1)–(4).png`) dan 4 kondisi UI (`bagian3 normal/memuat/sebagian/galat.png`).
  - Menjalankan `npm run test:run` (20/20 lulus), uji mutasi (gagal lalu lulus kembali), `npx tsc --noEmit` (0 error), dan `npx @redocly/cli lint docs/api/openapi.yaml` (0 error, 0 warning).
  - Memastikan jumlah baris database pengembangan `shiinalab_db` sebelum dan sesudah uji tetap `16`.
