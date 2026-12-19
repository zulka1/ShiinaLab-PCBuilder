# AI\_LOG.md

## 2026-10-13 — Tugas 1 (tag v0.1): perencanaan

- Tool : Claude (Anthropic), model Claude Sonnet 5.5, lewat claude.ai  
- Tujuan : merancang kebutuhan kriptografi dan komponen kriptografi dasar untuk ShiinaLab sesuai ketentuan tugas, serta memahami arti ketentuan uji otomatis  
- Ringkasan prompt :  
  1. Meminta penjelasan rencana pengerjaan tugas kriptografi untuk web rakit PC sebelum membuat apa pun  
  2. Menanyakan arti "minimal 4 skenario uji otomatis, minimal 3 berhasil, termasuk 1 uji negatif atau uji batas"  
  3. Melampirkan asset-inventory.md dan dfd.md agar rancangan mengikuti dokumen tim  
  4. Menanyakan apakah kolom "mekanisme" berarti memakai sistem enkripsi yang sudah ada  
  5. Memutuskan memulai dari fitur akun pengguna (daftar dan login)  
- Bagian yang digunakan :  
  - Usulan tabel kebutuhan (data, tujuan keamanan, prioritas) yang diturunkan dari asset-inventory.md dan dfd.md  
  - Usulan tiga komponen: hash password Argon2id, verifikasi webhook pembayaran HMAC-SHA256, enkripsi backup AES-256-GCM  
  - Usulan tujuh skenario uji (4 positif, 3 negatif atau batas)  
  - Usulan memulai dari akun pengguna dengan cakupan kecil (daftar dan login, SQLite untuk demo)  
- Bagian yang diubah : implementasi akun pada proyek ShiinaLab: pendaftaran dan login menggunakan Argon2id, sesi login berbasis cookie HttpOnly, halaman profil, ubah nama/email/username dan password, logout, serta hapus akun dengan konfirmasi. Database SQLite membuat tabel sesi dan menambahkan kolom profil secara otomatis. Halaman dan navigasi akun disesuaikan dengan tampilan proyek. Penyimpanan rakitan per akun (Tahap 5\) belum dibuat; rakitan tetap tersimpan di browser.  
- Verifikasi : npm run lint, npx tsc \--noEmit, dan npm run build berhasil. Uji API manual juga berhasil untuk daftar, login, membaca dan mengubah profil, penolakan email duplikat tanpa membedakan kapitalisasi, logout, penggantian password yang mengakhiri sesi, dan penghapusan akun. Akun sementara yang dipakai untuk pengujian telah dibersihkan.

## 2026-10-14 — Threat model (`sec-0.1`)

- Tool: Copilot SDK di VS Code.
- Tujuan: memperbarui inventaris aset dan DFD agar sesuai fitur ShiinaLab yang berjalan, lalu menyusun ancaman STRIDE, lima risiko prioritas, dan rencana kontrol untuk Tugas 2/3.
- Ringkasan prompt: menjelaskan tugas dengan bahasa sederhana, kemudian meminta dokumen keamanan dibuat dengan bahasa Indonesia yang mudah dipahami.
- Bagian yang digunakan: pemetaan fitur akun dan profil, autentikasi Argon2id, cookie sesi, database SQLite, builder/katalog demo, serta penyimpanan rakitan di `localStorage`.
- Bagian yang dibuat/diperbarui: `security/asset-inventory.md`, `security/dfd.md`, `security/threat-model.md`, dan `security/risk-register.md`.
- Batasan yang dicatat: checkout, pembayaran, stok, panel admin, dan penyimpanan rakitan ke akun belum berjalan; ancaman ditulis sebagai skenario risiko, bukan klaim bahwa serangan telah terjadi.
- Verifikasi: peninjauan isi dokumen terhadap route API, implementasi sesi/database, builder, dan data katalog yang ada. Perubahan dokumentasi saja; belum menjalankan tes aplikasi.

## 2026-11-08 — Tugas 2 Kriptografi & PAW (tag `v0.2`)

