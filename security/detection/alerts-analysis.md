# Analisis Peringatan Deteksi Keamanan (`alerts-analysis.md`) — ShiinaLab PC Builder

**Konteks**: Latihan 4 & Checkpoint 3 Tugas 3 (Keamanan Komputasi dan Siber)  
**Sinkronisasi Waktu**: Seluruh container & host VM tersinkron NTP (`chrony`, zona UTC ISO-8601 pada `lib/log-keamanan.ts`)  
**Skrip Simulasi**: `npx tsx security/detection/simulasi-deteksi.ts`

---

## 1. Ringkasan 3 Aturan Deteksi Aktif

| Rule ID | Berkas Aturan | Skenario Serangan | Ambang & Jendela | Severity |
| :--- | :--- | :--- | :--- | :---: |
| `SHIINA-DET-001` | `security/detection/rule-bruteforce-login.yaml` | Tebak kata sandi pada `POST /api/auth/sign-in/email` | ≥ 5 `login_gagal` / 60 detik per IP | `HIGH` |
| `SHIINA-DET-002` | `security/detection/rule-idor-burst.yaml` | Percobaan IDOR pada `PATCH`/`DELETE /api/v1/komponen/[id]` | ≥ 3 `akses_ditolak` / 120 detik per `userId` | `HIGH` |
| `SHIINA-DET-003` | `security/detection/rule-admin-enum.yaml` | Probing endpoint admin `GET /api/v1/pengguna` oleh non-admin | ≥ 3 `akses_admin_ditolak` / 300 detik per subjek | `MEDIUM` |

---

## 2. Hasil Simulasi & Pemilahan True Positive vs False Positive

Hasil eksekusi `npx tsx security/detection/simulasi-deteksi.ts` (14 entri log sintetis):

| No | Skenario Simulasi | Waktu Deteksi (dari kejadian ke-1) | Peringatan Muncul? | Klasifikasi | Bukti Log & Alasan |
| :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | 6× tebak kata sandi dalam 25 detik (`ip=192.168.56.50`, `email=uj***@contoh.local`) | **20 detik** (pada kegagalan ke-5) | Ya (`SHIINA-DET-001`) | **True Positive** | Pola otomatis dengan jeda konsisten 5 detik dan 6 kegagalan beruntun; Better Auth mengembalikan `429` mulai percobaan ke-6. |
| 2 | Pengguna biasa salah ketik kata sandi 2× dalam 15 detik (`ip=192.168.56.77`, `email=an***@contoh.local`) | — | Tidak | **True Negative** *(bebas False Positive)* | Di bawah ambang 5 kegagalan/60 detik sehingga tidak menimbulkan kebisingan (*alert fatigue*). |
| 3 | 3× percobaan IDOR mengubah komponen milik pengguna lain (`userId=u-uji-budi`, `itemId=47,48,49`) | **25 detik** (pada penolakan ke-3) | Ya (`SHIINA-DET-002`) | **True Positive** | Pemindaian berurutan ID komponen milik akun lain (`47 → 48 → 49`), seluruhnya ditolak `404` oleh `updateMany` + `cakupanKomponen()`. |
| 4 | 3× akses non-admin ke `GET /api/v1/pengguna` (`userId=u-uji-tamu`) | **50 detik** (pada penolakan ke-3) | Ya (`SHIINA-DET-003`) | **True Positive** | Pengulangan permintaan ke rute administratif yang selalu diblokir `403` oleh `wajibAdmin()`. |

---

## 3. Penyetelan (*Tuning*) Aturan untuk Mengurangi False Positive
- **Sebelum tuning**: Ambang awal 2× `login_gagal` dalam 60 detik memicu *false positive* saat pengguna normal salah mengetik kata sandi dua kali.
- **Sesudah tuning**: Ambang `SHIINA-DET-001` dinaikkan menjadi **5× dalam 60 detik** agar selaras dengan `rateLimit` Better Auth (`5 req / 60s`), sehingga salah ketik wajar tidak memicu peringatan sementara serangan brute force tetap tertangkap dalam hitungan detik.
