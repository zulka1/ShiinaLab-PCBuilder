import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    komponen: {
      updateMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/komponen/[id]/route";

const mockAmbilSesi = vi.mocked(ambilSesi);
const mockUpdateMany = vi.mocked(prisma.komponen.updateMany);
const mockFindUnique = vi.mocked(prisma.komponen.findUnique);

function buatRequestPatch(id: number, body: Record<string, unknown>) {
  return new Request(`http://localhost:3000/api/v1/komponen/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function buatCtx(id: number) {
  return { params: Promise.resolve({ id: String(id) }) };
}

describe("Unit Test Regresi IDOR — PATCH /api/v1/komponen/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 401 saat permintaan datang tanpa sesi", async () => {
    mockAmbilSesi.mockResolvedValue(null);

    const res = await PATCH(
      buatRequestPatch(47, { nama: "Nama Baru Tanpa Sesi" }),
      buatCtx(47),
    );

    expect(res.status).toBe(401);
    expect(mockUpdateMany).not.toHaveBeenCalled();
  });

  it("mengembalikan 404 saat PENGGUNA Budi mengubah komponen milik Ani dan memfilter pemilikId", async () => {
    mockAmbilSesi.mockResolvedValue({
      id: "u-budi",
      peran: "PENGGUNA",
      name: "Budi",
      email: "budi@contoh.test",
    });
    mockUpdateMany.mockResolvedValue({ count: 0 });

    const res = await PATCH(
      buatRequestPatch(47, { nama: "Upaya IDOR oleh Budi" }),
      buatCtx(47),
    );

    expect(res.status).toBe(404);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { id: 47, pemilikId: "u-budi" },
      data: { nama: "Upaya IDOR oleh Budi" },
    });
  });

  it("mengembalikan 200 saat ADMIN mengubah komponen milik Ani tanpa pembatasan pemilikId", async () => {
    mockAmbilSesi.mockResolvedValue({
      id: "u-admin",
      peran: "ADMIN",
      name: "Admin",
      email: "admin@contoh.test",
    });
    mockUpdateMany.mockResolvedValue({ count: 1 });
    mockFindUnique.mockResolvedValue({
      id: 47,
      nama: "Diubah Resmi oleh Admin",
      kategori: "Motherboard",
      harga: 4500000,
      deskripsi: "Motherboard AM5 DDR5 milik Ani.",
      tersedia: true,
      gambar: null,
      dibuatPada: new Date(),
    } as never);

    const res = await PATCH(
      buatRequestPatch(47, { nama: "Diubah Resmi oleh Admin" }),
      buatCtx(47),
    );

    expect(res.status).toBe(200);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { id: 47 },
      data: { nama: "Diubah Resmi oleh Admin" },
    });
  });
});
