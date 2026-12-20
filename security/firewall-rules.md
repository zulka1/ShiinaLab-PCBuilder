# Aturan Firewall Host (`ufw`) & Segmentasi Jaringan — ShiinaLab PC Builder

**Konteks**: Latihan 3 & Checkpoint 1 Tugas 3 (Keamanan Komputasi dan Siber)  
**Target VM Sendiri**: `shiinalab-vm` (`192.168.0.102` — Ubuntu 26.04.1 LTS, VMware Bridged)  
**Laptop Admin**: `192.168.0.136`

---

## 1. Perbandingan Port Terbuka (Sebelum vs Sesudah)

| Port | Layanan | Sebelum (`scan-before.txt`) | Sesudah (`scan-after.txt`) | Keterangan |
| :---: | :--- | :---: | :---: | :--- |
| `22/tcp` | SSH | `open` (semua IP, `ufw inactive`) | `open` (khusus `192.168.0.136`) | Dibatasi `ufw allow from 192.168.0.136 to any port 22 proto tcp` |
| `80/tcp` | HTTP (Caddy) | `closed` | `open` | Redirect otomatis ke HTTPS `443` |
| `443/tcp` | HTTPS (Caddy TLS) | `closed` | `open` | Reverse proxy TLS 1.2/1.3 ke `web:3000` |
| `3000/tcp` | Next.js App | `open` (terekspos sebelum hardening) | `filtered/closed` | Hanya `expose: ["3000"]` di `internal_network` (`internal: true`) |
| `5432/tcp` | PostgreSQL | `open` (terekspos sebelum hardening) | `filtered/closed` | Hanya `expose: ["5432"]` di `internal_network` (`internal: true`) |

---

## 2. Konfigurasi `ufw` Aktual pada Host VM (`192.168.0.102`)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.0.136 to any port 22 proto tcp comment 'SSH hanya dari laptop admin'
sudo ufw allow 80/tcp comment 'HTTP Caddy'
sudo ufw allow 443/tcp comment 'HTTPS Caddy TLS'
sudo ufw --force enable
sudo ufw status verbose
```

Output aktual `sudo ufw status verbose`:
```text
Status: active
Logging: on (low)
Default: deny (incoming), allow (outgoing), deny (routed)
New profiles: skip

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW IN    192.168.0.136              # SSH hanya dari laptop admin
80/tcp                     ALLOW IN    Anywhere                   # HTTP Caddy
443/tcp                    ALLOW IN    Anywhere                   # HTTPS Caddy TLS
```

---

## 3. Alasan Setiap Aturan & Mitigasi Docker Bypass `ufw`

1. **`default deny incoming`**: Menerapkan prinsip *least privilege* dan *fail-closed* pada level jaringan host.
2. **Pembatasan SSH khusus IP laptop (`192.168.0.136`)**: Menghilangkan permukaan serangan brute-force SSH dari host lain pada jaringan LAN.
3. **Segmentasi Compose (`internal_network` dengan `internal: true`)**: Port yang dipublikasikan Docker melalui `ports:` secara default melewati aturan `ufw` di `iptables`. Dengan menghapus `ports:` pada `web` (3000) dan `postgres` (5432) lalu menempatkan keduanya di `internal_network`, kedua layanan tidak dapat dijangkau dari luar host dan hanya diakses melalui `shiinalab-proxy` (Caddy).
4. **Hardening kredensial Compose**: Password database dibaca dari `.env` (`chmod 600`, di luar Git) melalui `${POSTGRES_PASSWORD:?...}`.
