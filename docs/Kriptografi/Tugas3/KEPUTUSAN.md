# KEPUTUSAN.md — Manajemen Kunci & Siklus Hidup Kunci (Tugas 3 Kriptografi)

**Produk**: ShiinaLab PC Builder  
**Branch Eksperimen**: `eksperimen-pekan-11`  
**Referensi Standar**: NIST SP 800-57 Part 1 Rev. 5, RFC 8032 (Ed25519), OWASP Key Management Cheat Sheet  
**Implementasi**: `lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`, `lib/crypto-key-manager.ts`

---

## 1. Kebutuhan Produk
ShiinaLab PC Builder menandatangani **Manifest Rakitan PC** (*PC Build Quote*) secara digital dengan **Ed25519** agar kuotasi komponen dan total harga tidak dapat dipalsukan. Sistem membutuhkan pengelolaan siklus hidup kunci yang mencakup:
1. **Pembangkitan** kunci menggunakan CSPRNG (`crypto.generateKeyPairSync("ed25519")`).
2. **Penyimpanan** kunci privat di luar repository Git (environment variable / file secret `chmod 600`).
3. **Rotasi berkala** tanpa membatalkan verifikasi manifest lama yang sah.
4. **Pencabutan darurat (*revocation*)** secara *fail-closed* bila kunci privat diduga bocor.
5. **Pemusnahan (*destruction*)** material kunci dari memori (`Buffer.fill(0)`) saat masa berlaku berakhir.

---

## 2. Perbandingan Alternatif

| Kriteria | Alternatif A: Kunci Statis Tunggal di `.env` | Alternatif B: Key Registry Multi-Versi (`kid`) + Status Siklus Hidup *(Dipilih)* | Alternatif C: Cloud KMS / HSM Terkelola (AWS KMS / GCP KMS) |
| :--- | :--- | :--- | :--- |
| **Rotasi tanpa downtime** | Buruk — mengganti kunci langsung mematahkan seluruh verifikasi manifest lama | **Baik** — kunci lama turun ke `VERIFY_ONLY`, kunci baru `ACTIVE` | Sangat baik — rotasi otomatis di level HSM |
| **Pencabutan darurat (*revocation*)** | Sulit — tidak ada mekanisme status per versi kunci | **Baik** — status `REVOKED` langsung menolak verifikasi (*fail-closed*) | Sangat baik — disable/schedule deletion via API |
| **Biaya & kompleksitas deployment** | Gratis, sangat sederhana | **Gratis**, mandiri di 1 VM/container, cocok untuk produk skala individu | Berbayar, butuh akun cloud & latensi jaringan eksternal |
| **Isolasi kunci privat** | Cukup (file `.env` di luar repo) | **Baik** (env/secret file `chmod 600` + zeroing buffer saat rotasi/cabut) | Tertinggi (kunci tidak pernah keluar dari HSM) |
| **Auditabilitas (`kid`)** | Rendah (tidak tahu versi kunci yang menandatangani) | **Tinggi** (setiap manifest membawa `keyId` eksplisit) | Tinggi (CloudTrail / audit log) |

---

## 3. Keputusan Arsitektur
Memilih **Alternatif B — Key Registry Multi-Versi berbasis `keyId` dengan Siklus Hidup Eksplisit (`ACTIVE` → `VERIFY_ONLY` → `REVOKED` / `DESTROYED`)**:
- **Alasan utama**: Memenuhi seluruh tahapan siklus hidup NIST SP 800-57 (pembangkitan, penyimpanan aman di luar repo, rotasi mulus, pencabutan *fail-closed*, dan pemusnahan buffer memori) tanpa ketergantungan layanan berbayar, serta dapat diuji deterministik melalui Vitest (`tests/kripto/key-lifecycle.test.ts`).
- **Jadwal & Kebijakan Operasional**:
  - Rotasi rutin kunci penandatangan setiap **90 hari** (atau segera jika ada indikasi kebocoran).
  - Masa tenggang `VERIFY_ONLY` selama **30 hari** sebelum kunci lama dipindahkan ke `DESTROYED`.
  - Kunci privat tidak pernah disimpan di repository Git (diverifikasi dengan `gitleaks` pada seluruh riwayat commit).
