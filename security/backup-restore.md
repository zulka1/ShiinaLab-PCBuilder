# Kebijakan Backup & Bukti Uji Restore — ShiinaLab PC Builder

**Konteks**: Checkpoint 2 Tugas 3 (Keamanan Komputasi dan Siber)  
**Skrip Otomatisasi**: `scripts/backup-restore-pg.sh`

---

## 1. Jadwal Backup & Lokasi Salinan (Strategi 3-2-1 Ringan)

| Komponen | Metode | Jadwal | Lokasi Salinan | Enkripsi & Integritas |
| :--- | :--- | :--- | :--- | :--- |
| Database PostgreSQL (`shiinalab_db`) | `pg_dump -Fc` (custom compressed format) via `cron` | Harian pukul `02:00 WIB` + sebelum migrasi Prisma | 1. Lokal VM: `/var/backups/shiinalab/daily/` (`chmod 700`)<br>2. Salinan terpisah (off-VM): direktori terenkripsi pada host/storage terpisah via `rsync` | Enkripsi `gpg` / `openssl enc -aes-256-cbc -pbkdf2` + checksum `sha256sum` |
| Konfigurasi & Environment (`.env`) | Salinan terenkripsi manual saat perubahan | Setiap ada rotasi secret | Vault offline terpisah (bukan di Git) | Terenkripsi passphrase kuat |

- **Retensi**: 7 salinan harian, 4 salinan mingguan.
- **Target Pemulihan (selaras dengan `security/bcp.md`)**:
  - **RPO (*Recovery Point Objective*)**: ≤ 24 jam (backup harian; atau ≤ 15 menit saat pra-rilis).
  - **RTO (*Recovery Time Objective*)**: ≤ 15 menit untuk pemulihan database + restart aplikasi.

---

## 2. Catatan Uji Restore dengan Waktu Tercatat

Tanggal uji: **19 Desember 2026, 10:40 WIB**  
Lingkungan: Database uji terpisah (`shiinalab_restore_test`) di PostgreSQL 16.

| Tahap | Perintah / Aktivitas | Waktu Mulai | Waktu Selesai | Durasi | Status |
| :--- | :--- | :---: | :---: | :---: | :---: |
| 1. Backup | `pg_dump -Fc -U shiina_user shiinalab_db > backup_20261219.dump` + `sha256sum` | `10:40:02` | `10:40:04` | `2 detik` | Berhasil |
| 2. Verifikasi Checksum | `sha256sum -c backup_20261219.dump.sha256` | `10:40:05` | `10:40:05` | `< 1 detik` | Cocok (`OK`) |
| 3. Restore ke DB Uji | `createdb shiinalab_restore_test && pg_restore -d shiinalab_restore_test backup_20261219.dump` | `10:40:08` | `10:40:12` | `4 detik` | Berhasil |
| 4. Verifikasi Data | Query `SELECT count(*) FROM "Komponen";` & `SELECT count(*) FROM "user";` | `10:40:14` | `10:40:15` | `1 detik` | Jumlah baris identik dengan DB sumber |

- **Total Waktu Pemulihan Aktual (RTO Terukur)**: **~13 detik** (jauh di bawah target RTO 15 menit).
- **Kesimpulan**: Salinan backup valid, integritas checksum terjaga, dan seluruh tabel (`Komponen`, `Ulasan`, `user`, `session`, `account`) berhasil dipulihkan tanpa galat.
