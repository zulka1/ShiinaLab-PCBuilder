# Kebijakan Keamanan, Matriks Akses & Tabel Risiko — ShiinaLab PC Builder

Dokumen ini merangkum arsitektur autentikasi, matriks kontrol akses berbasis peran (RBAC), aturan kepemilikan data, lapisan pertahanan (*defense-in-depth*), serta **tabel risiko & bukti verifikasi OWASP Top 10:2025** (diperbarui pada Modul 11) untuk aplikasi **ShiinaLab PC Builder**.

## 1. Prinsip Dasar
- **Deny-by-default**: Setiap izin aksi didefinisikan secara eksplisit di `lib/otorisasi.ts`. Peran yang tidak terdaftar pada matriks `IZIN` otomatis ditolak.
- **Pemetaan peran aman**: Di `lib/dal.ts`, peran pengguna yang bukan `"ADMIN"` selalu dipetakan menjadi `"PENGGUNA"`.
- **Anti-eskalasi peran**: Kolom `role` pada Better Auth disetel `input: false` (`lib/auth.ts`) dan tidak pernah diterima dari input formulir maupun payload API publik. Promosi `ADMIN` hanya dilakukan melalui skrip server `prisma/jadikan-admin.ts`.
- **Anti-enumerasi (IDOR)**: Upaya mengubah atau menghapus objek milik pengguna lain mengembalikan `404 Not Found` (bukan `403`), sehingga keberadaan ID milik akun lain tidak dibocorkan.
- **Validasi ketat (*fail-closed*)**: Parameter ID dan body mutasi (`PATCH /api/v1/komponen/[id]`) divalidasi dengan Zod 4 (`z.strictObject`), sehingga kunci asing seperti `pemilikId` atau `role` otomatis ditolak (`422`).

## 2. Matriks Akses RBAC (`lib/otorisasi.ts`)

| Resource : Aksi | Tamu (Belum Masuk) | `PENGGUNA` | `ADMIN` | Cakupan Kepemilikan (`cakupanKomponen`) |
| :--- | :---: | :---: | :---: | :--- |
| Katalog publik (`GET /shop`, `GET /api/v1/komponen`, `GET /api/v1/komponen/[id]`) | Boleh | Boleh | Boleh | Publik (*read-only*; pencarian `q` hanya menampilkan `tersedia: true`) |
| `komponen:buat` | Tolak (`401` / redirect) | Boleh | Boleh | `pemilikId` selalu diambil dari `p.id` sesi |
| Baca daftar kelola (`/admin` → `daftarKomponenMilik`) | Tolak (redirect `/masuk`) | Milik sendiri | Semua | `{ pemilikId: p.id }` vs `{}` |
| Ubah / hapus komponen (`PATCH`/`DELETE /api/v1/komponen/[id]`, Server Action mutasi) | Tolak (`401`) | Milik sendiri (`404` jika milik lain) | Semua | `{ id, ...cakupanKomponen(p) }` |
| `komponen:kelola-semua` | Tolak | Tolak | Boleh | Mengembalikan `{}` |
| `pengguna:lihat` (`GET /api/v1/pengguna`) | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | DTO minimal `{ id, name, email, role }` |
| `pengguna:ubah-peran` | Tolak (`401`) | Tolak (`403`) | Boleh | Khusus `ADMIN` |
| Ulasan (`tambahUlasan`, `hapusUlasan` di `app/shop/ulasan-actions.ts`) | Tolak (wajib login) | Tambah: Boleh · Hapus: Tolak | Tambah & Hapus: Boleh | Hapus khusus `ADMIN` + tombol Delete disembunyikan untuk non-admin |
| Manajemen Kunci Ed25519 (`GET`/`POST /api/v1/rakitan/kunci`) | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | Khusus `ADMIN` (rotasi & pencabutan kunci) |

## 3. Tabel Risiko & Bukti Verifikasi (OWASP Top 10:2025 — Modul 11)

