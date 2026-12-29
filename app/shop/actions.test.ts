import { describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  komponen: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));
vi.mock("@/lib/layanan/komponen", () => ({
  buatKomponenMilik: vi.fn(),
  hapusKomponenMilik: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ambilSesi } from "@/lib/dal";
import { buatKomponenMilik, hapusKomponenMilik } from "@/lib/layanan/komponen";
import { hapusKomponen, simpanKomponen, ubahKomponen } from "./actions";

function buatForm(isi: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) {
    fd.set(k, v);
  }
  return fd;
}

const penggunaSesi = {
  id: "u-1",
  peran: "PENGGUNA" as const,
  name: "Pengguna Satu",
  email: "pengguna1@uji.local",
};

const dataSah = {
  nama: "RTX 5080 Founders Edition",
  kategori: "GraphicsCard",
  harga: "18500000",
  deskripsi: "Kartu grafis generasi terbaru untuk pengujian unit aksi.",
  tersedia: "on",
};

describe("simpanKomponen", () => {
  it("tanpa sesi: ditolak dan DAL tidak dipanggil", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    const hasil = await simpanKomponen({}, buatForm(dataSah));

    expect(hasil.pesan).toBe("Sesi berakhir. Silakan masuk kembali.");
    expect(buatKomponenMilik).not.toHaveBeenCalled();
  });

  it("validasi gagal: mengembalikan galat field dan tidak memanggil DAL", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(penggunaSesi);

    const hasil = await simpanKomponen({}, buatForm({ ...dataSah, nama: "ab" }));

    expect(hasil.pesan).toBe("Periksa kembali isian formulir.");
    expect(hasil.galat?.nama).toBeDefined();
    expect(buatKomponenMilik).not.toHaveBeenCalled();
  });

  it("pemilik diambil dari sesi, bukan dari formulir", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(penggunaSesi);
    vi.mocked(buatKomponenMilik).mockResolvedValue({
      id: 101,
      nama: dataSah.nama,
      kategori: "GraphicsCard",
      harga: 18500000,
      deskripsi: dataSah.deskripsi,
      tersedia: true,
      gambar: null,
      dibuatPada: new Date(),
      pemilikId: "u-1",
    });

    await expect(
      simpanKomponen({}, buatForm({ ...dataSah, pemilikId: "u-2" })),
    ).rejects.toThrow("NEXT_REDIRECT:/shop/101");

    expect(buatKomponenMilik).toHaveBeenCalledWith(
      penggunaSesi,
      expect.objectContaining({
        nama: dataSah.nama,
        kategori: "GraphicsCard",
        harga: 18500000,
      }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/shop");
    expect(redirect).toHaveBeenCalledWith("/shop/101");
  });
});

describe("ubahKomponen", () => {
  it("tanpa sesi: ditolak", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    const hasil = await ubahKomponen(10, {}, buatForm(dataSah));

    expect(hasil.pesan).toBe("Silakan masuk terlebih dahulu.");
    expect(prismaMock.komponen.update).not.toHaveBeenCalled();
  });

  it("target tidak ditemukan atau milik pengguna lain: tidak melakukan update", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(penggunaSesi);
    prismaMock.komponen.findFirst.mockResolvedValue(null);

    const hasil = await ubahKomponen(99, {}, buatForm(dataSah));

    expect(hasil.pesan).toBe("Item tidak ditemukan.");
    expect(prismaMock.komponen.update).not.toHaveBeenCalled();
  });

  it("pemilik sah: memperbarui komponen dan memvalidasi ulang cache", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(penggunaSesi);
    prismaMock.komponen.findFirst.mockResolvedValue({ id: 10 });
    prismaMock.komponen.update.mockResolvedValue({ id: 10 });

    const hasil = await ubahKomponen(10, {}, buatForm(dataSah));

    expect(hasil.pesan).toBe("Perubahan disimpan.");
    expect(prismaMock.komponen.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 10 } }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/shop/10");
  });
});

describe("hapusKomponen", () => {
  it("tanpa sesi: dialihkan ke /masuk tanpa memanggil DAL", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    await expect(hapusKomponen(10)).rejects.toThrow("NEXT_REDIRECT:/masuk");

    expect(hapusKomponenMilik).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/masuk");
  });

  it("pemilik sah: menghapus lewat DAL lalu mengalihkan ke /shop", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(penggunaSesi);
    vi.mocked(hapusKomponenMilik).mockResolvedValue(true);

    await expect(hapusKomponen(10)).rejects.toThrow("NEXT_REDIRECT:/shop");

    expect(hapusKomponenMilik).toHaveBeenCalledWith(penggunaSesi, 10);
    expect(revalidatePath).toHaveBeenCalledWith("/shop");
    expect(redirect).toHaveBeenCalledWith("/shop");
  });
});
