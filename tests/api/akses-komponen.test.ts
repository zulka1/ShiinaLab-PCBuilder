import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import type { Pengguna } from "@/lib/otorisasi";
import { DELETE } from "@/app/api/v1/komponen/[id]/route";
import { GET as GET_PENGGUNA } from "@/app/api/v1/pengguna/route";
import { A, ADMIN, B, buatDataUji } from "@/tests/data-uji";

const mockAmbilSesi = vi.mocked(ambilSesi);

function buatCtx(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Matriks Akses API Modul 10 (/api/v1/komponen/[id] & /api/v1/pengguna)", () => {
  let komponenId: number;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { komponenMilikA } = await buatDataUji();
    komponenId = komponenMilikA.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each<{
    skenario: string;
    sesi: Pengguna | null;
    statusDiharapkan: number;
    sisaBaris: number;
  }>([
    {
      skenario: "tanpa sesi ditolak dengan 401",
      sesi: null,
      statusDiharapkan: 401,
      sisaBaris: 1,
    },
    {
      skenario: "pengguna lain B (IDOR) ditolak dengan 404",
      sesi: B,
      statusDiharapkan: 404,
      sisaBaris: 1,
    },
    {
      skenario: "pemilik A berhasil menghapus dengan 204",
      sesi: A,
      statusDiharapkan: 204,
      sisaBaris: 0,
    },
    {
      skenario: "ADMIN berhasil menghapus dengan 204",
      sesi: ADMIN,
      statusDiharapkan: 204,
      sisaBaris: 0,
    },
  ])(
    "DELETE /api/v1/komponen/[id]: $skenario",
    async ({ sesi, statusDiharapkan, sisaBaris }) => {
      mockAmbilSesi.mockResolvedValue(sesi);

      const req = new Request(`http://localhost:3000/api/v1/komponen/${komponenId}`, {
        method: "DELETE",
      });
      const res = await DELETE(req, buatCtx(String(komponenId)));

      expect(res.status).toBe(statusDiharapkan);
      const jumlah = await prisma.komponen.count({ where: { id: komponenId } });
      expect(jumlah).toBe(sisaBaris);
    },
  );

  it.each<{
    skenario: string;
    sesi: Pengguna | null;
    statusDiharapkan: number;
  }>([
    {
      skenario: "tanpa sesi ditolak dengan 401",
      sesi: null,
      statusDiharapkan: 401,
    },
    {
      skenario: "PENGGUNA A ditolak dengan 403",
      sesi: A,
      statusDiharapkan: 403,
    },
    {
      skenario: "ADMIN diizinkan dengan 200",
      sesi: ADMIN,
      statusDiharapkan: 200,
    },
  ])(
    "GET /api/v1/pengguna: $skenario",
    async ({ sesi, statusDiharapkan }) => {
      mockAmbilSesi.mockResolvedValue(sesi);

      const req = new Request("http://localhost:3000/api/v1/pengguna", {
        method: "GET",
      });
      const res = await GET_PENGGUNA(req);

      expect(res.status).toBe(statusDiharapkan);
      if (statusDiharapkan === 200) {
        const json = await res.json();
        expect(Array.isArray(json.data)).toBe(true);
        expect(json.data.length).toBeGreaterThanOrEqual(3);
        expect(json.data[0]).toHaveProperty("email");
        expect(json.data[0]).toHaveProperty("role");
        expect(json.data[0]).not.toHaveProperty("password");
      }
    },
  );
});
