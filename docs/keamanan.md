# Kebijakan Keamanan & Matriks Akses — ShiinaLab PC Builder

Dokumen ini merangkum arsitektur autentikasi, matriks kontrol akses berbasis peran (RBAC), aturan kepemilikan data, dan lapisan penegakan keamanan (*defense-in-depth*) pada aplikasi **ShiinaLab PC Builder**.

## 1. Prinsip Dasar
- **Deny-by-default**: Setiap izin aksi didefinisikan secara eksplisit di `lib/otorisasi.ts`. Peran yang tidak terdaftar pada matriks `IZIN` otomatis ditolak.
- **Pemetaan peran aman**: Di `lib/dal.ts`, peran pengguna yang bukan `"ADMIN"` selalu dipetakan menjadi `"PENGGUNA"`.
- **Anti-eskalasi peran**: Kolom `role` pada Better Auth disetel `input: false` (`lib/auth.ts`) dan tidak pernah diterima dari input formulir maupun payload API publik. Promosi `ADMIN` hanya dilakukan melalui skrip server `prisma/jadikan-admin.ts`.
- **Anti-enumerasi (IDOR)**: Upaya mengubah atau menghapus objek milik pengguna lain mengembalikan `404 Not Found` (bukan `403`), sehingga keberadaan ID milik akun lain tidak dibocorkan.

## 2. Matriks Akses RBAC (`lib/otorisasi.ts`)

| Resource : Aksi | Tamu (Belum Masuk) | `PENGGUNA` | `ADMIN` | Cakupan Kepemilikan (`cakupanKomponen`) |
| :--- | :---: | :---: | :---: | :--- |
| Katalog publik (`GET /shop`, `GET /api/v1/komponen`, `GET /api/v1/komponen/[id]`) | Boleh | Boleh | Boleh | Publik (*read-only*) |
| `komponen:buat` | Tolak (`401` / redirect) | Boleh | Boleh | `pemilikId` selalu diambil dari `p.id` sesi |
| Baca daftar kelola (`/admin` → `daftarKomponenMilik`) | Tolak (redirect `/masuk`) | Milik sendiri | Semua | `{ pemilikId: p.id }` vs `{}` |
| Ubah / hapus komponen (`PATCH`/`DELETE /api/v1/komponen/[id]`, Server Action mutasi) | Tolak (`401`) | Milik sendiri (`404` jika milik lain) | Semua | `{ id, ...cakupanKomponen(p) }` |
| `komponen:kelola-semua` | Tolak | Tolak | Boleh | Mengembalikan `{}` |
| `pengguna:lihat` (`GET /api/v1/pengguna`) | Tolak (`401`) | Tolak (`403`) | Boleh (`200`) | DTO minimal `{ id, name, email, role }` |
| `pengguna:ubah-peran` | Tolak (`401`) | Tolak (`403`) | Boleh | Khusus `ADMIN` |

## 3. Lapisan Pertahanan
1. **Proxy Optimistik (`proxy.ts`)**: Memeriksa keberadaan cookie sesi Better Auth (`getSessionCookie`) untuk mengalihkan tamu secara cepat ke `/masuk` pada rute `["/admin/:path*", "/account/:path*", "/shop/tambah"]`.
2. **Data Access Layer (`lib/dal.ts`, `server-only`)**: Memverifikasi sesi sebenarnya ke PostgreSQL via `auth.api.getSession` (dibungkus `React.cache`), menolak cookie palsu atau sesi kedaluwarsa.
3. **Layanan Domain (`lib/layanan/komponen.ts`, `server-only`)**: Seluruh kueri baca/tulis/hapus komponen terproteksi selalu menggabungkan `cakupanKomponen(p)` ke dalam klausa `where` Prisma.
4. **Pengujian Regresi Otomatis (`tests/api/akses-komponen.test.ts` & `tests/aksi/hapus-komponen.test.ts`)**: 10 skenario Vitest memastikan tidak ada celah `401`/`403`/`404` maupun IDOR pada Route Handler dan Server Action.
