# Catatan Gladi Tabletop (*Tabletop Exercise Report*) — ShiinaLab PC Builder

**Konteks**: Checkpoint 4 Tugas 3 (Keamanan Komputasi dan Siber)  
**Tanggal Gladi**: 19 Desember 2026  
**Skenario Simulasi**: Serangan brute-force login (`SHIINA-DET-001`) diikuti percobaan IDOR (`SHIINA-DET-002`) dan dugaan kebocoran kredensial pada lingkungan staging/VM.

---

## 1. Kronologi Simulasi (Deteksi → Pemulihan)

| Waktu (WIB) | Tahap | Kejadian & Tindakan Tim |
| :---: | :--- | :--- |
| `10:10:00` | Deteksi | Skrip simulasi mengirim 6× `login_gagal` dalam 25 detik dari IP `192.168.56.50` ke `/api/auth/sign-in/email`. |
| `10:10:20` | Alert | Aturan `SHIINA-DET-001` memicu peringatan `HIGH`; Better Auth mengembalikan `429 Too Many Requests` (`x-retry-after: 60`). |
| `10:11:35` | Eskalasi | Terdeteksi 3× `akses_ditolak` beruntun (`SHIINA-DET-002`) dari `u-uji-budi` pada `PATCH /api/v1/komponen/[id]` (seluruhnya diblokir `404`). |
| `10:13:00` | Decision Point 1 | Analyst mengonfirmasi **True Positive** berdasarkan pola log JSON terpusat; IC mengaktifkan `playbook-incident-response.md`. |
| `10:14:30` | Penahanan | Infra Owner memblokir IP sumber via `ufw insert 1 deny from 192.168.56.50`, mencabut sesi aktif `u-uji-budi`, dan menjalankan `cabutKunci()` + `rotasiKunci()` untuk kunci penandatanganan yang diuji bocor. |
| `10:17:00` | Pemulihan | Uji pemulihan DB via `scripts/backup-restore-pg.sh` selesai dalam **~13 detik**, seluruh verifikasi API & Vitest lulus. |
| `10:19:00` | Selesai | Layanan dinyatakan sehat penuh. Total waktu dari deteksi hingga pemulihan: **9 menit**. |

---

## 2. Evaluasi Ketercapaian RTO & RPO
- **RTO Target**: ≤ 15 menit → **Aktual: 9 menit** (**TERCAPAI**).
- **RPO Target**: ≤ 24 jam → **Aktual: 0 kehilangan data transaksi sah** karena serangan IDOR gagal (`404`) dan backup harian terverifikasi utuh (**TERCAPAI**).

---

## 3. Keputusan & Perbaikan Konkret yang Muncul dari Gladi
1. **Penyelarasan Ambang Deteksi**: Menyamakan ambang `SHIINA-DET-001` (5× / 60 detik) dengan `rateLimit` Better Auth agar tidak ada *false positive* saat pengguna salah ketik 1–2 kali.
2. **Pencatatan IP Sumber di Reverse Proxy**: Memastikan `Caddyfile` meneruskan header `X-Real-IP` ke container `web` agar log aplikasi mencatat IP klien asli, bukan IP bridge Docker.
3. **Otomatisasi Checksum Backup**: Menambahkan verifikasi `sha256sum -c` wajib di `scripts/backup-restore-pg.sh` sebelum `pg_restore` dijalankan agar file backup korup tidak pernah menimpa database.
