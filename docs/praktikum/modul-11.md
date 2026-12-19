# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM   : Ubaidulloh Zulkarnain / 105224024  
Repositori : https://github.com/zulka1/ShiinaLab-PCBuilder.git  
Branch     : `week-11`  

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

### Pernyataan Batas Etis
Selama melaksanakan Praktikum Modul 11, saya menyatakan bahwa:
1. **Target**: Seluruh pengujian keamanan hanya dilakukan terhadap produk milik saya sendiri (**ShiinaLab PC Builder**) yang berjalan secara lokal di `http://localhost:3000`. Saya tidak pernah mengirim payload ke produk teman, situs kampus, maupun layanan publik pihak lain.
2. **Lingkungan**: Seluruh reproduksi kerentanan dilakukan pada lingkungan pengembangan lokal (`shiinalab_db`) dan basis data uji terisolasi (`produk_test`). Kode rentan hanya dipasang sementara selama pengambilan bukti sebelum, lalu segera dihapus dan dimitigasi.
3. **Data**: Hanya menggunakan akun dan komponen sintetis dengan domain cadangan `@contoh.test`. Berkas cookie sesi disimpan di folder `.lab/` yang sudah dikecualikan melalui `.gitignore` sehingga tidak pernah masuk ke repositori Git.
4. **Responsible Disclosure**: Apabila di kemudian hari menemukan celah pada produk milik orang lain, saya akan segera menghentikan pengujian dan melaporkannya secara pribadi kepada pemilik repositori atau dosen/asisten pengampu.

### Lingkungan Uji & Akun Sintetis
- **Node.js**: `v24.21.0`
- **Next.js**: `16.4.0` (memenuhi syarat minimal `16.3.8`)
- **Better Auth**: `1.7.30`
- **Prisma Client**: `7.10.1` (PostgreSQL, `@prisma/adapter-pg`)
- **Vitest**: `5.1.2`
- **Akun sintetis** (domain `@contoh.test`):
  - `ani@contoh.test` — peran `PENGGUNA` (pemilik 2 komponen uji: `id: 47` `tersedia: true` dan `id: 48` `tersedia: false`)
  - `budi@contoh.test` — peran `PENGGUNA` (aktor penguji IDOR)
  - `admin@contoh.test` — peran `ADMIN` (dipromosikan melalui `npx tsx prisma/jadikan-admin.ts admin@contoh.test`)

---

## 2. Matriks Akses dan Uji Akses Tidak Sah (A01)

Matriks akses diperbarui dari Modul 10 dengan memetakan domain proyek `Komponen` (`/api/v1/komponen/[id]`, `/api/v1/pengguna`, Server Actions di `app/admin/actions.ts` dan `app/shop/actions.ts`).

| Aksi | Rute / Server Action | Tamu | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Baca katalog & pencarian `q` | `GET /shop`, `GET /api/v1/komponen` | Boleh | Boleh | Boleh | Publik (pencarian `q` hanya `tersedia: true`) |
| Buat komponen | `POST` / `buatItem` / `simpanKomponen` | Tolak (`401`/`307`) | Boleh | Boleh | `pemilikId` selalu diisi `p.id` dari sesi |
| Ubah komponen | `PATCH /api/v1/komponen/[id]` | Tolak (`401`) | Milik sendiri (`404` bila milik lain) | Semua | `updateMany` dengan `{ id, ...cakupan }` |
| Hapus komponen | `DELETE /api/v1/komponen/[id]`, `hapusItem` | Tolak (`401`) | Milik sendiri (`404` bila milik lain) | Semua | `deleteMany` dengan `{ id, ...cakupan }` |
| Lihat daftar pengguna | `GET /api/v1/pengguna` | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | DTO minimal `{ id, name, email, role }` |

### Hasil Uji `PATCH /api/v1/komponen/47` (Budi terhadap Komponen Milik Ani)

