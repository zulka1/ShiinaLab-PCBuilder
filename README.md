# ShiinaLab — PC Builder & Parts Store (`v0.3`)

ShiinaLab adalah platform aplikasi web modern untuk membantu pengguna merencanakan rakitan PC, memeriksa kompatibilitas dasar antarkomponen, mengonversi estimasi harga secara real-time, serta mengelola katalog komponen secara aman dalam satu alur terpadu.

Proyek ini dikembangkan berkelanjutan sebagai proyek terintegrasi lintas mata kuliah: **Pengembangan Aplikasi Web (PAW)**, **Kriptografi**, dan **Keamanan Komputasi dan Siber (KKS)**.

---

## Perkembangan Fitur: `v0.1` → `v0.2` → `v0.3`

### Milestone 1 (`v0.1`)
- Prototipe antarmuka PC Builder & katalog responsif menggunakan Next.js App Router, Tailwind CSS 4, dan uji aksesibilitas Lighthouse.

### Milestone 2 (`v0.2`)
- Integrasi database persisten **PostgreSQL** via **Prisma ORM 7** dengan relasi 1:N (`Komponen` ↔ `Ulasan`), operasi CRUD lengkap via Server Actions, validasi server Zod, transaksi atomik `$transaction`, serta enkripsi **AEAD AES-256-GCM + HKDF** (`lib/crypto.ts`).

### Milestone 3 (`v0.3` — Saat Ini)
1. **RESTful API v1 & Standar Galat RFC 9457:** 9 endpoint REST di `app/api/v1/` (`komponen`, `komponen/[id]`, `komponen/[id]/ulasan`, `kurs`, `pengguna`, `rakitan/tanda-tangan`, `rakitan/verifikasi`) dengan respons kesalahan seragam `application/problem+json` (`lib/api-problem.ts`) dan dokumentasi **OpenAPI 3.1.0** (`docs/api/openapi.yaml`).
2. **Integrasi Layanan Eksternal (Frankfurter API):** Konversi harga komponen PC (IDR ↔ USD/EUR) melalui `lib/eksternal/kurs.ts` & `GET /api/v1/kurs` dengan timeout ketat, validasi Zod, indikator loading, serta *graceful fallback* ke IDR bila layanan eksternal gagal (`503`/timeout).
3. **Autentikasi, RBAC, & Perlindungan Kepemilikan Data (IDOR):** Implementasi **Better Auth v1.7.30** (`lib/auth.ts`) dengan dua peran (`PENGGUNA` & `ADMIN`), kebijakan *deny-by-default* (`lib/otorisasi.ts`), pemeriksaan sesi & cakupan kepemilikan di Data Access Layer (`lib/dal.ts`), Server Actions, dan Route Handlers (`401`/`403`/`404` anti-enumerasi).
4. **Evaluasi & Mitigasi OWASP Top 10:2025:** Penutupan 6 kategori risiko (**A01** IDOR, **A02** Security Headers, **A03** Supply Chain, **A05** SQLi & XSS, **A07** Brute-force Rate Limiting, **A09** Structured Security Logging) terdokumentasi di `docs/keamanan.md` dan `docs/bukti/`.
5. **Kriptografi Kunci Publik & Manajemen Kunci (Ed25519):** Penandatanganan dan verifikasi integritas *Manifest Rakitan PC* menggunakan **Ed25519** (`lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`) serta pengelolaan siklus hidup kunci (`ACTIVE` → `VERIFY_ONLY` → `REVOKED` → `DESTROYED`) di `lib/crypto-key-manager.ts`.
6. **Hardening Jaringan, Deteksi, & Respons Insiden (KKS):** Segmentasi jaringan internal Docker (`docker-compose.yml`), terminasi TLS 1.2/1.3 + HSTS (`Caddyfile`), aturan deteksi log keamanan (`security/detection/`), backup/restore terverifikasi (`scripts/backup-restore-pg.sh`), serta playbook & BCP (`security/playbooks/`, `security/bcp.md`).

---

## Teknologi yang Digunakan

- **Framework:** Next.js 16 (App Router, React Server Components, Server Actions, Route Handlers)
- **Frontend & UI:** React 19, Tailwind CSS 4
- **Bahasa Pemrograman:** TypeScript 5
- **Database & ORM:** PostgreSQL 16/18, Prisma ORM 7 (`@prisma/adapter-pg`)
- **Validasi & Spesifikasi API:** Zod 4, OpenAPI 3.1.0 (`docs/api/openapi.yaml`), RFC 9457 Problem Details
- **Autentikasi & Keamanan:** Better Auth v1.7.30, RBAC + DAL, Rate Limiting, Structured JSON Security Logging (`lib/log-keamanan.ts`)
- **Kriptografi:** Node.js `node:crypto` (AES-256-GCM + HKDF-SHA256, Ed25519 RFC 8032, Argon2id)
- **Pengujian Otomatis:** Vitest v5.1.2

---

## Struktur Utama Repository

