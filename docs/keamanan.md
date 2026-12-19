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

## 4. Risiko yang Belum Ditutup & Rencana Tindak Lanjut
1. **`next@16.4.0` (A03 — Critical)**: `npm audit` melaporkan 10 advisory pada `next 16.0.0 - 16.4.4` yang membutuhkan `next@16.5.3` (via `--force`, di luar rentang versi ter-pin `"16.4.0"`). Sesuai prosedur modul, `--force` tidak dijalankan otomatis tanpa uji penuh; rencana tindak lanjut adalah memperbarui `next` & `eslint-config-next` ke `16.5.3` pada cabang uji terpisah setelah memverifikasi seluruh fitur `use cache` dan `next build`.
2. **CSP statis dengan `'unsafe-inline'` (A02/A05)**: CSP saat ini membatasi asal skrip, `object-src 'none'`, dan `frame-ancestors 'none'`, tetapi masih memakai `'unsafe-inline'` (dan `'unsafe-eval'` khusus saat `development`). Peningkatan ke CSP berbasis *nonce* di `proxy.ts` dijadwalkan sebagai pengayaan lanjutan.
3. **`Strict-Transport-Security` / HSTS (A02)**: Belum dipasang karena aplikasi masih berjalan di `http://localhost:3000`; akan ditambahkan pada pekan 14 setelah deployment HTTPS.
4. **Skrip statis `app/layout.tsx:30` & proteksi `POST /api/v1/komponen`**: `app/layout.tsx:30` menggunakan `dangerouslySetInnerHTML` untuk skrip statis *hydration-guard* (tanpa input pengguna). Selain itu, `POST /api/v1/komponen` direncanakan untuk ikut mengikat `ambilSesi()` dan `pemilikId` pada iterasi berikutnya (bersamaan dengan pembaruan mock pada `tests/api/komponen.test.ts`).