- **Bukti Sebelum** (`docs/bukti/a01-sebelum.txt` — versi rentan tanpa filter `pemilikId`):
  ```http
  HTTP/1.1 200 OK
  content-type: application/json

  {"data":{"id":47,"nama":"DIUBAH OLEH BUDI (IDOR)","kategori":"Motherboard",...}}
  ```
  *(Budi berhasil mengubah komponen milik Ani. Nama segera dikembalikan sebelum mitigasi.)*

- **Bukti Sesudah** (`docs/bukti/a01-sesudah.txt` — setelah mitigasi `updateMany` + `cakupan` + `z.strictObject`):
  ```http
  HTTP/1.1 404 Not Found
  content-type: application/problem+json

  {"type":"https://shiinalab.local/problems/not-found","title":"Resource Tidak Ditemukan","status":404,"detail":"Komponen dengan ID 47 tidak ditemukan.","instance":"/api/v1/komponen/47"}
  ```
  *(Verifikasi akses sah: Ani sebagai pemilik mendapat **`HTTP/1.1 200 OK`**, dan Admin juga mendapat **`HTTP/1.1 200 OK`**.)*

- **Keputusan Teknis A01**:
  - **Mengapa `updateMany` dengan `pemilikId`?** `prisma.komponen.update` hanya menerima kunci unik pada `where`, sehingga tidak dapat menggabungkan filter `pemilikId` secara atomik dalam satu perintah `UPDATE`. `updateMany` menerima `{ id, ...cakupan }` (`{}` untuk `ADMIN`, `{ pemilikId: p.id }` untuk `PENGGUNA`) dan mengembalikan `count` baris yang berubah.
  - **Mengapa respons `404` dibanding `403`?** Mengembalikan `403` membocorkan fakta bahwa ID tersebut ada di basis data (*resource enumeration*). Dengan `404`, objek milik orang lain dan objek yang tidak ada memberikan respons identik.

### Keluaran `npx vitest run tests/api/komponen-idor.test.ts`
```text
 ✓ tests/api/komponen-idor.test.ts > Unit Test Regresi IDOR — PATCH /api/v1/komponen/[id] > mengembalikan 401 saat permintaan datang tanpa sesi 8ms
 ✓ tests/api/komponen-idor.test.ts > Unit Test Regresi IDOR — PATCH /api/v1/komponen/[id] > mengembalikan 404 saat PENGGUNA Budi mengubah komponen milik Ani dan memfilter pemilikId 8ms
 ✓ tests/api/komponen-idor.test.ts > Unit Test Regresi IDOR — PATCH /api/v1/komponen/[id] > mengembalikan 200 saat ADMIN mengubah komponen milik Ani tanpa pembatasan pemilikId 2ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

---

## 3. Analisis dan Mitigasi Injection (A05)

### A. SQL Injection (`GET /api/v1/komponen?q=`)
- **Kode rentan sementara** (`lib/layanan/komponen.ts`):
  ```ts
  // LAB, RENTAN
  return prisma.$queryRawUnsafe(
    `SELECT id, nama, kategori, harga, deskripsi, tersedia, gambar, "dibuatPada" FROM "Komponen" WHERE tersedia = true AND nama ILIKE '%${q}%'`,
  );
  ```
- **Payload**: `curl -s -G --data-urlencode "q=%' OR 1=1-- " http://localhost:3000/api/v1/komponen`
- **Bukti Sebelum** (`docs/bukti/a05-sql-sebelum.txt`): Menghasilkan **18 baris**, termasuk 2 komponen tersembunyi dengan `tersedia: false` (`id: 18` — *Western Digital SN850X 2TB NVMe SSD* dan `id: 48` — *RTX 5090 Prototipe Rahasia Ani*).
- **Kode perbaikan** (`lib/layanan/komponen.ts` + Zod `max(50)` di `lib/skema.ts`):
  ```ts
  export async function cariKomponen(q: string) {
    const kataKunci = q.trim().slice(0, 50);
    return prisma.komponen.findMany({
      where: {
        tersedia: true,
        OR: [
          { nama: { contains: kataKunci, mode: "insensitive" } },
          { deskripsi: { contains: kataKunci, mode: "insensitive" } },
        ],
      },
      take: 50,
    });
  }
  ```
