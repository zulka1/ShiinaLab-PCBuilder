import { evaluasiAturanDeteksi, type LogKeamananEntri } from "./detektor";

/**
 * Skrip Simulasi Deteksi Serangan (Akun Uji Sintetis — Bukan Akun Nyata)
 * Jalankan: npx tsx security/detection/simulasi-deteksi.ts
 */
function main() {
  const baseMs = Date.parse("2026-12-19T05:10:00.000Z");
  const ts = (offsetSec: number) => new Date(baseMs + offsetSec * 1000).toISOString();

  const logSintetis: LogKeamananEntri[] = [
    // Skenario 1 (True Positive): 6x tebak kata sandi dalam 25 detik pada akun uji
    ...[0, 5, 10, 15, 20, 25].map((d) => ({
      waktu: ts(d),
      jenis: "login_gagal" as const,
      ip: "192.168.56.50",
      email: "uj***@contoh.local",
      rute: "POST /api/auth/sign-in/email",
    })),

    // Aktivitas normal (False Positive Check): 2x salah ketik password -> TIDAK boleh memicu alert
    {
      waktu: ts(40),
      jenis: "login_gagal",
      ip: "192.168.56.77",
      email: "an***@contoh.local",
      rute: "POST /api/auth/sign-in/email",
    },
    {
      waktu: ts(55),
      jenis: "login_gagal",
      ip: "192.168.56.77",
      email: "an***@contoh.local",
      rute: "POST /api/auth/sign-in/email",
    },

    // Skenario 2 (True Positive): 3x percobaan IDOR pada PATCH /api/v1/komponen/[id]
    ...[70, 82, 95].map((d, idx) => ({
      waktu: ts(d),
      jenis: "akses_ditolak" as const,
      ip: "192.168.56.51",
      userId: "u-uji-budi",
      itemId: 47 + idx,
      rute: "PATCH /api/v1/komponen/[id]",
    })),

    // Skenario 3 (True Positive): 3x probing endpoint khusus admin /api/v1/pengguna
    ...[120, 145, 170].map((d) => ({
      waktu: ts(d),
      jenis: "akses_admin_ditolak" as const,
      ip: "192.168.56.52",
      userId: "u-uji-tamu",
      rute: "GET /api/v1/pengguna",
    })),
  ];

  const peringatan = evaluasiAturanDeteksi(logSintetis);
  console.log("=== Hasil Simulasi Deteksi Keamanan ShiinaLab ===");
  console.log(`Total log diproses : ${logSintetis.length}`);
  console.log(`Total peringatan   : ${peringatan.length}\n`);
  for (const p of peringatan) {
    console.log(JSON.stringify(p));
  }

  if (peringatan.length !== 3) {
    console.error("GAGAL: diharapkan tepat 3 peringatan (3 skenario serangan, 0 false positive).");
    process.exit(1);
  }
}

main();