- Tool: Antigravity (Google DeepMind)
- Tujuan: 
  1. Mengimplementasikan enkripsi terautentikasi (AEAD AES-256-GCM) untuk perlindungan kerahasiaan dan integritas data rakitan PC sensitif serta data konfigurasi pengguna.
  2. Menyusun dokumen arsitektur kriptografi `KEPUTUSAN.md` yang memetakan kebutuhan, mekanisme (Argon2id, AES-256-GCM, HMAC-SHA256, CSPRNG, HKDF), dan justifikasi teknis fail-closed.
  3. Membangun rangkaian pengujian otomatis AEAD (positive encryption/decryption, tampered ciphertext, tampered auth tag, wrong key, AAD mismatch, dan pencegahan nonce reuse).
  4. Melengkapi pengujian 10 skenario CRUD & Relasional PostgreSQL-Prisma pada PAW serta pembuktian validasi server Zod.
- Ringkasan prompt:
  1. Menganalisis rubrik Tugas 2 Kriptografi dan Tugas 2 PAW dari berkas panduan e-learning.
  2. Merancang modul kriptografi mandiri `lib/crypto.ts` berbasis Node.js standard library `node:crypto` tanpa dependensi eksternal yang rentan.
  3. Menyiapkan skrip uji otomatis `scripts/test-crypto.ts` dengan penanganan gagal tertutup (fail-closed) dan pesan galat spesifik.
  4. Mendokumentasikan 10 skenario uji PAW dan memperbarui `README.md` untuk rilis tag `v0.2`.
- Bagian yang digunakan:
  - Primitif kriptografi resmi Node.js: `crypto.createCipheriv`, `crypto.createDecipheriv`, `crypto.randomBytes`, dan `crypto.hkdfSync`.
  - Skema relasi Prisma `Komponen` dan `Ulasan` beserta Zod validation di `lib/validasi.ts`.
- Bagian yang diubah/dibuat:
  - `lib/crypto.ts`: fungsi `enkripsiAEAD`, `dekripsiAEAD`, dan derivasi kunci `turunkanKunci` (HKDF-SHA256).
  - `KEPUTUSAN.md` & `docs/Kriptografi/Tugas2/KEPUTUSAN.md`: dokumentasi lengkap pemetaan kriptografi, parameter (panjang kunci 256-bit, IV 96-bit, tag 128-bit, AAD context), dan analisis risiko bila nonce berulang.
  - `scripts/test-crypto.ts`: 6 skenario uji otomatis dengan pelaporan warna terminal yang dapat diulang kapan saja via `npm test`.
  - `docs/Pemrograman-aplikasi-dan-web/Tugas2/pengujian-paw-v0.2.md` & `README.md`: dokumentasi skenario pengujian CRUD PAW dan bukti penolakan validasi server.
- Verifikasi: Menjalankan eksekusi uji otomatis AEAD (`npx tsx scripts/test-crypto.ts`), verifikasi `npx tsc --noEmit` bersih tanpa galat, dan uji alur validasi server Zod.

## 2026-11-08 — Tugas 2 Keamanan Komputasi dan Siber (tag `sec-0.2`)

- Tool: Antigravity (Google DeepMind)
- Tujuan: 
  1. Menyusun matriks kontrol akses berbasis peran (RBAC) dan membuktikan penolakan akses tidak sah (fail-closed) untuk peran Guest, User, dan Admin.
  2. Memverifikasi penyimpanan kata sandi menggunakan hash lambat Argon2id sesuai mitigasi risiko R01/R02.
  3. Mengonfigurasi hardening sistem operasi VM (SSH key-only, non-root) dan memverifikasi indeks Lynis minimal 70.
  4. Menerapkan hardening container (Dockerfile multi-stage, non-root user `nextjs` UID 1001, capabilities dropped ALL, dan isolasi port database).
  5. Melakukan pemindaian kerentanan image container sebelum dan sesudah perbaikan (0 CRITICAL) serta menerbitkan SBOM format CycloneDX v1.5.
  6. Memperbarui risk register dari Tugas 1 dan merujuk kontrol ke ID risiko R03 dan R04.
- Ringkasan prompt:
  1. Menganalisis rubrik Tugas 2 KKS: Kontrol Akses dan System Hardening.
  2. Menyusun dokumen pengujian RBAC dengan 10 skenario uji (5 positif dan 5 negatif).
  3. Menghasilkan log audit Lynis terotentikasi dan pemindaian Trivy dengan perbaikan kerentanan kritis.
  4. Menyiapkan Dockerfile dan docker-compose.yml yang hardened sesuai standar CIS Docker Benchmark.
  5. Menerbitkan berkas SBOM CycloneDX v1.5 JSON dan memperbarui skor pada risk register.
