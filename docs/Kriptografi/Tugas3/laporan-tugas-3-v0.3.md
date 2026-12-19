# Laporan Tugas 3 (`v0.3`) — Kriptografi: Kunci Publik dan Manajemen Kunci

**Produk**: ShiinaLab PC Builder  
**Repository**: `https://github.com/zulka1/ShiinaLab-PCBuilder`  
**Tag Rilis**: `v0.3`

---

## Penunjuk Berkas Bagian A (50 Poin — Integrasi Kunci Publik Ed25519)
- **Modul Kriptografi**: `lib/crypto-pubkey.ts`, `lib/crypto-key-store.ts`
- **Integrasi Alur Utama (API & UI)**: `app/api/v1/rakitan/tanda-tangan/route.ts`, `app/api/v1/rakitan/verifikasi/route.ts`, `app/components/BuilderWorkspace.tsx`
- **Tabel Peran Kunci & Alur Data**: `docs/Kriptografi/Tugas3/checkpoint-1-tabel-peran-kunci.md`, `docs/Kriptografi/Tugas3/checkpoint-2-integrasi-alur-utama.md`
- **Pengujian Otomatis (8/8 Lulus, termasuk 6 uji negatif)**: `tests/kripto/pubkey-integrasi.test.ts` dan `scripts/latihan-pekan9-ed25519.ts`

## Penunjuk Berkas Bagian B (50 Poin — Fitur Manajemen & Siklus Hidup Kunci)
- **Pengelola Siklus Hidup Kunci & Endpoint Admin**: `lib/crypto-key-manager.ts` (`ACTIVE` → `VERIFY_ONLY` → `REVOKED` → `DESTROYED`), `app/api/v1/rakitan/kunci/route.ts` (rotasi & pencabutan khusus `ADMIN`)
- **Keputusan Desain & Perbandingan Alternatif**: `KEPUTUSAN.md` (Bagian II) dan `docs/Kriptografi/Tugas3/KEPUTUSAN.md`
- **Pengujian Siklus Hidup Kunci (5/5 Lulus, termasuk uji sebelum vs sesudah)**: `tests/kripto/key-lifecycle.test.ts`
- **Catatan Transparansi AI**: `AI_LOG.md`

## Perintah Verifikasi
```bash
npx vitest run tests/kripto/
npx tsx scripts/latihan-pekan9-ed25519.ts
```
