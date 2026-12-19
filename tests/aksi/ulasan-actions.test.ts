import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { hapusUlasan, tambahUlasan } from "@/app/shop/ulasan-actions";

describe("Server Actions Ulasan (Otorisasi Sisi Server)", () => {
  let komponenId: number;
  let ulasanId: number;

  beforeEach(async () => {
    expect(process.env.DATABASE_URL).toContain("produk_test");
    vi.clearAllMocks();

    await prisma.ulasan.deleteMany();
    await prisma.komponen.deleteMany();

    const komponen = await prisma.komponen.create({
      data: {
        nama: "Komponen Uji Ulasan",
        kategori: "Processor",
        harga: 3500000,
        deskripsi: "Komponen sintetis untuk uji otorisasi ulasan.",
        tersedia: true,
      },
    });
    komponenId = komponen.id;

    const ulasan = await prisma.ulasan.create({
      data: {
        komponenId,
        nama: "Reviewer Sintetis",
        nilai: 5,
        komentar: "Performa sangat stabil untuk rakitan 1440p.",
      },
    });
    ulasanId = ulasan.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("tambahUlasan: ditolak jika tanpa sesi dan tidak menyimpan ke database", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const fd = new FormData();
    fd.set("nama", "Tamu Anonim");
    fd.set("nilai", "5");
    fd.set("komentar", "Mencoba kirim ulasan tanpa login.");

    const hasil = await tambahUlasan(komponenId, {}, fd);
    expect(hasil.pesan).toContain("masuk");
    expect(await prisma.ulasan.count({ where: { komponenId } })).toBe(1);
  });

  it("hapusUlasan: tanpa sesi ditolak dan ulasan tetap utuh", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    await hapusUlasan(ulasanId, komponenId);
    expect(await prisma.ulasan.count({ where: { id: ulasanId } })).toBe(1);
  });

  it("hapusUlasan: peran PENGGUNA non-admin ditolak dan ulasan tetap utuh", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({
      id: "u-non-admin",
      name: "Budi",
      email: "budi@contoh.local",
      peran: "PENGGUNA",
    });

    await hapusUlasan(ulasanId, komponenId);
    expect(await prisma.ulasan.count({ where: { id: ulasanId } })).toBe(1);
  });

  it("hapusUlasan: peran ADMIN diizinkan menghapus ulasan", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce({
      id: "u-admin",
      name: "Admin ShiinaLab",
      email: "admin@contoh.local",
      peran: "ADMIN",
    });

    await hapusUlasan(ulasanId, komponenId);
    expect(await prisma.ulasan.count({ where: { id: ulasanId } })).toBe(0);
  });
});
