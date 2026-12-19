# Checkpoint 1 Tugas 3 — Firewall, Segmentasi, dan TLS

**Produk**: ShiinaLab PC Builder  
**Tautan Berkas Utama**:
- `security/firewall-rules.md` — Aturan `ufw` (`default deny incoming`, SSH hanya dari IP laptop, 80/443 terbuka) & mitigasi Docker bypass `ufw`
- `security/scan-before.txt` — Hasil pemindaian `nmap` sebelum hardening (port 3000 & 5432 terekspos)
- `security/scan-after.txt` — Hasil pemindaian `nmap` sesudah hardening (port 3000 & 5432 `filtered`)
- `docker-compose.yml` — Segmentasi `public_network` (Caddy) dan `internal_network` (`internal: true` untuk `web` & `postgres`)
- `Caddyfile` — Terminasi TLS 1.2/1.3 & header `Strict-Transport-Security`
- `security/tls-check.txt` — Bukti pemeriksaan TLS 1.0/1.1 ditolak, TLS 1.2/1.3 diterima, dan HSTS aktif

## Checklist Verifikasi
- [x] Aturan `ufw` dan hasil pemindaian port sebelum–sesudah terdokumentasi.
- [x] Jaringan Compose menempatkan `web` (3000) dan `postgres` (5432) hanya di jaringan internal (`internal: true`).
- [x] Pemeriksaan TLS membuktikan hanya TLS 1.2/1.3 aktif dan HSTS terpasang.
