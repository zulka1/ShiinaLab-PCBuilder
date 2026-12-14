import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import type { Pengguna } from "@/lib/otorisasi";
import { hapusItem } from "@/app/admin/actions";
import { A, B, buatDataUji } from "@/tests/data-uji";

const mockAmbilSesi = vi.mocked(ambilSesi);

describe("Server Action hapusItem (Otorisasi & Anti-IDOR)", () => {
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
    pesanDiharapkan: string;
    sisaBaris: number;
  }>([
    {
      skenario: "tanpa sesi ditolak dan baris tetap utuh",
      sesi: null,
      pesanDiharapkan: "Silakan masuk terlebih dahulu.",
      sisaBaris: 1,
    },
    {
      skenario: "pengguna lain B (IDOR) mendapat pesan 'Item tidak ditemukan.' dan baris tetap utuh",
      sesi: B,
      pesanDiharapkan: "Item tidak ditemukan.",
      sisaBaris: 1,
    },
    {
      skenario: "pemilik A berhasil menghapus dan sisa baris menjadi 0",
      sesi: A,
      pesanDiharapkan: "Item berhasil dihapus.",
      sisaBaris: 0,
    },
  ])(
    "hapusItem: $skenario",
    async ({ sesi, pesanDiharapkan, sisaBaris }) => {
      mockAmbilSesi.mockResolvedValue(sesi);

      const formData = new FormData();
      formData.set("id", String(komponenId));

      const hasil = await hapusItem({}, formData);

      expect(hasil.pesan).toBe(pesanDiharapkan);
      const jumlah = await prisma.komponen.count({ where: { id: komponenId } });
      expect(jumlah).toBe(sisaBaris);
    },
  );
});
