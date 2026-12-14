# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

Nama/NIM     : Ubaidulloh Zulkarnain / 105224024  
Repositori   : https://github.com/zulka1/ShiinaLab-PCBuilder.git  
Branch       : `week-10`  
Better Auth  : `better-auth@1.7.30`  

---

## 1. Rancangan Autentikasi

Sistem autentikasi **ShiinaLab PC Builder** dimigrasikan dari sesi kustom lama ke **Better Auth 1.x (`better-auth@1.7.30`)** terintegrasi dengan **Prisma ORM 7** (`@prisma/adapter-pg`) dan **PostgreSQL** (`lib/auth.ts` dan `app/api/auth/[...all]/route.ts`).

- **Metode autentikasi**: Email dan kata sandi (`emailAndPassword.enabled: true`) melalui Server Actions (`app/masuk/actions.ts`) dan Route Handler `app/api/auth/[...all]/route.ts`.
- **Manajemen sesi database**:
  - Sesi disimpan pada tabel `session` (`model Session` di `prisma/schema.prisma`) dengan masa berlaku bawaan **7 hari (`Max-Age=604800`)**.
  - Token sesi dikirim ke browser melalui cookie `better-auth.session_token` dengan atribut **`HttpOnly; SameSite=Lax; Path=/`** (plugin `nextCookies()` dipasang sebagai elemen terakhir di `plugins` agar Server Actions meneruskan header `Set-Cookie` ke Next.js App Router).
  - Saat pengguna keluar (`keluar` → `auth.api.signOut`), sesi dicabut di basis data dan cookie dihapus (`Max-Age=0`).
- **Hashing kata sandi**: Menggunakan fungsi hash bawaan Better Auth **`scrypt`** dengan batas panjang kata sandi **`minPasswordLength: 8`** dan **`maxPasswordLength: 128`** (divalidasi di konfigurasi Better Auth maupun skema Zod `SkemaDaftar` dan `SkemaMasuk`).
- **Pencegahan enumerasi akun saat masuk**: Server Action `masuk` selalu mengembalikan pesan netral `"Email atau kata sandi salah."` baik ketika validasi Zod gagal maupun ketika Better Auth melempar `isAPIError`.
- **Pembuatan akun `ADMIN`**: Tidak ada opsi pilih peran pada formulir publik. Promosi peran dilakukan secara *out-of-band* oleh administrator sistem melalui skrip CLI `prisma/jadikan-admin.ts` (`npx tsx prisma/jadikan-admin.ts admin@contoh.test`) yang memakai `PrismaPg` + `PrismaClient` dari `generated/prisma/client`.
- **Proteksi eskalasi peran (`input: false`)**:
  - Di `lib/auth.ts`, kolom tambahan `user.additionalFields.role` didefinisikan dengan `type: ["PENGGUNA", "ADMIN"]`, `defaultValue: "PENGGUNA"`, `required: false`, dan **`input: false`**.
  - Di `app/masuk/actions.ts`, skema Zod hanya menerima `name`, `email`, dan `password` sehingga kunci ekstra seperti `role` otomatis dibuang.
  - Pada lapisan API langsung (`POST /api/auth/sign-up/email`), payload JSON yang mencoba menyisipkan `"role": "ADMIN"` tetap menghasilkan pengguna dengan peran `"PENGGUNA"`.

---

## 2. Matriks Akses

Matriks akses berbasis peran (*Role-Based Access Control* / RBAC) didefinisikan secara terpusat dan murni tanpa dependensi server di `lib/otorisasi.ts` menggunakan prinsip ***deny-by-default*** (salinan matriks akses juga terdokumentasi di `docs/keamanan.md`).

### Tabel Izin `resource:aksi`

