import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { GET, POST } from "@/app/api/v1/komponen/route";

const BASE_URL = "http://localhost:3000/api/v1/komponen";
const TEST_USER_ID = "u-vitest-komponen";

describe("Route Handler /api/v1/komponen", () => {
  beforeEach(async () => {
    expect(process.env.DATABASE_URL).toContain("produk_test");
    vi.clearAllMocks();

    await prisma.ulasan.deleteMany();
    await prisma.komponen.deleteMany();
    await prisma.user.deleteMany({ where: { id: TEST_USER_ID } });

    await prisma.user.create({
      data: {
        id: TEST_USER_ID,
        name: "Pengguna Uji Komponen",
        email: "komponen-uji@contoh.local",
        emailVerified: true,
        role: "PENGGUNA",
      },
    });

    vi.mocked(ambilSesi).mockResolvedValue({
      id: TEST_USER_ID,
      name: "Pengguna Uji Komponen",
      email: "komponen-uji@contoh.local",
      peran: "PENGGUNA",
    });

    await prisma.komponen.create({
      data: {
        nama: "AMD Ryzen 5 7600 Uji Vitest",
        kategori: "Processor",
        harga: 3450000,
        deskripsi: "Prosesor 6-core AM5 sintetis untuk pengujian otomatis Modul 9.",
        tersedia: true,
        gambar: null,
        pemilikId: TEST_USER_ID,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/komponen mengembalikan 200 dengan 1 data sintetis dan meta paginasi", async () => {
    const res = await GET(new Request(`${BASE_URL}?halaman=1&batas=10`));
    const json = (await res.json()) as {
      data: Array<{ nama: string; kategori: string }>;
      meta: { halaman: number; batas: number; total: number; totalHalaman: number };
    };

    expect(res.status).toBe(200);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].nama).toBe("AMD Ryzen 5 7600 Uji Vitest");
    expect(json.meta).toEqual({
      halaman: 1,
      batas: 10,
      total: 1,
      totalHalaman: 1,
    });
  });

  it("GET /api/v1/komponen?batas=500 mengembalikan 400 application/problem+json", async () => {
    const res = await GET(new Request(`${BASE_URL}?batas=500`));
    const json = (await res.json()) as { status: number; errors?: unknown[] };

    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(400);
  });

  it("POST /api/v1/komponen valid mengembalikan 201, header Location, dan memanggil revalidateTag", async () => {
    const payload = {
      nama: "MSI B650M Mortar WiFi Uji Vitest",
      kategori: "Motherboard",
      harga: 3100000,
      deskripsi: "Motherboard Micro-ATX AM5 DDR5 untuk pengujian POST Vitest.",
      tersedia: true,
      gambar: null,
    };

    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    const json = (await res.json()) as { data: { id: number; nama: string } };

    expect(res.status).toBe(201);
    expect(res.headers.get("location")).toBe(`/api/v1/komponen/${json.data.id}`);
    expect(json.data.nama).toBe(payload.nama);
    expect(revalidateTag).toHaveBeenCalledWith("komponen", "max");

    const tersimpan = await prisma.komponen.findUnique({ where: { id: json.data.id } });
    expect(tersimpan?.pemilikId).toBe(TEST_USER_ID);
  });

  it("POST /api/v1/komponen tanpa sesi mengembalikan 401 application/problem+json", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: "Komponen Tanpa Sesi",
          kategori: "Processor",
          harga: 3000000,
          deskripsi: "Seharusnya ditolak 401 karena belum login.",
        }),
      }),
    );

    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "JSON rusak",
      body: "{nama: rusak",
      expectedStatus: 400,
    },
    {
      label: "field wajib kosong",
      body: JSON.stringify({
        nama: "",
        kategori: "Processor",
        harga: 3000000,
        deskripsi: "",
      }),
      expectedStatus: 422,
    },
    {
      label: "nilai kategori di luar pilihan enum",
      body: JSON.stringify({
        nama: "Komponen Kategori Salah",
        kategori: "BukanKategori",
        harga: 2500000,
        deskripsi: "Deskripsi cukup panjang namun kategori tidak valid.",
      }),
      expectedStatus: 422,
    },
  ])(
    "POST /api/v1/komponen gagal ($label) mengembalikan $expectedStatus problem+json tanpa revalidateTag",
    async ({ body, expectedStatus }) => {
      const res = await POST(
        new Request(BASE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
      );
      const json = (await res.json()) as { status: number };

      expect(res.status).toBe(expectedStatus);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
      expect(json.status).toBe(expectedStatus);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});
