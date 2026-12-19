# Playbook Incident Response — ShiinaLab PC Builder

**Konteks**: Checkpoint 4 & Tugas 3 Bagian B (Keamanan Komputasi dan Siber)  
**Cakupan Insiden**: (1) Serangan Brute-Force / Pengambilalihan Akun, (2) Kebocoran Secret / Kunci Penandatanganan, (3) Gangguan / Korupsi Database PostgreSQL.

---

## 1. Peran & Tanggung Jawab

| Peran | Tanggung Jawab Utama |
| :--- | :--- |
| **Incident Commander (IC)** | Memimpin keputusan penahanan (*containment*), menyetujui eskalasi/rotasi kunci, dan mencatat kronologi insiden |
| **Security / Detection Analyst** | Memverifikasi peringatan (`SHIINA-DET-001/002/003`), memilah *true/false positive* dari log terpusat, dan mengamankan bukti forensik |
| **Infrastructure & App Owner** | Menjalankan aksi penahanan (`ufw`, isolasi container, rotasi `.env`/kunci Ed25519), serta menjalankan pemulihan backup (`scripts/backup-restore-pg.sh`) |

---

## 2. Alur Respons & *Decision Points*

### Tahap 1 — Deteksi & Triase (Target: ≤ 5 menit)
- Periksa peringatan dari `security/detection/detektor.ts` dan log JSON `lib/log-keamanan.ts`.
- **Decision Point 1**: Apakah kejadian terkonfirmasi **True Positive**?
  - Jika **Tidak** (*False Positive*) → catat di `alerts-analysis.md`, lakukan tuning ambang, tutup tiket.
  - Jika **Ya** (*True Positive*) → aktifkan status Insiden, lanjut ke Tahap 2.

### Tahap 2 — Penahanan (*Containment*) (Target: ≤ 5 menit)
- **Untuk Brute-Force / Probing (`SHIINA-DET-001` / `003`)**:
  1. Verifikasi rate limit Better Auth (`429`) aktif.
  2. Blokir IP penyerang di firewall host: `sudo ufw insert 1 deny from <IP_PENYERANG> to any`.
- **Untuk IDOR / Penyalahgunaan Akun (`SHIINA-DET-002`)**:
  1. Cabut seluruh sesi aktif pengguna terkait pada tabel `session` PostgreSQL.
  2. Kunci akun sementara dan periksa riwayat mutasi `Komponen`.
- **Untuk Kebocoran Secret / Kunci Privat (`SIGNING_PRIVATE_KEY` / `BETTER_AUTH_SECRET`)**:
  1. **Decision Point 2**: Apakah kunci privat atau kredensial DB sempat terekspos?
     - Jika **Ya** → segera panggil `cabutKunci(keyId, alasan)` (`REVOKED`), rotasi ke `keyId` baru (`rotasiKunci`), ganti `BETTER_AUTH_SECRET` / `POSTGRES_PASSWORD`, dan restart container.

### Tahap 3 — Pemulihan (*Recovery*) (Target RTO: ≤ 15 menit, RPO: ≤ 24 jam)
1. Jika database terdampak/korup, jalankan `scripts/backup-restore-pg.sh` dari salinan harian terakhir yang terverifikasi `sha256sum`.
2. Jalankan uji asap (*smoke test*): `GET /api/v1/komponen`, login akun uji, dan `npm run test:run`.
3. **Decision Point 3**: Apakah seluruh layanan sehat, `nmap` hanya membuka 22/80/443, dan `gitleaks` bersih?
   - Jika **Ya** → kembalikan layanan penuh dan pantau log selama 24 jam.

### Tahap 4 — Evaluasi Pascainsiden (*Post-Incident Review*)
- Susun laporan kronologi, evaluasi ketercapaian **RTO/RPO**, dan catat perbaikan konkret pada aturan deteksi atau kode aplikasi.
