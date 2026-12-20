# Manajemen Secrets & Hasil Pemindaian Riwayat Git — ShiinaLab PC Builder

**Konteks**: Checkpoint 2 Tugas 3 (Keamanan Komputasi dan Siber)  
**Bukti Pemindaian Aktual**: `security/gitleaks.json` (Gitleaks v8.21.2 pada `ubaid@shiinalab-vm`, 47 commit dipindai dalam 925 ms)

---

## 1. Inventaris Lokasi Secrets

| Nama Secret | Fungsi | Lokasi Penyimpanan | Status di Git |
| :--- | :--- | :--- | :--- |
| `POSTGRES_PASSWORD` & `DATABASE_URL` | Kredensial koneksi PostgreSQL | File `.env` pada VM (`chmod 600`), dibangkitkan `openssl rand -hex 16` | Di-ignore `.gitignore` |
| `BETTER_AUTH_SECRET` | Penandatanganan cookie sesi Better Auth | File `.env` pada VM (`chmod 600`), dibangkitkan `openssl rand -hex 32` | Di-ignore `.gitignore` |
| `APP_ENCRYPTION_KEY` | Master key AES-256-GCM + HKDF (`lib/crypto.ts`) | File `.env` pada VM (`chmod 600`), dibangkitkan `openssl rand -hex 32` | Di-ignore `.gitignore` |
| `SIGNING_PRIVATE_KEY` | Kunci privat Ed25519 (`lib/crypto-key-store.ts`) | File `.env` / secret file (`chmod 600`) di luar repo | Di-ignore `.gitignore` |

---

## 2. Prosedur Rotasi Secrets

1. **Database (`POSTGRES_PASSWORD`)**: Bangkitkan nilai acak (`openssl rand -hex 16`), jalankan `ALTER USER shiina_user WITH PASSWORD '<baru>';`, perbarui `.env` VM, lalu `sudo docker compose up -d`.
2. **Sesi (`BETTER_AUTH_SECRET`)**: Bangkitkan secret baru (`openssl rand -hex 32`), perbarui `.env`, restart container `shiinalab-app`.
3. **Kunci Penandatanganan (`SIGNING_PRIVATE_KEY`)**: Panggil `POST /api/v1/rakitan/kunci` (`aksi: "rotasi"` atau `"cabut"`) oleh `ADMIN`, turunkan kunci lama ke `VERIFY_ONLY` atau `REVOKED` (`lib/crypto-key-manager.ts`).

---

## 3. Hasil Pemindaian Riwayat Penuh Git (`gitleaks detect`)

Perintah yang dijalankan di VM (`2026-12-20 19:52 GMT`):
```bash
gitleaks detect --source . --report-format json --report-path security/gitleaks.json --redact
```

- **Total commit dipindai**: `47 commits` (`925 ms`)
- **Total temuan mentah**: `4` (seluruhnya terverifikasi sebagai **False Positive / teks placeholder**, **0 rahasia nyata yang bocor**):
  1. `.env.example` baris 16–17 (`55d3f34`): `APP_ENCRYPTION_KEY=` kosong diikuti baris `SIGNING_KEY_ID=shiina-sign-2026-v1` (bukan kunci rahasia).
  2. `.env.example` baris 4 (`ac7596f`): teks placeholder contoh `APP_ENCRYPTION_KEY="kunci_rahasia_32_byte_dari_csprng_di_sini"`.
  3. `KEPUTUSAN.md` baris 45 (`ac7596f`): cuplikan dokumentasi placeholder `.env.example` yang sama.
  4. `docs/Kriptografi/Tugas2/KEPUTUSAN.md` baris 45 (`ac7596f`): salinan dokumentasi placeholder yang sama.
- **Kesimpulan**: **0 kredensial atau kunci privat nyata** pada seluruh 47 riwayat commit.