| Resource : Aksi | Tamu (Belum Masuk) | `PENGGUNA` | `ADMIN` | Catatan Kepemilikan / Cakupan |
| :--- | :---: | :---: | :---: | :--- |
| Katalog publik (`GET /shop`, `GET /api/v1/komponen`, `GET /api/v1/komponen/[id]`) | Boleh | Boleh | Boleh | Publik (*read-only*) |
| `komponen:buat` (`POST` form / Server Action `buatItem`, `tambahKomponenAdmin`, `simpanKomponen`) | Tolak (`401` / redirect) | Boleh | Boleh | `pemilikId` selalu diisi `p.id` dari sesi server |
| Baca daftar kelola (`daftarKomponenMilik` di `/admin`) | Tolak (redirect `/masuk`) | Milik sendiri | Semua | Difilter via `cakupanKomponen(p)` |
| Ubah & hapus komponen (`PATCH`/`DELETE /api/v1/komponen/[id]`, `hapusItem`, `editKomponenAdmin`, `toggleStokKomponen`) | Tolak (`401`) | Milik sendiri (`404` jika milik orang lain) | Semua | Difilter via `{ id, ...cakupanKomponen(p) }` |
| `komponen:kelola-semua` | Tolak | Tolak | Boleh | Mengembalikan `{}` pada `cakupanKomponen(p)` |
| `pengguna:lihat` (`GET /api/v1/pengguna`) | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | Mengembalikan DTO minimal `{ id, name, email, role }` |
| `pengguna:ubah-peran` | Tolak (`401`) | Tolak (`403`) | Boleh | Dibatasi khusus `ADMIN` |

### Aturan Kepemilikan (`pemilikId`) & Kode Status Penolakan

- **Aturan kepemilikan**: Model `Komponen` memiliki kolom relasi `pemilikId String?` (`@relation(fields: [pemilikId], references: [id], onDelete: Cascade)` dengan indeks `@@index([pemilikId])`). Setiap pembuatan komponen melalui `buatKomponenMilik(p, data)` wajib mengisi `pemilikId: p.id` dari sesi server, bukan dari input klien. Fungsi `cakupanKomponen(p)` mengembalikan `{}` untuk `ADMIN` (`komponen:kelola-semua`) dan `{ pemilikId: p.id }` untuk `PENGGUNA`.
- **Kode status penolakan (RFC 9457 `application/problem+json`)**:
  - **`401 Unauthorized`**: Pengguna belum terautentikasi (`ambilSesi()` bernilai `null`).
  - **`403 Forbidden`**: Pengguna sudah masuk, tetapi tidak memiliki izin peran (contoh: `PENGGUNA` mengakses `GET /api/v1/pengguna`).
  - **`404 Not Found`**: Pengguna mencoba membaca/mengubah/menghapus objek dengan `id` yang tidak ada **atau** dimiliki pengguna lain (IDOR), sehingga keberadaan ID milik orang lain tidak dibocorkan.

---

## 3. Penegakan di Server

Seluruh pemeriksaan otorisasi ditegakkan di sisi server melalui Data Access Layer (`lib/dal.ts` dengan `import "server-only"`, dibungkus `cache` dari React agar `auth.api.getSession` hanya dipanggil sekali per permintaan).

### Daftar Pintu Masuk & Lapisan Pemeriksaan

