# Checkpoint Prototipe 3A — Endpoint dan Uji API

**Produk**: ShiinaLab PC Builder  
**Framework Uji**: Vitest v5.1.2 (`npm run test:run`)  
**Standar Respons Galat**: Problem Details RFC 9457 (`application/problem+json`)

---

## 1. Endpoint API yang Berjalan (≥ 5 Endpoint)

1. `GET /api/v1/komponen` — Daftar komponen dengan filter (`kategori`, `tersedia`, `hargaMin`, `hargaMax`, `q`) dan paginasi.
2. `POST /api/v1/komponen` — Tambah komponen PC baru dengan validasi Zod dan header `Location`.
3. `GET /api/v1/komponen/[id]` — Detail satu komponen berdasarkan ID.
4. `PATCH /api/v1/komponen/[id]` — Pembaruan parsial komponen (validasi `z.strictObject`, proteksi sesi & kepemilikan).
5. `DELETE /api/v1/komponen/[id]` — Penghapusan komponen dengan proteksi sesi & kepemilikan.
6. `GET /api/v1/komponen/[id]/ulasan` — Daftar ulasan pada suatu komponen.
7. `GET /api/v1/kurs` — Konversi kurs mata uang melalui layanan eksternal Frankfurter API.
8. `GET /api/v1/pengguna` — Daftar ringkas pengguna (khusus peran `ADMIN`).

---

## 2. Penanganan Kegagalan Layanan Eksternal (`lib/eksternal/kurs.ts`)

- **Timeout**: Permintaan `fetch` ke Frankfurter API dibatasi timeout ketat menggunakan `AbortSignal.timeout`. Jika terjadi `TimeoutError`, fungsi mencatat peringatan terstruktur dan mengembalikan `null` (fail-safe).
- **Status Non-2xx (mis. `503 Service Unavailable`)**: Layanan menolak memproses respons rusak dan mengembalikan `null`.
- **Perubahan Skema JSON**: Respons eksternal divalidasi dengan skema Zod; jika format berubah, fungsi mengembalikan `null` sehingga UI tetap menampilkan harga dasar IDR (*graceful fallback*).

---

## 3. Keluaran Pengujian Otomatis (`npm run test:run`)

Tanggal eksekusi: **19 Desember 2026**

```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓ tests/api/komponen.test.ts (6 tests)
 ✓ tests/api/komponen-id.test.ts
 ✓ tests/api/komponen-idor.test.ts (3 tests)
 ✓ tests/api/akses-komponen.test.ts
 ✓ tests/api/kurs.test.ts (2 tests)
 ✓ tests/eksternal/kurs.test.ts (4 tests)
 ✓ tests/aksi/komponen-aksi.test.ts

 Test Files  7 passed (7)
      Tests  33 passed (33)
   Duration  11.48s
```

Cakupan kasus uji:
- **Kasus normal**: `GET` list + paginasi (`200`), `POST` valid (`201` + `Location`), `GET` detail (`200`), `PATCH`/`DELETE` oleh pemilik & `ADMIN` (`200`/`204`), `GET /api/v1/kurs` sukses (`200`).
- **Kasus galat**: JSON rusak (`400`), field wajib kosong / enum invalid / field asing (`422`), ID tidak ditemukan atau IDOR (`404`), tanpa sesi (`401`), bukan `ADMIN` (`403`), layanan eksternal `503` / skema berubah / `TimeoutError` (`null` / fallback).
