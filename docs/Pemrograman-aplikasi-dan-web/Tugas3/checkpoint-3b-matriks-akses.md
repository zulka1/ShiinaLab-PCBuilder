# Checkpoint 3B — Matriks Akses dan Rancangan Autentikasi

**Produk**: ShiinaLab PC Builder  
**Branch**: `checkpoint-3b`  
**Referensi Implementasi**: `lib/auth.ts`, `lib/sesi.ts`, `lib/otorisasi.ts`, `lib/dal.ts`, `docs/keamanan.md`

---

## 1. Pilihan Pustaka Autentikasi & Alasannya

- **Pustaka**: **Better Auth v1.7.30** (`better-auth`) dengan adapter **Prisma PostgreSQL** (`@prisma/adapter-pg`).
- **Alasan Pemilihan**:
  1. **Type-safe & terintegrasi langsung dengan Next.js App Router + Prisma 7**: Mendukung pengelolaan tabel `user`, `session`, `account`, dan `verification` di PostgreSQL tanpa konfigurasi boilerplate rumit.
  2. **Kontrol anti-eskalasi peran bawaan**: Mendukung `additionalFields.role` dengan `input: false` (`lib/auth.ts`) sehingga field `role` tidak pernah bisa dimanipulasi dari payload registrasi publik.
  3. **Rate limiting & audit hooks terintegrasi**: Mendukung `rateLimit.customRules` (5 percobaan / 60 detik pada `/sign-in/email`) serta `hooks.after` untuk mencatat setiap kejadian `login_gagal` ke `lib/log-keamanan.ts`.
  4. **Sesi berbasis cookie `HttpOnly` di sisi server**: Memudahkan verifikasi sesi tepercaya di Data Access Layer (DAL), Server Actions, dan Route Handlers tanpa mengekspos token ke `localStorage`.

---

## 2. Matriks Akses (RBAC + Kepemilikan Data)

Peran yang didukung: **Tamu (Belum Masuk)**, **`PENGGUNA`**, dan **`ADMIN`**. Kebijakan menerapkan *deny-by-default* di `lib/otorisasi.ts`.

| Resource / Aksi | Tamu | `PENGGUNA` | `ADMIN` | Cakupan Kepemilikan / Respons |
| :--- | :---: | :---: | :---: | :--- |
| Baca katalog publik (`GET /shop`, `GET /api/v1/komponen`, `GET /api/v1/komponen/[id]`) | Boleh | Boleh | Boleh | Publik (*read-only*) |
| Baca ulasan (`GET /api/v1/komponen/[id]/ulasan`) & kurs (`GET /api/v1/kurs`) | Boleh | Boleh | Boleh | Publik (*read-only*) |
| Buat komponen (`komponen:buat`) | Tolak (`401` / redirect) | Boleh | Boleh | `pemilikId` selalu diambil dari `sesi.user.id` |
| Lihat daftar kelola (`/admin` → `daftarKomponenMilik`) | Tolak (redirect `/masuk`) | Milik sendiri | Semua | `{ pemilikId: p.id }` vs `{}` |
| Ubah komponen (`PATCH /api/v1/komponen/[id]`, Server Action ubah) | Tolak (`401`) | Milik sendiri (`404` jika milik lain) | Semua | `updateMany` + `{ id, ...cakupanKomponen(p) }` |
| Hapus komponen (`DELETE /api/v1/komponen/[id]`, Server Action hapus) | Tolak (`401`) | Milik sendiri (`404` jika milik lain) | Semua | `deleteMany` + `{ id, ...cakupanKomponen(p) }` |
| Kelola semua komponen (`komponen:kelola-semua`) | Tolak | Tolak | Boleh | Khusus `ADMIN` |
| Lihat daftar pengguna (`GET /api/v1/pengguna`, `pengguna:lihat`) | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | DTO minimal `{ id, name, email, role }` |
| Ubah peran pengguna (`pengguna:ubah-peran`) | Tolak (`401`) | Tolak (`403`) | Boleh | Khusus `ADMIN` / skrip `prisma/jadikan-admin.ts` |
| Tambah & hapus ulasan (`app/shop/ulasan-actions.ts`) | Tolak | Tambah: Boleh · Hapus: Tolak | Boleh | Hapus khusus `ADMIN` (server check + tombol disembunyikan di UI) |

---

## 3. Rancangan Pemeriksaan Sesi dan Izin per Lapisan (*Defense-in-Depth*)

1. **Data Access Layer (`lib/dal.ts` & `lib/sesi.ts`)**:
   - `ambilSesi()` membaca sesi langsung dari Better Auth (`auth.api.getSession({ headers })`) dan menormalkan peran secara aman (selain `"ADMIN"` selalu dipetakan ke `"PENGGUNA"`).
   - `wajibMasuk()` dan `wajibAdmin()` memblokir akses tak terautentikasi/tak berwenang sebelum query database dijalankan.
   - `cakupanKomponen(pengguna)` menyuntikkan filter `{ pemilikId: pengguna.id }` untuk `PENGGUNA` dan `{}` untuk `ADMIN` pada setiap query kelola data.
2. **Server Actions (`app/aksi/`)**:
   - Setiap aksi mutasi (tambah/ubah/hapus komponen) wajib memanggil pemeriksaan sesi & `punyaIzin()` terlebih dahulu, memvalidasi input dengan Zod, dan menyertakan cakupan kepemilikan pada query Prisma (tidak pernah mempercayai `pemilikId` dari form).
3. **Route Handlers (`app/api/v1/`)**:
   - Endpoint sensitif (`PATCH`/`DELETE /api/v1/komponen/[id]`, `GET /api/v1/pengguna`) memverifikasi sesi (`401` jika tidak ada sesi), mengecek izin RBAC (`403` jika bukan `ADMIN` pada endpoint admin), serta mengecek kepemilikan dengan respons `404` (anti-enumerasi IDOR) + mencatat kejadian `akses_ditolak` via `catatKejadian()`.
   - Payload mutasi divalidasi ketat dengan `z.strictObject` (`422` untuk field asing seperti `pemilikId` atau `role`).
