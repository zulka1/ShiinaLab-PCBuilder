import { describe, expect, it } from "vitest";
import {
  evaluasiAturanDeteksi,
  type LogKeamananEntri,
} from "@/security/detection/detektor";

const baseMs = Date.parse("2026-12-19T05:10:00.000Z");
const ts = (offsetSec: number) => new Date(baseMs + offsetSec * 1000).toISOString();

describe("Aturan Deteksi Keamanan KKS (SHIINA-DET-001, 002, 003)", () => {
  it("Memicu tepat 3 peringatan True Positive dan 0 False Positive pada skenario gabungan", () => {
    const logs: LogKeamananEntri[] = [
      // Skenario 1: Brute force 6x dalam 25 detik -> SHIINA-DET-001
      ...[0, 5, 10, 15, 20, 25].map((d) => ({
        waktu: ts(d),
        jenis: "login_gagal" as const,
        ip: "192.168.56.50",
        email: "uj***@contoh.local",
        rute: "POST /api/auth/sign-in/email",
      })),
      // Salah ketik normal 2x -> TIDAK boleh memicu alert (0 False Positive)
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
      // Skenario 2: IDOR 3x -> SHIINA-DET-002
      ...[70, 82, 95].map((d, idx) => ({
        waktu: ts(d),
        jenis: "akses_ditolak" as const,
        ip: "192.168.56.51",
        userId: "u-uji-budi",
        itemId: 47 + idx,
        rute: "PATCH /api/v1/komponen/[id]",
      })),
      // Skenario 3: Admin probing 3x -> SHIINA-DET-003
      ...[120, 145, 170].map((d) => ({
        waktu: ts(d),
        jenis: "akses_admin_ditolak" as const,
        ip: "192.168.56.52",
        userId: "u-uji-tamu",
        rute: "GET /api/v1/pengguna",
      })),
    ];

    const alerts = evaluasiAturanDeteksi(logs);
    expect(alerts).toHaveLength(3);
    expect(alerts.map((a) => a.ruleId)).toEqual([
      "SHIINA-DET-001",
      "SHIINA-DET-002",
      "SHIINA-DET-003",
    ]);
    expect(alerts.every((a) => a.klasifikasiAwal === "TRUE_POSITIVE")).toBe(true);
  });

  it("Tidak memicu SHIINA-DET-001 jika 5 kegagalan login tersebar di luar jendela 60 detik", () => {
    const logs: LogKeamananEntri[] = [0, 30, 65, 100, 140].map((d) => ({
      waktu: ts(d),
      jenis: "login_gagal",
      ip: "192.168.56.88",
      email: "us***@contoh.local",
      rute: "POST /api/auth/sign-in/email",
    }));

    const alerts = evaluasiAturanDeteksi(logs);
    expect(alerts).toHaveLength(0);
  });
});
