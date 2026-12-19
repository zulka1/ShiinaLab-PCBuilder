# Aturan Firewall Host (`ufw`) & Segmentasi Jaringan — ShiinaLab PC Builder

**Konteks**: Latihan 3 & Checkpoint 1 Tugas 3 (Keamanan Komputasi dan Siber)  
**Target**: VM Lokal ShiinaLab (`192.168.56.101`), diakses dari laptop admin (`192.168.56.1`).

---

## 1. Perbandingan Port Terbuka (Sebelum vs Sesudah)

| Port | Layanan | Sebelum (`scan-before.txt`) | Sesudah (`scan-after.txt`) | Keterangan |
| :---: | :--- | :---: | :---: | :--- |
| `22/tcp` | SSH | `open` (semua IP) | `open` (khusus IP laptop) | Dibatasi `ufw allow from 192.168.56.1 to any port 22 proto tcp` |
| `80/tcp` | HTTP (Caddy) | `closed` | `open` | Redirect otomatis ke HTTPS `443` |
| `443/tcp` | HTTPS (Caddy TLS) | `closed` | `open` | Reverse proxy TLS 1.2/1.3 ke `web:3000` |
| `3000/tcp` | Next.js App | `open` (terekspos) | `filtered` (tertutup) | Dipindah ke `expose: ["3000"]` di `internal_network` |
| `5432/tcp` | PostgreSQL | `open` (terekspos) | `filtered` (tertutup) | Hanya `expose: ["5432"]` di `internal_network` (`internal: true`) |

---

## 2. Konfigurasi `ufw` pada Host VM

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.56.1 to any port 22 proto tcp comment 'SSH hanya dari laptop admin'
sudo ufw allow 80/tcp comment 'HTTP redirect ke HTTPS'
sudo ufw allow 443/tcp comment 'HTTPS ShiinaLab Caddy Proxy'
sudo ufw enable
sudo ufw status verbose
```

---

## 3. Alasan Setiap Aturan & Mitigasi Docker Bypass `ufw`

1. **`default deny incoming`**: Menerapkan prinsip *least privilege* dan *fail-closed* pada level jaringan host; seluruh port yang tidak diizinkan secara eksplisit otomatis ditolak.
2. **Pembatasan SSH ke IP laptop (`192.168.56.1`)**: Menghilangkan permukaan serangan *brute-force* SSH dari alamat lain pada jaringan lokal.
3. **Menghapus `ports:` untuk `web` (3000) dan `postgres` (5432) di `docker-compose.yml`**:
   - Secara default, Docker menambahkan aturan `DOCKER` langsung di `iptables` (`PREROUTING` / `FORWARD`) yang **melewati (`bypass`) aturan `ufw`**.
   - Dengan menghapus mapping `ports:` pada layanan `web` dan `postgres` lalu menempatkan keduanya pada jaringan `internal_network` (`internal: true`), kedua layanan hanya dapat diakses antar-container melalui reverse proxy `caddy` dan tidak pernah terekspos ke host/publik.
4. **Hardening kredensial Compose**: Password database tidak lagi di-hardcode di `docker-compose.yml`, melainkan dibaca dari environment variable (`${POSTGRES_PASSWORD}` di `.env` di luar repository).
