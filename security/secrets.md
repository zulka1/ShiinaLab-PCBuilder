# Manajemen Secrets & Hasil Pemindaian Riwayat Git — ShiinaLab PC Builder

**Konteks**: Checkpoint 2 Tugas 3 (Keamanan Komputasi dan Siber)  
**Bukti Pemindaian**: `security/gitleaks.json`

---

## 1. Inventaris Lokasi Secrets

| Nama Secret | Fungsi | Lokasi Penyimpanan | Status di Git |
| :--- | :--- | :--- | :--- |
| `POSTGRES_PASSWORD` & `DATABASE_URL` | Kredensial koneksi PostgreSQL | File `.env` pada VM (`chmod 600`), disuntikkan ke `docker-compose.yml` via `${POSTGRES_PASSWORD}` | Tidak ada di HEAD (di-ignore `.gitignore`) |
| `BETTER_AUTH_SECRET` | Penandatanganan cookie sesi Better Auth | File `.env` pada VM (`chmod 600`) | Tidak ada di Git |
| `APP_ENCRYPTION_KEY` | Master key AES-256-GCM + HKDF (`lib/crypto.ts`) | File `.env` pada VM (`chmod 600`) | Tidak ada di Git |
| `SIGNING_PRIVATE_KEY` | Kunci privat Ed25519 (`lib/crypto-key-store.ts`) | File `.env` / secret file (`chmod 600`) di luar repo | Tidak ada di Git |

---

## 2. Prosedur Rotasi Secrets

1. **Rotasi Rutin (setiap 90 hari) atau Darurat (indikasi kebocoran)**:
   - **Database (`POSTGRES_PASSWORD`)**:
     1. Bangkitkan password acak 32 karakter (`openssl rand -base64 32`).
     2. Jalankan `ALTER USER shiina_user WITH PASSWORD '<baru>';` di container `shiinalab-db`.
     3. Perbarui `POSTGRES_PASSWORD` & `DATABASE_URL` di `.env` VM, lalu restart layanan (`docker compose up -d`).
   - **Sesi (`BETTER_AUTH_SECRET`)**:
     1. Bangkitkan secret baru (`openssl rand -hex 32`) dan perbarui `.env`.
     2. Restart `web` sehingga seluruh sesi lama otomatis ter-invalidasi.
   - **Kunci Penandatanganan (`SIGNING_PRIVATE_KEY`)**:
     1. Bangkitkan pasangan Ed25519 baru dengan `keyId` baru (`shiina-sign-YYYY-vN`).
     2. Turunkan kunci lama ke status `VERIFY_ONLY` selama 30 hari, atau langsung `REVOKED` bila diduga bocor (`lib/crypto-key-manager.ts`).

---

## 3. Hasil Pemindaian Secrets (`security/gitleaks.json`)

- **Temuan pada `docker-compose.yml` versi lama (`sec-0.2`)**: Sebelumnya terdapat password uji sintetis pada `docker-compose.yml` lokal. Pada `sec-0.3`, kredensial telah dipindahkan penuh ke variabel lingkungan (`${POSTGRES_PASSWORD:?...}`) dan tidak ada lagi kredensial maupun kunci privat pada pohon berkas aktif.
- **Perintah Verifikasi Penuh di VM/CI**:
  ```bash
  gitleaks detect --source . --report-format json --report-path security/gitleaks.json --redact
  ```
- **Hasil Saat Ini**: `0` temuan rahasia aktif (`security/gitleaks.json` berisi `[]`).
