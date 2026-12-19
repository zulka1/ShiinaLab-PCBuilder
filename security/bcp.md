# Business Continuity Plan (BCP) — ShiinaLab PC Builder

**Konteks**: Checkpoint 4 Tugas 3 (Keamanan Komputasi dan Siber)

---

## 1. Tujuan & Layanan Kritis
Menjaga kelangsungan fungsi utama **ShiinaLab PC Builder** (katalog komponen PC, fitur perakitan & kuotasi tertandatangani Ed25519, serta autentikasi pengguna) apabila terjadi insiden keamanan atau kegagalan sistem.

| Layanan | Prioritas | Ketergantungan |
| :--- | :---: | :--- |
| Reverse Proxy HTTPS (`shiinalab-proxy` / Caddy) | Kritis | Port 80/443, sertifikat TLS |
| Aplikasi Web & API (`shiinalab-app` / Next.js) | Kritis | `internal_network`, `.env`, PostgreSQL |
| Database (`shiinalab-db` / PostgreSQL 16) | Kritis | Volume `postgres_data`, backup harian |
| Layanan Kurs Eksternal (Frankfurter API) | Non-Kritis | Degradasi anggun (*graceful fallback* ke IDR bila down) |

---

## 2. Target RTO dan RPO

| Metrik | Target | Dasar Pertimbangan untuk Produk ShiinaLab |
| :--- | :---: | :--- |
| **RTO (*Recovery Time Objective*)** | **≤ 15 menit** | Aplikasi berjalan pada Docker Compose tunggal dengan ukuran database katalog & pengguna skala kecil–menengah. Uji restore aktual di `security/backup-restore.md` membutuhkan waktu **~13 detik** (restore DB) + ~2 menit restart & verifikasi layanan. |
| **RPO (*Recovery Point Objective*)** | **≤ 24 jam** *(≤ 15 menit pra-rilis)* | Backup otomatis `pg_dump -Fc` berjalan harian pukul `02:00 WIB` + backup manual wajib sebelum migrasi skema/rilis besar. Katalog komponen tidak berubah setiap detik, sehingga kehilangan data maksimal 1 hari dapat diterima untuk skala produk individu. |

---

## 3. Strategi Kelangsungan & Pemulihan
1. **Isolasi Kegagalan Eksternal**: Jika Frankfurter API tidak terjangkau, aplikasi tetap beroperasi normal dalam IDR (`lib/eksternal/kurs.ts`).
2. **Pemulihan Cepat Database**: Salinan backup terverifikasi `sha256sum` di `/var/backups/shiinalab/daily/` dan salinan off-VM dipulihkan lewat `scripts/backup-restore-pg.sh`.
3. **Pemulihan Kredensial & Kunci**: Jika terjadi kebocoran secret, rotasi dilakukan lewat `.env` VM dan `PengelolaKunciEd25519` (`REVOKED` → `rotasiKunci`) tanpa mengubah source code.
