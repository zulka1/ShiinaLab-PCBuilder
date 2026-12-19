# KEPUTUSAN.md — Manajemen Kunci & Siklus Hidup Kunci (Tugas 3 Kriptografi)

**Produk**: ShiinaLab PC Builder  
**Branch Eksperimen**: `eksperimen-pekan-11`  
**Referensi Standar**: NIST SP 800-57 Part 1 Rev. 5, RFC 8032 (Ed25519), OWASP Key Management Cheat Sheet  
**Implementasi**: `lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`, `lib/crypto-key-manager.ts`, `app/api/v1/rakitan/*`, `app/components/BuilderWorkspace.tsx`

---

## 1. Rumusan Fitur, Pengguna, Ancaman, Asumsi, & Batas Keamanan

### A. Pengguna & Aktor
1. **Pengguna Terautentikasi (`PENGGUNA` / `ADMIN`)**: Merakit PC di `BuilderWorkspace` dan menerbitkan **Kuotasi Rakitan PC Bertanda Tangan (Ed25519)** via `POST /api/v1/rakitan/tanda-tangan`.
2. **Verifikator / Pembeli / Admin Toko**: Memverifikasi keaslian dan integritas kuotasi melalui `POST /api/v1/rakitan/verifikasi` tanpa perlu mengetahui kunci privat server.
3. **Administrator Sistem**: Mengelola rotasi, pencabutan (*revocation*), dan pemusnahan kunci pada registry server.

### B. Model Ancaman yang Ditangani
1. **Manipulasi Harga / Komponen (*Tampering*)**: Pihak ketiga mengubah `totalHarga` atau mengganti komponen pada kuotasi JSON setelah diterbitkan.
2. **Pemalsuan Kuotasi (*Forgery / Self-Signed Attack*)**: Penyerang mencoba menandatangani manifest palsu dengan kunci sendiri lalu menyisipkan `publicKeyPem` miliknya ke endpoint verifikasi. **Dimitigasi**: `/api/v1/rakitan/verifikasi` menolak `publicKeyPem` dari klien (`z.strictObject` → `422`) dan hanya memverifikasi terhadap registry kunci publik server berdasarkan `keyId`.
3. **Pemalsuan Harga Masukan (*Client-Side Price Injection*)**: Klien mencoba mengirim harga komponen sembarang ke endpoint tanda tangan. **Dimitigasi**: `/api/v1/rakitan/tanda-tangan` mewajibkan sesi login (`ambilSesi()`), mengambil `pemilikId` dari sesi, dan membaca harga asli langsung dari PostgreSQL (`prisma.komponen.findMany`).
4. **Kebocoran Kunci Privat (*Key Compromise*)**: Kunci privat server bocor di staging/VM sehingga penyerang bisa menerbitkan kuotasi palsu. **Dimitigasi**: `cabutKunci()` mengubah status menjadi `REVOKED` (menolak verifikasi secara *fail-closed*) dan `rotasiKunci()` segera menerbitkan `keyId` baru.

### C. Asumsi & Batas Keamanan (*Trust Boundaries*)
- **Asumsi**: Host/VM tempat server Next.js berjalan tidak terkompromi secara root; file `.env` / secret memiliki izin `chmod 600` dan berada di luar Git; koneksi klien–server dilindungi TLS 1.2/1.3 (`Caddyfile`).
- **Batas Keamanan**: Sistem ini menjamin **integritas dan keaslian kuotasi sejak diterbitkan oleh server**, bukan perlindungan terhadap kompromi fisik/root pada host tempat kunci aktif berada di memori (untuk skala enterprise diperlukan HSM).
- **Keaslian Kunci Publik (*Public Key Authenticity*)**: Setiap kunci publik dilengkapi **sidik jari SHA-256 (`hitungSidikJariKunciPublik` → `sha256:<64-hex>`)** dan didaftarkan pada registry server (`PengelolaKunciEd25519`). Klien/verifikator tidak pernah mengandalkan kunci publik yang dikirim lewat body permintaan; verifikasi selalu merujuk ke `keyId` tepercaya di registry server dan dapat dicocokkan *out-of-band* lewat sidik jari SHA-256.

