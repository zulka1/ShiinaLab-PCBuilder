# Laporan Tugas 3 (Milestone 3 — `v0.3`) — Pengembangan Aplikasi Web

**Produk**: ShiinaLab PC Builder  
**Tag Rilis**: `v0.3`  
**Repository**: `https://github.com/zulka1/ShiinaLab-PCBuilder`  
**Tanggal Verifikasi**: 19 Desember 2026

---

## Ringkasan Pemetaan Rubrik Penilaian (100 Poin)

### Bagian A — Pengembangan API dan Integrasi Layanan (50 Poin)

| Komponen | Bukti Implementasi di Repository | Status |
| :--- | :--- | :---: |
| **A1. Desain API (15 poin)** | 9 endpoint RESTful terstruktur pada `app/api/v1/` (`komponen`, `komponen/[id]`, `komponen/[id]/ulasan`, `kurs`, `pengguna`, `rakitan/tanda-tangan`, `rakitan/verifikasi`), metode HTTP & status code sesuai (`200`, `201` + `Location`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503`), serta standar galat **RFC 9457 Problem Details** (`application/problem+json`) pada `lib/api-problem.ts`. | Lengkap |
| **A2. Endpoint & Pengujian (15 poin)** | Pengujian otomatis menggunakan **Vitest v5.1.2** pada 10 file uji (**51/51 test LULUS**): `tests/api/komponen.test.ts`, `tests/api/komponen-id.test.ts`, `tests/api/komponen-idor.test.ts`, `tests/api/akses-komponen.test.ts`, `tests/api/kurs.test.ts`, `tests/eksternal/kurs.test.ts`, `tests/aksi/hapus-komponen.test.ts`, `tests/aksi/ulasan-actions.test.ts`, `tests/kripto/pubkey-integrasi.test.ts`, dan `tests/kripto/key-lifecycle.test.ts`. | Lengkap |
| **A3. Integrasi Layanan (10 poin)** | Integrasi **Frankfurter API** (`lib/eksternal/kurs.ts` & `GET /api/v1/kurs`) untuk konversi harga komponen PC (IDR ↔ USD/EUR) langsung pada alur katalog/builder, dilengkapi indikator loading, timeout (`AbortSignal.timeout`), validasi Zod, dan fallback IDR saat layanan eksternal gagal (`503`/timeout). Bukti tampilan UI tersedia di `docs/praktikum/images/modul9/`. | Lengkap |
| **A4. Dokumentasi API (10 poin)** | Spesifikasi **OpenAPI 3.1.0** lengkap dan selaras dengan seluruh implementasi endpoint di `docs/api/openapi.yaml` (+ tampilan statis `docs/api/index.html`) serta ringkasan rancangan di `docs/Pemrograman-aplikasi-dan-web/Tugas3/checkpoint-3a-rancangan-api.md`. | Lengkap |

---

### Bagian B — Autentikasi, Otorisasi, dan Keamanan Aplikasi (50 Poin)

| Komponen | Bukti Implementasi di Repository | Status |
| :--- | :--- | :---: |
| **B1. Autentikasi & Otorisasi (15 poin)** | **Better Auth v1.7.30** (`lib/auth.ts`, `app/api/auth/[...all]/route.ts`) dengan 2 peran (`PENGGUNA`, `ADMIN`) + tamu, *deny-by-default* di `lib/otorisasi.ts`, pemeriksaan sesi & kepemilikan di Data Access Layer (`lib/dal.ts`, `lib/sesi.ts`), Server Actions (`app/admin/actions.ts`, `app/shop/actions.ts`), dan Route Handlers (`app/api/v1/`, termasuk proteksi sesi & `pemilikId` pada `POST /api/v1/komponen`). Anti-eskalasi peran (`role.input: false`), anti-enumerasi IDOR (`404` via `updateMany`/`deleteMany` + `cakupanKomponen()`). | Lengkap |
| **B2. Risiko & Mitigasi OWASP Top 10:2025 (15 poin)** | **6 kategori OWASP Top 10:2025** teridentifikasi, dimitigasi, dan dibuktikan sebelum–sesudah pada `docs/keamanan.md` dan `docs/bukti/`: **A01** (Broken Access Control / IDOR), **A02** (Security Misconfiguration / Security Headers), **A03** (Software Supply Chain / `npm audit`), **A05** (Injection: SQLi & XSS), **A07** (Authentication Failures / Brute-force rate limiting), dan **A09** (Security Logging Failures / JSON structured audit log). | Lengkap |
| **B3. Pengujian Keamanan (15 poin)** | Pengujian otomatis penolakan akses tanpa sesi (`401`), bukan `ADMIN` (`403`), akses objek milik pengguna lain / IDOR (`404`), validasi strict (`422`), rate limit login (`429`), dan logging `akses_ditolak`/`login_gagal` terverifikasi melalui `tests/api/akses-komponen.test.ts`, `tests/api/komponen-idor.test.ts`, `tests/api/komponen.test.ts`, `tests/aksi/hapus-komponen.test.ts`, serta tabel hasil uji di `docs/keamanan.md` dan `docs/bukti/`. | Lengkap |
| **B4. Dokumentasi Keamanan (5 poin)** | Dokumentasi lengkap matriks akses, kontrol keamanan, keterbatasan implementasi, dan risiko residual tersedia pada `docs/keamanan.md` dan `docs/Pemrograman-aplikasi-dan-web/Tugas3/checkpoint-3b-matriks-akses.md`. | Lengkap |

---

## Ringkasan Eksekusi Pengujian Otomatis (`npm run test:run`)

```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓ tests/api/akses-komponen.test.ts
 ✓ tests/api/komponen-id.test.ts
 ✓ tests/api/komponen.test.ts (7 tests)
 ✓ tests/api/komponen-idor.test.ts (3 tests)
 ✓ tests/api/kurs.test.ts (2 tests)
 ✓ tests/aksi/hapus-komponen.test.ts
 ✓ tests/aksi/ulasan-actions.test.ts (4 tests)
 ✓ tests/eksternal/kurs.test.ts (4 tests)
 ✓ tests/kripto/pubkey-integrasi.test.ts (8 tests)
 ✓ tests/kripto/key-lifecycle.test.ts (5 tests)

 Test Files  10 passed (10)
      Tests  51 passed (51)
```
