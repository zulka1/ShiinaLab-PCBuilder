# Laporan Tugas 3 (`sec-0.3`) — Keamanan Komputasi dan Siber

**Produk**: ShiinaLab PC Builder  
**Repository**: `https://github.com/zulka1/ShiinaLab-PCBuilder`  
**Penanda (Tag)**: `sec-0.3`

---

## Pemetaan Rubrik Penilaian (100 Poin)

### Bagian A — Keamanan Jaringan, Data, Secrets, & Analisis Risiko (50 Poin)

| Kriteria | Poin | Berkas Bukti Utama |
| :--- | :---: | :--- |
| **Firewall, segmentasi, TLS, dan secrets** | 20 | `docker-compose.yml`, `Caddyfile`, `security/firewall-rules.md`, `security/scan-before.txt`, `security/scan-after.txt`, `security/tls-check.txt`, `security/secrets.md`, `security/gitleaks.json` |
| **Perlindungan data, backup, dan pemulihan** | 10 | `security/data-classification.md`, `security/backup-restore.md`, `scripts/backup-restore-pg.sh` |
| **Analisis hasil uji terhadap risiko prioritas** | 20 | `security/risk-register.md` (perbandingan `sec-0.1`/`sec-0.2` → `sec-0.3`, risiko turun, risiko tersisa, & alasannya) |

### Bagian B — Security Logging, Deteksi, Playbook, & Simulasi Insiden (50 Poin)

| Kriteria | Poin | Berkas Bukti Utama |
| :--- | :---: | :--- |
| **Security logging dan aturan deteksi** | 15 | `lib/log-keamanan.ts`, `security/detection/rule-bruteforce-login.yaml`, `security/detection/rule-idor-burst.yaml`, `security/detection/rule-admin-enum.yaml`, `security/detection/detektor.ts`, `security/detection/simulasi-deteksi.ts`, `tests/security/detektor.test.ts` |
| **Analisis peringatan (TP vs FP & tuning)** | 10 | `security/detection/alerts-analysis.md` |
| **Playbook incident response & BCP (RTO/RPO)** | 10 | `security/playbooks/playbook-incident-response.md`, `security/bcp.md` |
| **Simulasi insiden & evaluasi pascainsiden** | 15 | `security/tabletop-report.md` |

---

## Panduan Singkat Demonstrasi Bagian A & B

1. **Bagian A (Jaringan, TLS, Secrets, Backup):**
   - Tunjukkan segmentasi `internal_network` (`internal: true`) pada `docker-compose.yml` dan TLS 1.2/1.3 + HSTS pada `Caddyfile`.
   - Di VM sendiri, jalankan `sudo ufw status verbose`, lalu dari laptop jalankan `nmap -sT -Pn -p 22,80,443,3000,5432 <IP_VM>` untuk membuktikan port `3000` dan `5432` tidak terbuka.
   - Tunjukkan `security/gitleaks.json`, `security/backup-restore.md` (~13 detik vs RTO 15 menit), serta penurunan skor risiko di `security/risk-register.md`.
2. **Bagian B (Deteksi & Respons Insiden):**
   - Jalankan ulang 3 skenario deteksi:
     ```bash
     npx tsx security/detection/simulasi-deteksi.ts
     npx vitest run tests/security/detektor.test.ts
     ```
   - Jelaskan pemilahan *True Positive* vs *False Positive* (`alerts-analysis.md`), *decision points* di `playbook-incident-response.md`, dan hasil evaluasi RTO/RPO gladi tabletop (`tabletop-report.md`).