---

## 2. Perbandingan Alternatif

| Kriteria | Alternatif A: Kunci Statis Tunggal di `.env` | Alternatif B: Key Registry Multi-Versi (`kid`) + Status Siklus Hidup *(Dipilih)* | Alternatif C: Cloud KMS / HSM Terkelola (AWS KMS / GCP KMS) |
| :--- | :--- | :--- | :--- |
| **Rotasi tanpa downtime** | Buruk — mengganti kunci langsung mematahkan seluruh verifikasi manifest lama | **Baik** — kunci lama turun ke `VERIFY_ONLY`, kunci baru `ACTIVE` | Sangat baik — rotasi otomatis di level HSM |
| **Pencabutan darurat (*revocation*)** | Sulit — tidak ada mekanisme status per versi kunci | **Baik** — status `REVOKED` langsung menolak verifikasi (*fail-closed*) di `/verifikasi` | Sangat baik — disable/schedule deletion via API |
| **Biaya & kompleksitas deployment** | Gratis, sangat sederhana | **Gratis**, mandiri di 1 VM/container, cocok untuk produk skala individu | Berbayar, butuh akun cloud & latensi jaringan eksternal |
| **Isolasi kunci privat** | Cukup (file `.env` di luar repo) | **Baik** (env/secret `chmod 600` + zeroing `Buffer.fill(0)` saat rotasi/cabut) | Tertinggi (kunci tidak pernah keluar dari HSM) |
| **Auditabilitas (`kid` + SHA-256)** | Rendah (tidak tahu versi kunci) | **Tinggi** (setiap manifest membawa `keyId` + sidik jari SHA-256 publik) | Tinggi (CloudTrail / audit log) |

---

## 3. Keputusan Arsitektur, Konsekuensi, & Pemicu Peninjauan Ulang

- **Keputusan**: Memilih **Alternatif B — Key Registry Multi-Versi (`PengelolaKunciEd25519`)** yang dipakai langsung oleh `lib/crypto-key-store.ts` serta endpoint `/api/v1/rakitan/tanda-tangan` dan `/api/v1/rakitan/verifikasi`.
- **Konsekuensi yang Diterima**:
  1. Registry saat ini disimpan di memori proses aplikasi (bootstrap dari `.env` di production); bila aplikasi di-scale menjadi multi-instance, metadata kunci publik & status `REVOKED` perlu disimpan pada tabel/store bersama (PostgreSQL/Redis).
  2. Administrator perlu menjalankan prosedur rotasi berkala setiap **90 hari** dan memindahkan kunci `VERIFY_ONLY` ke `DESTROYED` setelah masa tenggang **30 hari**.
- **Pemicu Peninjauan Ulang (*Review Triggers*)**:
  1. Aplikasi berkembang menjadi **multi-replica / multi-server** (pindah dari registry in-memory ke registry terdistribusi / KMS).
  2. Terjadi **insiden kompromi host/VM** atau kewajiban kepatuhan regulasi yang mensyaratkan **HSM FIPS 140-3**.
  3. Volume penandatanganan melebihi kapasitas single-node atau membutuhkan sertifikat X.509 eksternal dari CA publik.
- **Bukti Manfaat Fitur (Sebelum vs Sesudah)**:
  - **Sebelum**: Kunci tunggal tanpa status membuat kuotasi dari kunci yang bocor tetap terverifikasi `valid: true`, dan penggantian kunci memutus verifikasi kuotasi lama yang sah.
  - **Sesudah**: Dibuktikan otomatis pada `tests/kripto/key-lifecycle.test.ts` & `tests/kripto/pubkey-integrasi.test.ts` (Skenario 7) — `cabutKunci()` langsung menolak kuotasi dari kunci kompromi (`statusKunci: "REVOKED"`), sementara `rotasiKunci()` tetap melayani penandatanganan baru dengan sidik jari SHA-256 baru tanpa downtime.