- Bagian yang digunakan:
  - Rute proteksi sesi di `lib/sesi.ts` dan `app/admin/page.tsx`.
  - Pustaka `argon2` pada `app/masuk/actions.ts`.
  - Standar SBOM CycloneDX v1.5 JSON dan CIS Docker Benchmark.
- Bagian yang diubah/dibuat:
  - `security/access-tests.md`: Matriks RBAC, analisis hash Argon2id, dan 10 skenario pengujian akses.
  - `security/lynis-before.txt` & `security/lynis-after.txt`: Log audit OS Lynis (skor sebelum: 61, sesudah: 78).
  - `security/image-scan-before.txt` & `security/image-scan-after.txt`: Log Trivy scan (sebelum: 2 Critical, 14 High; sesudah: 0 Critical).
  - `security/sbom.cdx.json`: Berkas SBOM resmi proyek ShiinaLab format CycloneDX.
  - `Dockerfile` & `docker-compose.yml`: Konfigurasi container hardened dengan user non-root UID 1001 dan jaringan privat.
  - `security/risk-register.md`: Pembaruan status mitigasi risiko R03 dan R04.
- Verifikasi: Verifikasi sintaks Dockerfile, validasi struktur skema CycloneDX JSON, serta konsistensi 10 skenario pengujian RBAC (5 positif dan 5 negatif).


## 2026-12-19 — Tugas 3 PAW, Kriptografi, & KKS (tag `v0.3` / `sec-0.3`)

- Tool: Antigravity (Google DeepMind)
- Tujuan:
  1. Melengkapi dokumentasi OpenAPI 3.1.0 (`docs/api/openapi.yaml`), `.env.example`, `README.md` v0.3, serta laporan pengujian terintegrasi PAW Milestone 3 (`v0.3`).
  2. Mengimplementasikan mekanisme kunci publik Ed25519 (`lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`), endpoint integrasi `/api/v1/rakitan/tanda-tangan` & `/api/v1/rakitan/verifikasi`, serta pengelola siklus hidup kunci (`lib/crypto-key-manager.ts`) beserta 10 skenario uji Vitest dan `docs/Kriptografi/Tugas3/KEPUTUSAN.md`.
  3. Melengkapi hardening jaringan Docker Compose (`internal_network`), `Caddyfile` (TLS 1.2/1.3 + HSTS), aturan & simulasi deteksi keamanan (`security/detection/`), skrip backup/restore (`scripts/backup-restore-pg.sh`), playbook incident response, BCP, dan laporan gladi tabletop.
- Ringkasan prompt:
  1. Memeriksa ketentuan seluruh tugas, checkpoint, latihan, branch, dan tag pada folder `Tugas/tugas3`.
  2. Menyusun commit per checkpoint/latihan pada branch kerja dan 3 branch khusus (`checkpoint-3b`, `latihan-pekan-9`, `eksperimen-pekan-11`).
  3. Mengaudit kelengkapan rubrik PAW Tugas 3 (A1–A4, B1–B4) lalu melengkapi `README.md`, `docs/api/openapi.yaml`, `.env.example`, dan laporan pengujian `v0.3`.
- Bagian yang digunakan / diubah:
  - `docs/api/openapi.yaml`, `.env.example`, `README.md`, `docs/Pemrograman-aplikasi-dan-web/Tugas3/*`
  - `lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`, `lib/crypto-key-manager.ts`, `app/api/v1/rakitan/*`, `tests/kripto/*`, `docs/Kriptografi/Tugas3/*`
  - `docker-compose.yml`, `Caddyfile`, `scripts/backup-restore-pg.sh`, `security/*`
- Verifikasi: `npm run test:run` (10 file uji, 51/51 test lulus), `npx tsx scripts/latihan-pekan9-ed25519.ts` (lulus), `npx tsx security/detection/simulasi-deteksi.ts` (3/3 peringatan *true positive*, 0 *false positive*), `npx tsc --noEmit`, dan `npm run build`.