```text
shiinalab-pcbuilder/
├── app/
│   ├── api/
│   │   ├── auth/[...all]/              # Endpoint Better Auth (login, daftar, sesi, rate limit)
│   │   └── v1/
│   │       ├── komponen/               # GET, POST /api/v1/komponen
│   │       │   └── [id]/               # GET, PATCH, DELETE + /ulasan
│   │       ├── kurs/                   # GET /api/v1/kurs (Frankfurter API)
│   │       ├── pengguna/               # GET /api/v1/pengguna (khusus ADMIN)
│   │       └── rakitan/                # POST /tanda-tangan & /verifikasi (Ed25519)
│   ├── admin/actions.ts, shop/actions.ts # Server Actions terproteksi sesi & kepemilikan
│   ├── admin/, builder/, shop/, masuk/ # Antarmuka utama ShiinaLab PC Builder
├── lib/
│   ├── api-problem.ts                  # Helper RFC 9457 Problem Details
│   ├── auth.ts, sesi.ts, dal.ts, otorisasi.ts  # Autentikasi, RBAC, & Data Access Layer
│   ├── eksternal/kurs.ts               # Klien Frankfurter API (timeout + Zod + fallback)
│   ├── log-keamanan.ts                 # Audit log JSON terstruktur + penyamaran PII
│   ├── crypto.ts                       # AEAD AES-256-GCM + HKDF (Tugas 2)
│   └── crypto-pubkey.ts, crypto-key-store.ts, crypto-key-manager.ts # Ed25519 & Key Lifecycle
├── docs/
│   ├── api/openapi.yaml                # Spesifikasi OpenAPI 3.1.0
│   ├── keamanan.md                     # Matriks akses, OWASP Top 10:2025, & risiko residual
│   ├── bukti/                          # Bukti pengujian keamanan sebelum–sesudah (A01–A09)
│   ├── Pemrograman-aplikasi-dan-web/Tugas3/  # Laporan & Checkpoint PAW v0.3
│   └── Kriptografi/Tugas3/             # KEPUTUSAN.md & Checkpoint Kriptografi v0.3
├── security/                           # Artefak KKS (firewall, TLS, secrets, detection, playbook, BCP)
├── tests/                              # 9 file uji Vitest (API, aksi, eksternal, IDOR, kriptografi)
├── docker-compose.yml & Caddyfile      # Segmentasi jaringan internal + TLS 1.2/1.3 & HSTS
└── .env.example                        # Contoh variabel lingkungan tanpa rahasia
```

---

## Panduan Menjalankan & Menguji Produk

### 1. Prasyarat
- Node.js 20.x atau lebih baru
- PostgreSQL 16+ aktif (lokal atau Docker Compose)

### 2. Konfigurasi Lingkungan (`.env`)
Salin `.env.example` menjadi `.env` (jangan pernah commit `.env` ke Git) lalu isi variabel berikut:
- `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `EXCHANGE_RATE_API_URL` (default: `https://api.frankfurter.dev/v1/latest`)
- `APP_ENCRYPTION_KEY`, `SIGNING_KEY_ID`, `SIGNING_PRIVATE_KEY`, `SIGNING_PUBLIC_KEY`

### 3. Instalasi, Migrasi, & Jalankan Aplikasi
```bash
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```
Aplikasi berjalan di `http://localhost:3000`.

### 4. Pengujian Otomatis & Pemeriksaan Build
```bash
npm run test:run                                   # 10 file uji Vitest (51/51 lulus)
npx tsx scripts/latihan-pekan9-ed25519.ts          # Verifikasi tanda tangan digital Ed25519
npx tsx security/detection/simulasi-deteksi.ts     # Simulasi 3 aturan deteksi keamanan KKS
npx tsc --noEmit                                   # Pemeriksaan tipe TypeScript
npm run lint                                       # Pemeriksaan ESLint
npm run build                                      # Build produksi Next.js
```

---

## Dokumentasi & Bukti Milestone 3 (`v0.3`)
- **Laporan Lengkap PAW Tugas 3 (`v0.3`):** [docs/Pemrograman-aplikasi-dan-web/Tugas3/laporan-tugas-3-v0.3.md](docs/Pemrograman-aplikasi-dan-web/Tugas3/laporan-tugas-3-v0.3.md)
- **Spesifikasi OpenAPI 3.1.0:** [docs/api/openapi.yaml](docs/api/openapi.yaml)
- **Keamanan, Matriks Akses, OWASP Top 10:2025, & Risiko Residual:** [docs/keamanan.md](docs/keamanan.md)
- **Keputusan Kriptografi & Manajemen Kunci:** [docs/Kriptografi/Tugas3/KEPUTUSAN.md](docs/Kriptografi/Tugas3/KEPUTUSAN.md)
- **Laporan Tugas 2 (`v0.2`):** [docs/Pemrograman-aplikasi-dan-web/Tugas2/pengujian-paw-v0.2.md](docs/Pemrograman-aplikasi-dan-web/Tugas2/pengujian-paw-v0.2.md)