| Pintu Masuk | Jenis | Lapisan Sesi | Lapisan Izin (`boleh`) | Lapisan Kepemilikan (`cakupanKomponen`) |
| :--- | :--- | :--- | :--- | :--- |
| `/admin` (`app/admin/page.tsx`) | Server Component | `proxy.ts` (optimistik) + `sesiWajib()` (DAL) | Semua pengguna terautentikasi | `daftarKomponenMilik(p)` |
| `/shop/tambah` (`app/shop/tambah/page.tsx`) | Server Component | `proxy.ts` (optimistik) + `sesiWajib()` (DAL) | `komponen:buat` | `pemilikId: p.id` saat simpan |
| `/account` & `/api/account/*` | Client + Route Handler | `proxy.ts` + `ambilSesi()` (`401`) | Pengguna sendiri | `where: { userId: p.id }` |
| `buatItem` & `tambahKomponenAdmin` (`app/admin/actions.ts`) | Server Action | `ambilSesi()` | `boleh(p, "komponen:buat")` | `buatKomponenMilik(p, data)` |
| `hapusItem` & `hapusKomponenAdmin` (`app/admin/actions.ts`) | Server Action | `ambilSesi()` | — | `hapusKomponenMilik(p, id)` (`deleteMany` + cakupan) |
| `editKomponenAdmin` & `toggleStokKomponen` (`app/admin/actions.ts`) | Server Action | `ambilSesi()` | — | `findFirst` / `updateMany` + `cakupanKomponen(p)` |
| `simpanKomponen`, `ubahKomponen`, `hapusKomponen` (`app/shop/actions.ts`) | Server Action | `ambilSesi()` | `boleh(p, "komponen:buat")` | `buatKomponenMilik` / `cakupanKomponen` / `hapusKomponenMilik` |
| `PATCH` & `DELETE /api/v1/komponen/[id]` | Route Handler | `ambilSesi()` → `401` | — | `cakupanKomponen(p)` → `404` bila bukan milik sendiri |
| `GET /api/v1/pengguna` | Route Handler | `ambilSesi()` → `401` | `boleh(p, "pengguna:lihat")` → `403` | — (DTO minimal `{ id, name, email, role }`) |

### Peran Optimistik `proxy.ts` dan Hasil Uji Cookie Palsu

Berkas `proxy.ts` (Next.js 16) hanya menjalankan pemeriksaan **optimistik** memakai `getSessionCookie(request)` dari `better-auth/cookies` untuk matcher `["/admin/:path*", "/account/:path*", "/shop/tambah"]` (tidak menyertakan `/masuk` maupun `/api/auth` untuk mencegah loop pengalihan). Karena `proxy.ts` tidak memverifikasi token ke basis data, penegakan keamanan sejati tetap dilakukan oleh `sesiWajib()` di `lib/dal.ts`.

Hasil pengujian langsung dengan `curl`:
```http
# 1. Tamu tanpa cookie ke /admin -> ditolak oleh proxy.ts
HTTP/1.1 307 Temporary Redirect
location: /masuk

# 2. Cookie palsu (better-auth.session_token=cookie_palsu_tidak_valid) ke /admin
#    Lolos proxy.ts optimistik, tetapi TETAP ditolak oleh sesiWajib() di DAL!
HTTP/1.1 307 Temporary Redirect
location: /masuk

# 3. Sesi valid (a@contoh.test) ke /admin
HTTP/1.1 200 OK
```

---

## 4. Bukti Uji Akses Tidak Sah

### Tabel 10 Skenario Uji Otomatis (Vitest)

| No | Berkas Uji | Target | Aktor / Sesi | Hasil Diharapkan | Status |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `tests/api/akses-komponen.test.ts` | `DELETE /api/v1/komponen/[id]` | Tanpa sesi (`null`) | HTTP `401`, baris DB tetap `1` | **LULUS** |
| 2 | `tests/api/akses-komponen.test.ts` | `DELETE /api/v1/komponen/[id]` | Pengguna B (IDOR) | HTTP `404`, baris DB tetap `1` | **LULUS** |
| 3 | `tests/api/akses-komponen.test.ts` | `DELETE /api/v1/komponen/[id]` | Pemilik A | HTTP `204`, baris DB menjadi `0` | **LULUS** |
| 4 | `tests/api/akses-komponen.test.ts` | `DELETE /api/v1/komponen/[id]` | `ADMIN` | HTTP `204`, baris DB menjadi `0` | **LULUS** |
| 5 | `tests/api/akses-komponen.test.ts` | `GET /api/v1/pengguna` | Tanpa sesi (`null`) | HTTP `401` (`problem+json`) | **LULUS** |
| 6 | `tests/api/akses-komponen.test.ts` | `GET /api/v1/pengguna` | `PENGGUNA` A | HTTP `403` (`problem+json`) | **LULUS** |
| 7 | `tests/api/akses-komponen.test.ts` | `GET /api/v1/pengguna` | `ADMIN` | HTTP `200`, DTO tanpa `password` | **LULUS** |
| 8 | `tests/aksi/hapus-komponen.test.ts` | Server Action `hapusItem` | Tanpa sesi (`null`) | Pesan `"Silakan masuk terlebih dahulu."`, baris tetap `1` | **LULUS** |
| 9 | `tests/aksi/hapus-komponen.test.ts` | Server Action `hapusItem` | Pengguna B (IDOR) | Pesan `"Item tidak ditemukan."`, baris tetap `1` | **LULUS** |
| 10 | `tests/aksi/hapus-komponen.test.ts` | Server Action `hapusItem` | Pemilik A | Pesan `"Item berhasil dihapus."`, baris menjadi `0` | **LULUS** |

