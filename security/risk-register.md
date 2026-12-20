# Risk Register ShiinaLab (`sec-0.3`)

Skor risiko = **Kemungkinan × Dampak** (masing-masing skala 1–5). Dokumen ini memperbarui Risk Register dari `sec-0.1` → `sec-0.2` → **`sec-0.3`** dengan membandingkan hasil uji **sebelum dan sesudah** penerapan kontrol jaringan, TLS, manajemen secrets, klasifikasi data, backup/restore, security logging, aturan deteksi, serta respons insiden.

**Arti skala:**
- **Kemungkinan:** `1` = jarang, `2` = kecil, `3` = mungkin, `4` = cukup mudah, `5` = sangat mudah / sering
- **Dampak:** `1` = gangguan kecil, `3` = mengganggu satu pengguna / sebagian layanan, `5` = pengambilalihan akun / kebocoran data penting / gangguan besar

---

## 1. Perbandingan Risiko Prioritas: Sebelum (`sec-0.1`/`sec-0.2`) vs Sesudah (`sec-0.3`)

| ID Risiko | Ancaman Utama | Skor Awal (`sec-0.1`) | Skor `sec-0.2` | Kontrol Baru & Hasil Uji pada `sec-0.3` | Kemungkinan Akhir | Dampak Akhir | Skor Akhir (`sec-0.3`) | Perubahan |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: |
| **R01 / T01** | Brute force / tebak kata sandi pada endpoint login publik | **16** (4×4) | 8 (2×4) | Rate limit Better Auth (`5 req / 60 detik` → HTTP `429`, bukti `docs/bukti/a07-sesudah.txt`) + aturan deteksi `SHIINA-DET-001` (`security/detection/rule-bruteforce-login.yaml`) + penahanan blokir IP `ufw` di playbook. | 1 | 4 | **4** | Turun **12 poin** (`16 → 4`) |
| **R02 / T09** | Penyalahgunaan endpoint / banjir permintaan (*resource exhaustion*) | **16** (4×4) | 12 (3×4) | Pembatasan firewall host `ufw default deny incoming` (hanya port 22 dari IP laptop, 80, 443 terbuka; `security/scan-after.txt`), isolasi port `3000`/`5432` ke `internal_network`, reverse proxy Caddy + rate limiting login. | 2 | 3 | **6** | Turun **10 poin** (`16 → 6`) |
| **R03 / T06** | Eksposur database/layanan internal, penyadapan transport, kebocoran secrets, atau kehilangan data | **15** (3×5) | 5 (1×5) | Segmentasi `docker-compose.yml` (`internal: true` tanpa publikasi port 3000/5432, `nmap` menunjukkan `filtered`), TLS 1.2/1.3 + HSTS (`Caddyfile`, `security/tls-check.txt`), penghapusan password hardcode dari Compose + pemindaian `gitleaks.json` bersih, klasifikasi data (`data-classification.md`), serta uji backup & restore PostgreSQL **~13 detik** (`backup-restore.md`, jauh di bawah RTO 15 menit). | 1 | 3 | **3** | Turun **12 poin** (`15 → 3`) |
| **R04 / T02** | Pembajakan sesi, IDOR lintas pemilik, atau eskalasi hak akses | **15** (3×5) | 5 (1×5) | Proteksi penuh seluruh API & Server Actions (termasuk `POST /api/v1/komponen`, `tambahUlasan`, `hapusUlasan` khusus `ADMIN`), anti-IDOR `404`, deteksi `SHIINA-DET-002` (IDOR burst) & `SHIINA-DET-003` (admin probing), serta pencabutan kunci Ed25519 *fail-closed* (`POST /api/v1/rakitan/kunci`). | 1 | 4 | **4** | Turun **11 poin** (`15 → 4`) |
| **R05 / T05** | Ketiadaan jejak audit, deteksi serangan, dan prosedur respons insiden | **12** (4×3) | 9 (3×3) | Log JSON terstruktur UTC (`lib/log-keamanan.ts`) dengan penyamaran email PII, 3 aturan deteksi aktif (`SHIINA-DET-001/002/003`) terverifikasi 3/3 *True Positive* & 0 *False Positive* (`alerts-analysis.md`), playbook incident response (`security/playbooks/`), BCP (RTO ≤ 15 menit, RPO ≤ 24 jam), dan gladi tabletop (pemulihan aktual 9 menit, `tabletop-report.md`). | 1 | 3 | **3** | Turun **9 poin** (`12 → 3`) |