- **Bukti Sesudah** (`docs/bukti/a05-sql-sesudah.txt`):
  ```json
  {"data":[],"meta":{"halaman":1,"batas":50,"total":0,"totalHalaman":0}}
  ```

### B. Stored XSS (`app/shop/[id]/page.tsx`)
- **Payload**: `Motherboard AM5 DDR5 milik Ani. <img src=x onerror="alert('XSS-Lab')">`
- **Sebelum (Rentan — `dangerouslySetInnerHTML`)**: Pop-up `localhost:3000 says XSS-Lab` tereksekusi saat membuka `/shop/47`.  
  ![Bukti Stored XSS Sebelum Mitigasi](../bukti/a05-xss-sebelum.jpg)
- **Sesudah (Aman — `{item.deskripsi}` + `whitespace-pre-line`)**: Payload tampil sebagai teks biasa tanpa eksekusi JavaScript.  
  ![Bukti Stored XSS Sesudah Mitigasi](../bukti/a05-xss-sesudah.jpg)

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### A. Security Headers & CSP (`scripts/cek-header.mjs` & `next.config.ts`)
- **Bukti Sebelum** (`docs/bukti/a02-sebelum.txt`, exit code `1`):
  ```text
  HILANG content-security-policy
  HILANG x-content-type-options
  HILANG referrer-policy
  HILANG permissions-policy
  BOCOR  x-powered-by: Next.js
  ```
- **Bukti Sesudah** (`docs/bukti/a02-sesudah.txt`, exit code `0`):
  ```text
  OK     content-security-policy
  OK     x-content-type-options
  OK     referrer-policy
  OK     permissions-policy
  ```
- **Isi CSP & Alasan Memilih CSP Statis dibanding Nonce**:
  ```text
  default-src 'self'; script-src 'self' 'unsafe-inline' ['unsafe-eval' saat dev]; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  ```
  CSP statis di `next.config.ts` dipilih agar tetap kompatibel dengan *static rendering* dan `cacheComponents` (`"use cache"`) di Next.js 16. CSP berbasis *nonce* di `proxy.ts` lebih ketat karena menghapus `'unsafe-inline'`, tetapi memaksa seluruh halaman dirender secara dinamis pada setiap permintaan.

### B. Pemeriksaan Secrets & Audit Dependensi (`npm audit`)
- **Secrets**: `git ls-files | grep -i "\.env"` hanya menampilkan `.env.example`; `git log --all --oneline -- .env .env.local .env.test` **kosong**; tidak ada variabel `NEXT_PUBLIC_` berisi rahasia di `.env` / `.env.local`.
- **`npm audit --omit=dev --audit-level=high` Sebelum** (`docs/bukti/a03-sebelum.txt`): **3 kerentanan** (`cross-spawn` critical, `next@16.4.0` critical, `semver` moderate).
- **Perbaikan**: `npm audit fix` (tanpa `--force`) berhasil menutup `cross-spawn` dan `semver` di `package-lock.json`.
- **`npm audit --omit=dev --audit-level=high` Sesudah** (`docs/bukti/a03-sesudah.txt`): Sisa **1 kerentanan critical** pada `next@16.4.0` (memerlukan `next@16.5.3` via `--force`, di luar rentang versi ter-pin).
- **Triase Temuan**: `next@16.4.0` sengaja tidak di-upgrade otomatis dengan `--force` pada sesi ini agar tidak memicu *breaking change* sebelum uji build penuh; dicatat sebagai risiko terbuka untuk ditangani pada cabang uji terpisah.

---

## 5. Autentikasi dan Log (A07, A09)

### A. Rate Limiting Login (`lib/auth.ts`)
- **Bukti Sebelum** (`docs/bukti/a07-sebelum.txt` — 8× login salah `budi@contoh.test`): `401, 401, 401, 401, 401, 401, 401, 401` (tanpa pembatasan).
- **Pesan galat seragam**: Baik `budi@contoh.test` maupun `tidakada@contoh.test` mengembalikan `{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}`.
- **Bukti Sesudah** (`docs/bukti/a07-sesudah.txt` — setelah `rateLimit.enabled: true`, `customRules["/sign-in/email"]: { window: 60, max: 5 }`):
  ```text
  401
  401
  401
  401
  401
  429
  429
  429
  ```
  Respons `429` menyertakan header **`x-retry-after: 60`**. Batas **5 percobaan per 60 detik** dipilih karena cukup longgar bagi pengguna asli yang salah ketik, tetapi efektif menghambat *brute force* otomatis.