### Keluaran `npx vitest run` (10 Skenario Modul 10 Lulus, 30 Total Lulus)

```text
 RUN  v5.1.2 D:/KULIAH/5/project/shiinalab-pcbuilder

 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > DELETE /api/v1/komponen/[id]: tanpa sesi ditolak dengan 401 477ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > DELETE /api/v1/komponen/[id]: pengguna lain B (IDOR) ditolak dengan 404 29ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > DELETE /api/v1/komponen/[id]: pemilik A berhasil menghapus dengan 204 23ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > DELETE /api/v1/komponen/[id]: ADMIN berhasil menghapus dengan 204 23ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > GET /api/v1/pengguna: tanpa sesi ditolak dengan 401 19ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > GET /api/v1/pengguna: PENGGUNA A ditolak dengan 403 20ms
 ✓ tests/api/akses-komponen.test.ts > Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna) > GET /api/v1/pengguna: ADMIN diizinkan dengan 200 24ms
 ✓ tests/aksi/hapus-komponen.test.ts > Server Action hapusItem (Otorisasi & Anti-IDOR) > hapusItem: tanpa sesi ditolak dan baris tetap utuh 345ms
 ✓ tests/aksi/hapus-komponen.test.ts > Server Action hapusItem (Otorisasi & Anti-IDOR) > hapusItem: pengguna lain B (IDOR) mendapat pesan 'Item tidak ditemukan.' dan baris tetap utuh 28ms
 ✓ tests/aksi/hapus-komponen.test.ts > Server Action hapusItem (Otorisasi & Anti-IDOR) > hapusItem: pemilik A berhasil menghapus dan sisa baris menjadi 0 26ms

 Test Files  2 passed (2)
      Tests  10 passed (10)
```

Keluaran penuh seluruh berkas uji proyek (Modul 9 + Modul 10):
```text
 Test Files  6 passed (6)
      Tests  30 passed (30)
```

### Keluaran Uji Regresi IDOR (Saat `cakupanKomponen` Dilepas Sementara Menjadi `{}`)

Untuk membuktikan bahwa pengujian benar-benar menangkap celah IDOR jika filter kepemilikan terhapus, `cakupanKomponen` diubah sementara agar selalu mengembalikan `{}` lalu `npx vitest run` dijalankan kembali:

```text
 × tests/api/akses-komponen.test.ts > DELETE /api/v1/komponen/[id]: pengguna lain B (IDOR) ditolak dengan 404
   → expected 204 to be 404 // Object.is equality

 × tests/aksi/hapus-komponen.test.ts > hapusItem: pengguna lain B (IDOR) mendapat pesan 'Item tidak ditemukan.' dan baris tetap utuh
   → expected 'Item berhasil dihapus.' to be 'Item tidak ditemukan.' // Object.is equality

 FAIL  tests/api/akses-komponen.test.ts
AssertionError: expected 204 to be 404 // Object.is equality
- Expected: 404
+ Received: 204

 Test Files  2 failed (2)
      Tests  2 failed | 8 passed (10)
```
Setelah bukti regresi dicatat, `cakupanKomponen` dikembalikan seperti semula dan seluruh 30 tes kembali lulus (`npx tsc --noEmit` dan `npm run lint` juga bersih tanpa galat).

### Keluaran `curl -i` untuk `GET /api/v1/pengguna` (`401`, `403`, `200`)

