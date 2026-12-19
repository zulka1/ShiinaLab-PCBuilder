# Checkpoint 1 Tugas 3 — Latihan Pekan 9: Integrasi Kunci Publik

**Produk**: ShiinaLab PC Builder  
**Branch**: `latihan-pekan-9`  
**Mekanisme Kunci Publik**: Tanda Tangan Digital **Ed25519** (RFC 8032 / NIST FIPS 186-5) menggunakan pustaka standar `node:crypto`  
**Kode & Skrip**: `lib/crypto-pubkey.ts`, `scripts/latihan-pekan9-ed25519.ts`

---

## 1. Alasan Pemilihan Mekanisme
Pada **ShiinaLab PC Builder**, pengguna dapat membagikan atau mengekspor **Manifest Rakitan PC** (*PC Build Quote*) berisi daftar komponen dan total harga. Tanpa tanda tangan digital, pihak ketiga dapat mengubah harga atau komponen di dalam berkas ekspor. Dengan **Ed25519**:
- **Keaslian (*Authenticity*)**: Membuktikan manifest benar-benar diterbitkan oleh server ShiinaLab PC Builder.
- **Integritas (*Integrity*)**: Setiap perubahan 1 bit pada daftar komponen atau total harga langsung menggagalkan verifikasi (*fail-closed*).
- **Keamanan & Performa**: Ukuran tanda tangan ringkas (64 byte), deterministik (tanpa ketergantungan nonce acak yang rawan bias seperti ECDSA), dan didukung bawaan oleh `node:crypto`.

---

## 2. Tabel Peran Kunci Produk

| Nama / ID Kunci | Jenis Kunci | Algoritma | Pemilik | Peran / Kegunaan | Tempat Penyimpanan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SIGNING_PRIVATE_KEY` (`shiina-sign-2026-v1`) | **Kunci Privat** (PKCS#8 PEM) | Ed25519 | Server Aplikasi ShiinaLab (Backend) | Menandatangani `ManifestRakitan` kanonis saat pembuatan/ekspor kuotasi rakitan PC | **Di luar repository**: environment variable / file secret terisolasi (`chmod 600`), tidak pernah di-commit ke Git |
| `SIGNING_PUBLIC_KEY` (`shiina-sign-2026-v1`) | **Kunci Publik** (SPKI PEM) | Ed25519 | Publik / Klien / Verifikator API | Memverifikasi keaslian dan integritas `ManifestTertandatangani` tanpa membuka rahasia apa pun | Dapat didistribusikan melalui endpoint publik / registry kunci publik non-rahasia |
| `APP_ENCRYPTION_KEY` *(dari Tugas 2)* | **Master Key Simetris** (256-bit) | AES-256-GCM + HKDF-SHA256 | Server Aplikasi ShiinaLab | Enkripsi terautentikasi (AEAD) untuk data sensitif (*user vault*) dengan pemisahan kunci per tujuan | **Di luar repository**: environment variable server (`.env` di-ignore oleh `.gitignore`) |

---

## 3. Cara Menjalankan Latihan

```bash
npx tsx scripts/latihan-pekan9-ed25519.ts
```

Skenario yang diverifikasi:
1. Penandatanganan dan verifikasi normal dengan kunci publik yang sesuai → **LULUS (`true`)**.
2. Perubahan `totalHarga` pada manifest setelah ditandatangani → **DITOLAK (`false`)**.
3. Verifikasi menggunakan pasangan kunci publik yang salah → **DITOLAK (`false`)**.
