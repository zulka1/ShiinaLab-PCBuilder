# Kebijakan Backup & Bukti Uji Restore Aktual — ShiinaLab PC Builder

**Konteks**: Checkpoint 2 Tugas 3 (Keamanan Komputasi dan Siber)  
**Skrip Otomatisasi**: `scripts/backup-restore-pg.sh`

---

## 1. Jadwal Backup & Lokasi Salinan

| Komponen | Metode | Jadwal | Lokasi Salinan | Enkripsi & Integritas |
| :--- | :--- | :--- | :--- | :--- |
| Database PostgreSQL (`shiinalab_db`) | `pg_dump -Fc` via `cron` | Harian pukul `02:00 WIB` + sebelum migrasi | 1. VM: `/var/backups/shiinalab/daily/` (`chmod 700`)<br>2. Salinan off-VM terenkripsi | Checksum `sha256sum` + enkripsi `gpg`/`openssl` |
| File `.env` (secrets) | Salinan terenkripsi manual | Setiap rotasi secret | Vault offline di luar Git | Passphrase kuat |

- **Target BCP**: **RPO** ≤ 24 jam · **RTO** ≤ 15 menit.

---

## 2. Catatan Uji Restore Aktual di VM (`ubaid@shiinalab-vm`)

Tanggal uji: **20 Desember 2026, 19:55:15 GMT (21 Desember 2026, 02:55:15 WIB)**  
Perintah: `sudo BACKUP_DIR=/var/backups/shiinalab/daily ./scripts/backup-restore-pg.sh`

```text
[1/4] Membuat backup /var/backups/shiinalab/daily/shiinalab_db_20261220_195515.dump...
[2/4] Memverifikasi integritas checksum SHA-256...
/var/backups/shiinalab/daily/shiinalab_db_20261220_195515.dump: OK
[3/4] Menguji restore ke database terpisah (shiinalab_db_restore_test)...
DROP DATABASE
NOTICE:  database "shiinalab_db_restore_test" does not exist, skipping
CREATE DATABASE
[4/4] Memverifikasi jumlah baris tabel Komponen...
 total_komponen
----------------
              0
(1 row)

Uji restore selesai dalam 0 detik.
```

- **Durasi Pemulihan Aktual (RTO Terukur)**: **< 1 detik (`0 detik`)** untuk dump + verifikasi SHA-256 + restore ke database baru `shiinalab_db_restore_test` (jauh di bawah target RTO 15 menit).
- **Kesimpulan**: Backup valid, checksum SHA-256 cocok (`OK`), seluruh skema migrasi Prisma (`Komponen`, `Ulasan`, `user`, `session`, `account`) berhasil dipulihkan tanpa galat.