**1. Tanpa Cookie (`401 Unauthorized`):**
```http
HTTP/1.1 401 Unauthorized
content-type: application/problem+json

{"type":"https://shiinalab.local/problems/unauthorized","title":"Unauthorized","status":401,"detail":"Silakan masuk terlebih dahulu untuk mengakses daftar pengguna.","instance":"/api/v1/pengguna"}
```

**2. Cookie Sesi `PENGGUNA` (`a@contoh.test` — `403 Forbidden`):**
```http
HTTP/1.1 403 Forbidden
content-type: application/problem+json

{"type":"https://shiinalab.local/problems/forbidden","title":"Forbidden","status":403,"detail":"Hanya ADMIN yang berhak melihat daftar pengguna.","instance":"/api/v1/pengguna"}
```

**3. Cookie Sesi `ADMIN` (`admin@contoh.test` — `200 OK`):**
```http
HTTP/1.1 200 OK
content-type: application/json

{"data":[{"id":"gPZuvZjWXgUyPUWVWKWOKX6f4v0XB9o7","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"jVrkxZcHFL37P5r6QI620o3NN53QI956","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"jSSink0lq316WMPIlBtP4XJ5x20ENr3H","name":"Admin Utama","email":"admin@contoh.test","role":"ADMIN"},{"id":"IbtoZ8sgOLPuAYl8AE8wjkNQA44CrO1j","name":"Penyerang","email":"injeksi@contoh.test","role":"PENGGUNA"}]}
```

### Keluaran Uji Injeksi Peran (`"role": "ADMIN"`) & Cookie `HttpOnly` (Token Disensor)

Permintaan `POST http://localhost:3000/api/auth/sign-up/email` dengan payload `{"name":"Penyerang","email":"injeksi@contoh.test","password":"Password123!","role":"ADMIN"}`:
```http
HTTP/1.1 200 OK
content-type: application/json
set-cookie: better-auth.session_token=<REDACTED>; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax

{"token":"<REDACTED>","user":{"name":"Penyerang","email":"injeksi@contoh.test","emailVerified":false,"image":null,"role":"PENGGUNA","id":"IbtoZ8sgOLPuAYl8AE8wjkNQA44CrO1j"}}
```
Nilai `role` tetap **`"PENGGUNA"`** meskipun klien mengirim `"role": "ADMIN"`, membuktikan proteksi `input: false` berfungsi. Saat logout (`POST /api/auth/sign-out`), server mengembalikan `set-cookie: better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`.

---

## 5. Keputusan Teknis

1. **Mengapa memilih Better Auth 1.x dibanding Auth.js v5?**
   - **Dukungan native Next.js 16 + Prisma 7**: Better Auth 1.x menyediakan `prismaAdapter`, `toNextJsHandler`, `nextCookies()`, dan `getSessionCookie` untuk `proxy.ts` secara *out-of-the-box* tanpa konfigurasi beta/eksperimental.
   - **Sesi database & pencabutan instan**: Sesi tersimpan di PostgreSQL (`Session`), sehingga logout atau pencabutan sesi langsung berlaku tanpa menunggu JWT kedaluwarsa.
   - **Keamanan field tambahan (`input: false`) & `emailAndPassword` terintegrasi**: Auth.js v5 membatasi `CredentialsProvider` dengan sesi database dan mewajibkan penulisan alur hashing/registrasi manual, sedangkan Better Auth menyediakan hashing `scrypt`, validasi panjang sandi, serta proteksi mass-assignment `input: false` secara bawaan.
2. **Mengapa memilih status `404 Not Found` dibanding `403 Forbidden` untuk akses objek milik pengguna lain (IDOR)?**
   - Mengembalikan `403` memberi tahu penyerang bahwa *ID tersebut benar-benar ada di basis data* (kebocoran eksistensi / *resource enumeration*), sedangkan `404` menyamakan respons antara ID yang tidak ada dan ID milik pengguna lain.
   - Selain itu, filter kepemilikan `{ id, ...cakupanKomponen(p) }` langsung digabungkan ke dalam kueri Prisma (`findFirst` / `deleteMany`), sehingga secara alami objek di luar cakupan menghasilkan `null` / `count === 0` → `404 Not Found`.

