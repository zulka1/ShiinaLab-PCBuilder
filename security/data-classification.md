# Klasifikasi & Perlindungan Data — ShiinaLab PC Builder

**Konteks**: Checkpoint 2 Tugas 3 (Keamanan Komputasi dan Siber)  
**Cakupan**: Seluruh aset data aplikasi, database PostgreSQL, kredensial, dan log keamanan.

---

## 1. Tabel Klasifikasi Data

| Kelas Data | Contoh Aset pada ShiinaLab PC Builder | Penyimpanan | Kontrol Perlindungan (At-Rest & In-Transit) | Retensi & Penghapusan |
| :--- | :--- | :--- | :--- | :--- |
| **Publik** | Katalog komponen PC (`Komponen`: nama, kategori, harga, deskripsi, gambar), daftar ulasan publik, spesifikasi `openapi.yaml`, `SIGNING_PUBLIC_KEY` | PostgreSQL (`Komponen`, `Ulasan`), Repository Git | TLS 1.2/1.3 (in-transit), integritas input via Zod, sanitasi XSS (JSX escape) | Selama produk aktif |
| **Internal** | Log kejadian keamanan (`lib/log-keamanan.ts`), konfigurasi Nginx/Caddy, `risk-register.md`, hasil pemindaian `nmap` & `gitleaks` | Log terpusat VM (`chmod 640`), folder `security/` | Email PII disamarkan (`samarkanEmail()`), akses terbatas admin/CI | Log rotasi 30 hari |
| **Rahasia / Sensitif (PII & Auth)** | Data akun pengguna (`user.email`, `session.token`, `account.password` hash Argon2id), catatan rakitan sensitif (*user vault*) | PostgreSQL pada `internal_network` (terisolasi dari publik) | Hash kata sandi **Argon2id** (Better Auth), cookie sesi `HttpOnly` + `SameSite=Lax` + `Secure` (HTTPS), enkripsi **AEAD AES-256-GCM + HKDF** (`lib/crypto.ts`), DTO minimal pada API (`GET /api/v1/pengguna`) | Hapus saat akun dihapus; backup terenkripsi |
| **Sangat Rahasia (Secrets & Kunci)** | `DATABASE_URL`, `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `SIGNING_PRIVATE_KEY` | **Di luar repository Git** (`.env` pada host VM dengan `chmod 600`) | Dilarang masuk Git (`.gitignore` + pemindaian `gitleaks`), rotasi berkala 90 hari, zeroing buffer memori saat pencabutan/pemusnahan (`lib/crypto-key-manager.ts`) | Rotasi 90 hari / segera jika bocor |

---

## 2. Prinsip Perlindungan yang Diterapkan
1. **Minimalisasi Data**: Endpoint `GET /api/v1/pengguna` hanya mengembalikan DTO minimal (`id`, `name`, `email`, `role`) dan hanya dapat diakses oleh `ADMIN`.
2. **Penyamaran PII di Log**: `lib/log-keamanan.ts` menyamarkan alamat email (`budi@contoh.local` → `bu***@contoh.local`) agar log audit tidak membocorkan PII secara mentah.
3. **Pemisahan Kunci per Tujuan**: `lib/crypto.ts` menggunakan HKDF-SHA256 (`turunkanKunci`) sehingga master key tidak pernah dipakai langsung untuk dua fungsi berbeda.
