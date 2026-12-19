# Checkpoint 2 Tugas 3 — Integrasi Alur Utama (Kunci Publik Ed25519)

**Produk**: ShiinaLab PC Builder  
**Endpoint Terintegrasi**:
- `POST /api/v1/rakitan/tanda-tangan` (`app/api/v1/rakitan/tanda-tangan/route.ts`)
- `POST /api/v1/rakitan/verifikasi` (`app/api/v1/rakitan/verifikasi/route.ts`)

---

## 1. Alur Data Integrasi

```text
[Klien / BuilderWorkspace UI]
   │  POST /api/v1/rakitan/tanda-tangan { judul, komponenIds[] } (dengan cookie sesi)
   ▼
[Route Handler + ambilSesi() + Validasi Zod strictObject]
   │  Ambil harga & metadata asli dari PostgreSQL (prisma.komponen.findMany)
   │  Ikat pemilikId dari sesi + hitung totalHarga di server + serialisasiKanonis
   ▼
[PengelolaKunciEd25519 — lib/crypto-key-store.ts] ◄── SIGNING_PRIVATE_KEY (env / luar repo)
   │  Hasilkan tandaTanganBase64 (64 byte) + keyId + sidikJariKunciPublik (SHA-256)
   ▼
[Klien / Verifikator]
   │  POST /api/v1/rakitan/verifikasi { algoritma, keyId, manifest, tandaTanganBase64 }
   │  (menolak publicKeyPem dari klien -> 422)
   ▼
[Registry Verifier — Fail-Closed] ◄── Kunci Publik Server by keyId (ACTIVE / VERIFY_ONLY / REVOKED)
   │  { valid: true | false, keyId, statusKunci, sidikJariKunciPublik, alasan }
```

---

## 2. Tabel Peran Kunci

| Kunci | Algoritma | Pemilik | Penyimpanan |
| :--- | :--- | :--- | :--- |
| `SIGNING_PRIVATE_KEY` | Ed25519 (PKCS#8 PEM) | Server ShiinaLab | Environment variable di luar repository (fail-closed di production) |
| `SIGNING_PUBLIC_KEY` | Ed25519 (SPKI PEM) | Publik / Verifikator | Dikembalikan bersama respons / registry kunci publik non-rahasia |

---

## 3. Hasil Skenario Uji (`tests/kripto/pubkey-integrasi.test.ts`)

| No | Skenario Uji | Tipe | Hasil |
| :---: | :--- | :--- | :---: |
| 1 | Penandatanganan manifest rakitan & verifikasi sah | Normal | Lulus |
| 2 | Serialisasi kanonis deterministik untuk urutan properti berbeda | Normal | Lulus |
| 3 | Modifikasi `totalHarga` pada manifest (tampering) | Negatif | Lulus (Ditolak `valid: false`) |
| 4 | Modifikasi 1 bit pada `tandaTanganBase64` | Negatif | Lulus (Ditolak `valid: false`) |
| 5 | Verifikasi dengan kunci publik pasangan lain | Negatif | Lulus (Ditolak `valid: false`) |
| 6 | Payload `items: []` ditolak dengan `422 application/problem+json` | Negatif | Lulus |