---

## 6. Kendala dan Penyelesaian

1. **Konflik *optional peer dependency* saat memasang `better-auth`**:
   - *Kendala*: `npm install better-auth` gagal dengan `ERESOLVE` karena `vitest@5.1.2` memiliki `peerOptional @types/node@"^22 || >=24"` sementara proyek memakai `@types/node@20`.
   - *Penyelesaian*: Menggunakan `npm install better-auth --legacy-peer-deps` sehingga `better-auth@1.7.30` terpasang tanpa merusak dependensi existing.
2. **CLI `npx auth@latest generate` & `import "server-only"`**:
   - *Kendala*: `lib/prisma.ts` mengimpor `"server-only"` yang tidak bisa dijalankan langsung di konteks CLI Node.
   - *Penyelesaian*: Melepas sementara baris `import "server-only"` di `lib/prisma.ts` saat menjalankan `npx auth@latest generate --yes`, lalu mengembalikannya segera setelah skema selesai di-generate.
3. **Cache `.next/types` lama setelah menghapus route auth kustom**:
   - *Kendala*: `npx tsc --noEmit` sempat melaporkan `TS2307` pada `.next/types/validator.ts` yang masih mereferensikan route lama `app/api/auth/login|logout|register`.
   - *Penyelesaian*: Menghapus `.next/types` dan menjalankan `npx next typegen`, sehingga `tsc --noEmit` lulus dengan 0 galat.
4. **ESLint memindai folder `generated/prisma`**:
   - *Kendala*: `npm run lint` melambat dan memindai berkas Prisma Client hasil generate, serta terdapat 10 galat `no-explicit-any` lama pada `scripts/test-crypto.ts`.
   - *Penyelesaian*: Menambahkan `"generated/**"` ke `globalIgnores` pada `eslint.config.mjs` dan mengganti `any` menjadi `unknown` di `scripts/test-crypto.ts`, sehingga `npm run lint` selesai dengan 0 galat.

---

## 7. Catatan Pemanfaatan AI dan Cara Verifikasinya

- **Pemanfaatan AI**: Agen Antigravity digunakan untuk mengadaptasi rangkaian implementasi Modul 10 ke domain proyek **ShiinaLab PC Builder** (`Komponen` & `/api/v1/komponen/[id]`), memigrasikan auth kustom ke Better Auth 1.x (`lib/auth.ts`, `app/masuk/actions.ts`, `lib/dal.ts`, `lib/otorisasi.ts`, `proxy.ts`), menegakkan proteksi otorisasi pada seluruh Server Actions dan Route Handlers, serta menyusun 10 skenario pengujian otomatis Vitest dan dokumen teknis ini.
- **Cara Verifikasi**:
  1. Verifikasi migrasi DB dev (`shiinalab_db`) & uji (`produk_test`) serta `GET /api/auth/get-session` mengembalikan `null` (`200 OK`).
  2. Verifikasi alur pendaftaran 3 akun uji (`a@contoh.test`, `b@contoh.test`, `admin@contoh.test`), promosi `ADMIN` via `prisma/jadikan-admin.ts`, atribut cookie `HttpOnly` saat login/logout, dan uji injeksi `role: "ADMIN"` via `curl`.
  3. Verifikasi `proxy.ts` dan DAL `sesiWajib()` dengan permintaan tanpa cookie dan cookie palsu (`307` ke `/masuk`).
  4. Verifikasi `GET /api/v1/pengguna` via `curl -i` menghasilkan `401`, `403`, dan `200`.
  5. Verifikasi otomatis dengan `npx vitest run` (**30/30 lulus**, termasuk **10/10 uji Modul 10**), uji regresi IDOR sementara (terbukti gagal `expected 204 to be 404`), `npx tsc --noEmit` (**0 galat**), dan `npm run lint` (**0 galat**).