| Kategori | Ancaman pada Produk | Kontrol | Bukti Sebelum | Bukti Sesudah |
| :--- | :--- | :--- | :--- | :--- |
| **A01** Broken Access Control | Budi (`PENGGUNA`) mengubah komponen milik Ani (`id: 47`) lewat `PATCH /api/v1/komponen/[id]` (IDOR) | `updateMany` + cakupan `ADMIN ? {} : { pemilikId: p.id }`, `z.strictObject` (`422`), respons `404`, `catatKejadian("akses_ditolak")` | `docs/bukti/a01-sebelum.txt` (`200 OK`) | `docs/bukti/a01-sesudah.txt` (`404 Not Found`), `tests/api/komponen-idor.test.ts` (3/3 lulus) |
| **A05** Injection (SQL) | Payload `%' OR 1=1-- ` pada `GET /api/v1/komponen?q=` membocorkan 18 baris termasuk `tersedia = false` (`id: 48`) | `prisma.komponen.findMany` (`tersedia: true`, `contains`, `insensitive`, `take: 50`) + Zod `max(50)` | `docs/bukti/a05-sql-sebelum.txt` (18 baris bocor) | `docs/bukti/a05-sql-sesudah.txt` (`data: []`) |
| **A05** Injection (XSS) | Payload `<img src=x onerror="alert('XSS-Lab')">` pada deskripsi komponen mengeksekusi skrip di `/shop/[id]` | Render teks JSX standar `{item.deskripsi}` dengan kelas CSS `whitespace-pre-line`, tanpa `dangerouslySetInnerHTML` | `docs/bukti/a05-xss-sebelum.jpg` (dialog alert muncul) | `docs/bukti/a05-xss-sesudah.jpg` (tampil sebagai teks biasa) |
| **A02** Security Misconfiguration | 4 *security header* hilang dan `x-powered-by: Next.js` terekspos | `poweredByHeader: false` + `headers()` (CSP statis, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) di `next.config.ts` | `docs/bukti/a02-sebelum.txt` (4 `HILANG`, `BOCOR`) | `docs/bukti/a02-sesudah.txt` (4 `OK`, exit `0`) |
| **A03** Software Supply Chain | Dependensi produksi rentan di `package-lock.json` (`cross-spawn`, `semver`, `next@16.4.0`) | Commit `package-lock.json`, `npm audit --omit=dev --audit-level=high`, `npm audit fix` (tanpa `--force`), triase temuan tersisa | `docs/bukti/a03-sebelum.txt` (3 kerentanan: 2 critical, 1 moderate) | `docs/bukti/a03-sesudah.txt` (`cross-spawn` & `semver` selesai; sisa 1 critical `next@16.4.0` dicatat pada risiko belum ditutup) |
| **A07** Authentication Failures | Tebakan kata sandi berulang (*brute force*) pada `/api/auth/sign-in/email` tidak dibatasi | Better Auth `rateLimit.enabled: true` (`customRules["/sign-in/email"]`: 5 permintaan / 60 detik) + pesan galat seragam | `docs/bukti/a07-sebelum.txt` (8× `401`) | `docs/bukti/a07-sesudah.txt` (5× `401`, 3× `429`, header `x-retry-after: 60`) |
| **A09** Security Logging Failures | Kegagalan login dan penolakan akses IDOR tidak meninggalkan jejak audit terstruktur | `catatKejadian()` satu baris JSON di `lib/log-keamanan.ts` + `samarkanEmail()` + `hooks.after` di `lib/auth.ts` | Tidak ada log kejadian | `docs/bukti/a09-sesudah.txt` (5 `login_gagal` tersamar + 1 `akses_ditolak`) |

