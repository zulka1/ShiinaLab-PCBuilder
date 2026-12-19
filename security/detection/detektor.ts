/**
 * Engine Deteksi & Simulasi Log Keamanan — ShiinaLab PC Builder
 * Memproses log JSON satu-baris (format lib/log-keamanan.ts, timestamp UTC ISO-8601)
 * untuk Latihan 4 (Brute Force Login) dan Checkpoint 3 (3 Skenario Deteksi).
 */

export interface LogKeamananEntri {
  waktu: string; // ISO-8601 UTC (tersinkron NTP/chrony)
  jenis: "login_gagal" | "akses_ditolak" | "akses_admin_ditolak";
  ip: string;
  userId?: string;
  email?: string; // sudah disamarkan (mis. uj***@contoh.local)
  itemId?: number;
  rute: string;
}

export interface PeringatanDeteksi {
  ruleId: "SHIINA-DET-001" | "SHIINA-DET-002" | "SHIINA-DET-003";
  severity: "HIGH" | "MEDIUM";
  judul: string;
  subjek: string;
  jumlahKejadian: number;
  jendelaDetik: number;
  waktuPemicu: string;
  klasifikasiAwal: "TRUE_POSITIVE" | "FALSE_POSITIVE";
  catatan: string;
}

export function evaluasiAturanDeteksi(logs: LogKeamananEntri[]): PeringatanDeteksi[] {
  const alerts: PeringatanDeteksi[] = [];
  const terurut = [...logs].sort(
    (a, b) => new Date(a.waktu).getTime() - new Date(b.waktu).getTime()
  );

  // Aturan 1 (SHIINA-DET-001): Brute Force Login (>= 5 login_gagal dalam 60 detik per IP)
  const gagalPerIp = new Map<string, LogKeamananEntri[]>();
  for (const entri of terurut) {
    if (entri.jenis !== "login_gagal") continue;
    const daftar = gagalPerIp.get(entri.ip) ?? [];
    daftar.push(entri);
    const tSekarang = new Date(entri.waktu).getTime();
    const dalamJendela = daftar.filter(
      (e) => tSekarang - new Date(e.waktu).getTime() <= 60_000
    );
    gagalPerIp.set(entri.ip, dalamJendela);

    if (dalamJendela.length === 5) {
      alerts.push({
        ruleId: "SHIINA-DET-001",
        severity: "HIGH",
        judul: "Tebak Kata Sandi Berulang (Login Brute Force)",
        subjek: `ip=${entri.ip}, email=${entri.email ?? "-"}`,
        jumlahKejadian: dalamJendela.length,
        jendelaDetik: 60,
        waktuPemicu: entri.waktu,
        klasifikasiAwal: "TRUE_POSITIVE",
        catatan: "5 percobaan login gagal dalam <=60 detik memicu peringatan & rate limit 429.",
      });
    }
  }

  // Aturan 2 (SHIINA-DET-002): Percobaan IDOR Berulang (>= 3 akses_ditolak dalam 120 detik per userId)
  const idorPerUser = new Map<string, LogKeamananEntri[]>();
  for (const entri of terurut) {
    if (entri.jenis !== "akses_ditolak" || !entri.userId) continue;
    const daftar = idorPerUser.get(entri.userId) ?? [];
    daftar.push(entri);
    const tSekarang = new Date(entri.waktu).getTime();
    const dalamJendela = daftar.filter(
      (e) => tSekarang - new Date(e.waktu).getTime() <= 120_000
    );
    idorPerUser.set(entri.userId, dalamJendela);

    if (dalamJendela.length === 3) {
      alerts.push({
        ruleId: "SHIINA-DET-002",
        severity: "HIGH",
        judul: "Percobaan Akses Lintas Pemilik Berulang (IDOR Probe)",
        subjek: `userId=${entri.userId}, rute=${entri.rute}`,
        jumlahKejadian: dalamJendela.length,
        jendelaDetik: 120,
        waktuPemicu: entri.waktu,
        klasifikasiAwal: "TRUE_POSITIVE",
        catatan: "Pengguna mencoba memodifikasi/menghapus >=3 ID komponen milik pengguna lain.",
      });
    }
  }

  // Aturan 3 (SHIINA-DET-003): Probing Endpoint Admin (>= 3 akses_admin_ditolak dalam 300 detik per IP/userId)
  const adminProbe = new Map<string, LogKeamananEntri[]>();
  for (const entri of terurut) {
    if (entri.jenis !== "akses_admin_ditolak") continue;
    const kunci = entri.userId ?? entri.ip;
    const daftar = adminProbe.get(kunci) ?? [];
    daftar.push(entri);
    const tSekarang = new Date(entri.waktu).getTime();
    const dalamJendela = daftar.filter(
      (e) => tSekarang - new Date(e.waktu).getTime() <= 300_000
    );
    adminProbe.set(kunci, dalamJendela);

    if (dalamJendela.length === 3) {
      alerts.push({
        ruleId: "SHIINA-DET-003",
        severity: "MEDIUM",
        judul: "Probing Endpoint Khusus Admin (/api/v1/pengguna)",
        subjek: `subjek=${kunci}, rute=${entri.rute}`,
        jumlahKejadian: dalamJendela.length,
        jendelaDetik: 300,
        waktuPemicu: entri.waktu,
        klasifikasiAwal: "TRUE_POSITIVE",
        catatan: "Akun non-admin berulang kali mengakses endpoint administratif (HTTP 403).",
      });
    }
  }

  return alerts;
}