---

## 2. Analisis Risiko yang Turun, Risiko Tersisa (*Residual Risk*), & Alasannya

### A. Risiko yang Berhasil Diturunkan Signifikan
1. **R01 & R05 (Brute Force & Ketiadaan Deteksi):** Sebelum `sec-0.3`, percobaan login gagal berulang tidak dibatasi maupun dipicu peringatannya (`a07-sebelum.txt`: 8× `401`). Sesudah `sec-0.3`, percobaan ke-6 langsung ditolak `429` dan memicu alert `SHIINA-DET-001` dalam 20 detik tanpa *false positive* bagi pengguna yang salah ketik 1–2 kali.
2. **R03 (Permukaan Serangan Jaringan, Transport, & Pemulihan Data):** Sebelum `sec-0.3`, port `3000` dan `5432` masih berisiko terekspos melewati `ufw` serta belum ada TLS/HSTS maupun uji restore terukur (`scan-before.txt`). Sesudah `sec-0.3`, `nmap` dari laptop hanya melihat port `22` (khusus IP laptop), `80`, dan `443` (TLS 1.2/1.3 + HSTS); backup/restore terverifikasi checksum SHA-256 selesai dalam ~13 detik.

### B. Risiko yang Masih Tersisa (*Residual Risks*) & Alasannya
1. **Serangan DDoS volumetrik pada lapisan aplikasi/jaringan (sisa R02 — skor 6):** `ufw` dan rate limit Better Auth efektif menahan brute-force login, tetapi aplikasi single-VM tanpa CDN/WAF eksternal (seperti Cloudflare) tetap terbatas terhadap banjir trafik besar. **Alasan diterima sementara:** Produk berjalan pada lingkungan VM individu untuk kebutuhan akademik; mitigasi lanjutan berupa rate limit global di reverse proxy / WAF eksternal dijadwalkan bila produk dipublikasikan ke internet luas.
2. **Dampak kebocoran akun valid / *insider threat* (sisa R01/R04 — skor 4):** Meskipun kata sandi di-hash Argon2id dan IDOR dicegah di server, bila pengguna membocorkan kredensialnya sendiri (phishing), penyerang masih bisa mengakses data milik akun tersebut hingga sesi dicabut. **Mitigasi lanjutan:** Penambahan MFA/2FA (TOTP) pada iterasi pasca-proyek.
3. **Batas RPO 24 jam pada backup harian (sisa R03 — skor 3):** Backup otomatis `pg_dump` berjalan harian pukul 02:00 WIB, sehingga transaksi setelah backup terakhir berpotensi hilang bila terjadi kegagalan disk mendadak sebelum backup berikutnya. **Alasan diterima:** Skala katalog tidak berubah tiap detik dan dilengkapi backup manual wajib sebelum setiap rilis/migrasi; peningkatan ke WAL archiving/PITR dipertimbangkan untuk skala produksi besar.
4. **Ketergantungan dependensi `next@16.4.0` (dicatat di `docs/keamanan.md`):** Pembaruan ke `next@16.5.3` membutuhkan upgrade eksplisit dengan uji regresi penuh agar tidak mengganggu fitur `use cache`.

---

## 3. Tautan Bukti Terkait (`sec-0.3`)
- **Bagian A:** [`firewall-rules.md`](./firewall-rules.md), [`scan-before.txt`](./scan-before.txt), [`scan-after.txt`](./scan-after.txt), [`tls-check.txt`](./tls-check.txt), [`data-classification.md`](./data-classification.md), [`secrets.md`](./secrets.md), [`gitleaks.json`](./gitleaks.json), [`backup-restore.md`](./backup-restore.md)
- **Bagian B:** [`detection/alerts-analysis.md`](./detection/alerts-analysis.md), [`detection/detektor.ts`](./detection/detektor.ts), [`detection/simulasi-deteksi.ts`](./detection/simulasi-deteksi.ts), [`playbooks/playbook-incident-response.md`](./playbooks/playbook-incident-response.md), [`bcp.md`](./bcp.md), [`tabletop-report.md`](./tabletop-report.md)