### B. Log Kejadian Keamanan Terstruktur (`lib/log-keamanan.ts`)
- **Contoh baris log JSON** (`docs/bukti/a09-sesudah.txt`):
  ```json
  {"waktu":"2026-12-17T17:17:34.404Z","jenis":"login_gagal","email":"b***@contoh.test","rute":"/sign-in/email"}
  {"waktu":"2026-12-17T17:17:38.771Z","jenis":"akses_ditolak","userId":"jAszt6BZZIcNghQPpyrC4pYHs0fkhQ8V","itemId":47,"rute":"PATCH /api/v1/komponen/[id]"}
  ```
- **Data yang dicatat**: `waktu` (ISO-8601), `jenis` (`login_gagal` / `akses_ditolak`), `email` tersamar (`b***@contoh.test`), `userId`, `itemId`, dan `rute`.
- **Data yang sengaja TIDAK dicatat**: Kata sandi mentah/hash, cookie `better-auth.session_token`, token sesi, `BETTER_AUTH_SECRET`, `DATABASE_URL`, dan alamat email lengkap (mencegah kebocoran data & *log injection* karena diserialisasi satu baris via `JSON.stringify`).

---

## 6. Ringkasan Risiko

Tabel risiko lengkap untuk **6 kategori OWASP Top 10:2025 (A01, A05 SQL, A05 XSS, A02, A03, A07, A09)** terdokumentasi di [docs/keamanan.md](../keamanan.md).

**Risiko yang belum ditutup**:
1. Upgrade `next@16.4.0` → `16.5.3` (A03) — menunggu uji build terpisah tanpa `--force`.
2. CSP berbasis *nonce* (A02/A05) — saat ini masih memakai CSP statis dengan `'unsafe-inline'`.
3. Header `Strict-Transport-Security` / HSTS (A02) — akan dipasang saat deployment HTTPS pada pekan 14.
4. Skrip statis *hydration-guard* di `app/layout.tsx:30` (tanpa input pengguna) & pengikatan `ambilSesi()` pada `POST /api/v1/komponen`.

---

## 7. Catatan Pemanfaatan AI

- **Alat**: Agen AI Antigravity di editor lokal.
- **Bagian yang dibantu**: Pemetaan langkah Modul 11 ke domain proyek (`Komponen`, `/api/v1/komponen/[id]`, `/shop/[id]`), pembuatan skrip `scripts/cek-header.mjs`, `lib/log-keamanan.ts`, konfigurasi `headers()` di `next.config.ts`, konfigurasi `rateLimit` & `hooks.after` di `lib/auth.ts`, unit test `tests/api/komponen-idor.test.ts`, serta penyusunan `docs/keamanan.md` dan `docs/praktikum/modul-11.md`.
- **Cara verifikasi**:
  1. Menjalankan reproduksi sebelum & sesudah secara langsung dengan `curl.exe` dan menyimpan seluruh hasilnya ke `docs/bukti/` (`a01-*`, `a02-*`, `a03-*`, `a05-sql-*`, `a07-*`, `a09-sesudah.txt`).
  2. Memverifikasi langsung pop-up `alert('XSS-Lab')` (sebelum) dan tampilan teks biasa (sesudah) di browser Chrome pada `http://localhost:3000/shop/47`.
  3. Menjalankan pemeriksaan regresi penuh: `npx tsc --noEmit` (0 galat), `npm run lint` (0 galat), `npx vitest run` (33/33 tes lulus), `node scripts/cek-header.mjs` (exit 0), `npm audit --omit=dev --audit-level=high`, serta `git grep` untuk memastikan tidak ada sisa kode rentan atau komentar `LAB, RENTAN`.