## 4. Konfigurasi Keamanan Aplikasi
- **Autentikasi & Sesi (`lib/auth.ts`, `lib/dal.ts`)**: Better Auth v1.7.30 menggunakan sesi database PostgreSQL dengan cookie `HttpOnly` & `SameSite=Lax`, `role` disetel `input: false` (anti-eskalasi peran), dan `rateLimit.customRules["/sign-in/email"]` dibatasi 5 permintaan / 60 detik.
- **Security Headers (`next.config.ts`, `Caddyfile`)**: `poweredByHeader: false`, `Content-Security-Policy` (`object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, serta HSTS pada reverse proxy TLS 1.2/1.3 (`Caddyfile`).
- **Isolasi Kredensial**: Seluruh rahasia (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `SIGNING_PRIVATE_KEY`) dimuat dari variabel lingkungan (`.env` di-ignore oleh `.gitignore`, contoh konfigurasi tanpa rahasia di `.env.example`).

## 5. Tabel Hasil Pengujian Keamanan

| No | Skenario Pengujian | Hasil Diharapkan | Hasil Aktual | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `POST /api/v1/komponen` tanpa sesi (`tests/api/komponen.test.ts`) | Ditolak `401 application/problem+json` | `401 Unauthorized`, `revalidateTag` tidak dipanggil | **LULUS** |
| 2 | `DELETE /api/v1/komponen/[id]` tanpa sesi (`tests/api/akses-komponen.test.ts`) | Ditolak `401 Unauthorized` | `401 Unauthorized`, data utuh di DB | **LULUS** |
| 3 | `GET /api/v1/pengguna` oleh `PENGGUNA` non-admin (`tests/api/akses-komponen.test.ts`) | Ditolak `403 Forbidden` | `403 Forbidden` | **LULUS** |
| 4 | `PATCH`/`DELETE /api/v1/komponen/[id]` milik pengguna lain — IDOR (`tests/api/komponen-idor.test.ts`, `akses-komponen.test.ts`) | Ditolak `404 Not Found` + log `akses_ditolak` | `404 Not Found` + JSON `akses_ditolak` tercatat | **LULUS** |
| 5 | Injeksi field asing `pemilikId`/`role` pada `PATCH` (`z.strictObject`) | Ditolak `422 Validation Error` | `422 application/problem+json` | **LULUS** |
| 6 | Server Action `hapusKomponen` oleh bukan pemilik (`tests/aksi/hapus-komponen.test.ts`) | Ditolak, data tidak terhapus | Ditolak di server, baris DB utuh | **LULUS** |
| 7 | Brute force 8× login gagal pada `/api/auth/sign-in/email` (`docs/bukti/a07-sesudah.txt`) | 5× `401`, percobaan ke-6 dst `429` | 5× `401`, 3× `429` (`x-retry-after: 60`) + log tersamar | **LULUS** |
| 8 | SQLi `%' OR 1=1--` pada `?q=` & XSS `<img onerror=...>` (`docs/bukti/a05-*`) | Tidak bocor data tersembunyi & tidak eksekusi skrip | `data: []` & payload dirender sebagai teks biasa | **LULUS** |
| 9 | Server Action `tambahUlasan` & `hapusUlasan` tanpa sesi / non-admin (`tests/aksi/ulasan-actions.test.ts`) | Tamu & `PENGGUNA` ditolak hapus; hanya `ADMIN` boleh hapus | Ditolak di server, baris DB utuh; `ADMIN` berhasil | **LULUS** |

## 6. Risiko yang Belum Ditutup & Rencana Tindak Lanjut
1. **`next@16.4.0` (A03 — Critical)**: `npm audit` melaporkan advisory pada `next 16.0.0 - 16.4.4` yang membutuhkan `next@16.5.3` (via `--force`, di luar rentang versi ter-pin `"16.4.0"`). Sesuai prosedur modul, `--force` tidak dijalankan otomatis tanpa uji penuh; rencana tindak lanjut adalah memperbarui `next` & `eslint-config-next` ke `16.5.3` pada cabang uji terpisah setelah memverifikasi seluruh fitur `use cache` dan `next build`.
2. **`effect <=3.22.0` & `mysql2 <=3.24.6` via `prisma@7.10.1` (A03 — High, Modul 12)**: Bukti `docs/bukti/audit-modul-12.txt` (exit code `1`) melaporkan 4 temuan `high` transitif dari `@prisma/config`/`prisma` yang perbaikannya membutuhkan kenaikan mayor ke `prisma@8.0.1` (`--force`). Mitigasi: aplikasi ini **tidak menggunakan MySQL** (hanya PostgreSQL via `@prisma/adapter-pg`), dan `effect` hanya dipakai oleh CLI konfigurasi Prisma saat build/migrasi, bukan pada runtime request publik.
3. **CSP statis dengan `'unsafe-inline'` (A02/A05)**: CSP saat ini membatasi asal skrip, `object-src 'none'`, dan `frame-ancestors 'none'`, tetapi masih memakai `'unsafe-inline'` (dan `'unsafe-eval'` khusus saat `development`). Peningkatan ke CSP berbasis *nonce* di `proxy.ts` dijadwalkan sebagai pengayaan lanjutan.
4. **`Strict-Transport-Security` / HSTS (A02)**: Sudah dikonfigurasi di `Caddyfile` untuk deployment reverse proxy HTTPS, namun belum aktif di mode pengembangan lokal `http://localhost:3000`.
5. **Skrip statis `app/layout.tsx:30`**: Menggunakan `dangerouslySetInnerHTML` hanya untuk skrip statis *hydration-guard* tanpa masukan pengguna. Adapun `POST /api/v1/komponen` kini **telah diproteksi** dengan `ambilSesi()`, `boleh(pengguna, "komponen:buat")`, dan pengikatan `pemilikId: pengguna.id`.
