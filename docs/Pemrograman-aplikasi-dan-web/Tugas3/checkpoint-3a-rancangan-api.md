# Checkpoint 3A — Rancangan API dan OpenAPI

**Produk**: ShiinaLab PC Builder  
**Spesifikasi OpenAPI**: `docs/api/openapi.yaml` (OpenAPI 3.1.0)  
**Standar Respons Galat**: Problem Details RFC 9457 (`application/problem+json` via `lib/api-problem.ts`)

---

## 1. Daftar Endpoint yang Diturunkan dari Kebutuhan Produk

| No | Metode & Path | Kebutuhan Produk | Autentikasi / Peran | Status Code |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/v1/komponen` | Menjelajah, memfilter (`kategori`, `tersedia`, `hargaMin`, `hargaMax`, `q`), dan mempaginasi katalog komponen PC | Publik | `200`, `400`, `500` |
| 2 | `POST /api/v1/komponen` | Menambahkan komponen PC baru ke katalog | Terautentikasi (`PENGGUNA` / `ADMIN`) | `201` (+ `Location`), `400`, `409`, `422`, `500` |
| 3 | `GET /api/v1/komponen/[id]` | Melihat detail spesifikasi komponen PC | Publik | `200`, `400`, `404`, `500` |
| 4 | `PATCH /api/v1/komponen/[id]` | Memperbarui sebagian data komponen (harga, stok, deskripsi) | Pemilik (`PENGGUNA`) / `ADMIN` | `200`, `400`, `401`, `404`, `422`, `500` |
| 5 | `DELETE /api/v1/komponen/[id]` | Menghapus komponen dari katalog | Pemilik (`PENGGUNA`) / `ADMIN` | `204`, `400`, `401`, `404`, `500` |
| 6 | `GET /api/v1/komponen/[id]/ulasan` | Membaca daftar ulasan pengguna terkait komponen | Publik | `200`, `400`, `404`, `500` |
| 7 | `GET /api/v1/kurs` | Mengambil kurs konversi IDR ↔ USD/EUR/JPY untuk estimasi harga rakitan PC | Publik | `200`, `400`, `503` |
| 8 | `GET /api/v1/pengguna` | Melihat ringkasan daftar pengguna (DTO minimal) untuk manajemen | Khusus `ADMIN` | `200`, `401`, `403`, `500` |
| 9 | `ALL /api/auth/[...all]` | Endpoint autentikasi sesi, login, registrasi, dan logout (Better Auth) | Publik / Sesi | `200`, `401`, `429` |

---

## 2. Layanan Eksternal Pilihan & Alasannya

- **Layanan**: **Frankfurter API** (`https://api.frankfurter.dev/v1/latest`) — diimplementasikan di `lib/eksternal/kurs.ts` dan diekspos melalui `GET /api/v1/kurs`.
- **Alasan Pemilihan**:
  1. **Gratis & tanpa API key** sehingga aman untuk proyek individu tanpa risiko kebocoran kredensial eksternal.
  2. **Relevan dengan fungsi utama produk**: Harga komponen PC (GPU, CPU, motherboard) sangat sensitif terhadap nilai tukar USD/IDR; integrasi ini memungkinkan pengguna membandingkan estimasi biaya rakitan PC dalam mata uang asing secara langsung.
  3. **Dukungan fallback & timeout**: Permintaan dibatasi timeout ketat (`AbortSignal.timeout`) dan respons divalidasi dengan Zod sebelum dikirim ke UI; jika layanan sedang tidak tersedia (`503` / timeout), sistem mengembalikan `null` / fallback harga IDR tanpa menjatuhkan halaman.

---

## 3. Kontrak Antarmuka dengan Komponen Kriptografi & KKS

Seluruh komponen berjalan dalam satu ekosistem monorepo Next.js TypeScript (satu runtime Node.js 20+ dan satu database PostgreSQL):

1. **Antarmuka ke Modul Kriptografi (`lib/crypto.ts` & `lib/crypto-pubkey.ts`)**:
   - **Tugas 2 (AEAD)**: `enkripsiAEAD(plaintext, kunci?, aad?, tujuan)` dan `dekripsiAEAD(payload, kunci?, tujuan)` menggunakan AES-256-GCM + HKDF-SHA256 untuk melindungi data sensitif (*user vault* / catatan rakitan).
   - **Tugas 3 (Kunci Publik & Manajemen Kunci)**: Tanda tangan digital Ed25519 untuk menandatangani manifest/snapshot spesifikasi rakitan PC (`build manifest`) dan memverifikasi keasliannya pada endpoint API, dengan kunci privat dikelola di luar repository (`env`/file terisolasi) dan metadata versi kunci (`keyId`) untuk rotasi.
2. **Antarmuka ke Modul KKS (`lib/log-keamanan.ts`, `docker-compose.yml`, `security/`)**:
   - **Security Logging terstruktur (JSON per baris)**: Route Handlers dan Better Auth hooks memanggil `catatKejadian({ jenis, userId, email, itemId, rute, ip })` dengan penyamaran PII (`samarkanEmail`) agar log dapat dikumpulkan secara terpusat dan dipindai oleh aturan deteksi di `security/detection/`.
   - **Segmentasi & Proteksi Transport**: Aplikasi mendengarkan hanya pada jaringan internal Docker (tidak mempublikasikan port 3000/5432 ke publik) dan menerima trafik melalui reverse proxy ber-TLS 1.2/1.3.
