import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn().mockResolvedValue({
    id: "uji-admin",
    peran: "ADMIN",
    name: "Admin Utama",
    email: "admin@contoh.test",
  }),
}));

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { DELETE, GET, PATCH } from "@/app/api/v1/komponen/[id]/route";
import { GET as GET_ULASAN } from "@/app/api/v1/komponen/[id]/ulasan/route";

const BASE_URL = "http://localhost:3000/api/v1/komponen";

function buatCtx(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Route Handler /api/v1/komponen/[id] dan /ulasan", () => {
  let komponenId: number;

  beforeEach(async () => {
    expect(process.env.DATABASE_URL).toContain("produk_test");
    vi.clearAllMocks();

    await prisma.ulasan.deleteMany();
    await prisma.komponen.deleteMany();

    const dibuat = await prisma.komponen.create({
      data: {
        nama: "Corsair RM750e Uji Detail",
        kategori: "PowerSupply",
        harga: 1750000,
        deskripsi: "Power supply 750W 80+ Gold sintetis untuk uji rute dinamis.",
        tersedia: true,
        gambar: null,
      },
    });
    komponenId = dibuat.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/komponen/{id} mengembalikan 200 untuk ID yang ada", async () => {
    const res = await GET(
      new Request(`${BASE_URL}/${komponenId}`),
      buatCtx(String(komponenId)),
    );
    const json = (await res.json()) as { data: { id: number; nama: string } };

    expect(res.status).toBe(200);
    expect(json.data.id).toBe(komponenId);
    expect(json.data.nama).toBe("Corsair RM750e Uji Detail");
  });

  it("GET /api/v1/komponen/{id} mengembalikan 404 problem+json untuk ID tidak ada", async () => {
    const res = await GET(
      new Request(`${BASE_URL}/999999`),
      buatCtx("999999"),
    );

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("PATCH /api/v1/komponen/{id} valid mengembalikan 200 dan memanggil revalidateTag", async () => {
    const res = await PATCH(
      new Request(`${BASE_URL}/${komponenId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ harga: 1850000, tersedia: false }),
      }),
      buatCtx(String(komponenId)),
    );
    const json = (await res.json()) as {
      data: { harga: number; tersedia: boolean };
    };

    expect(res.status).toBe(200);
    expect(json.data.harga).toBe(1850000);
    expect(json.data.tersedia).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith("komponen", "max");
  });

  it("PATCH /api/v1/komponen/{id} dengan body {} mengembalikan 422 problem+json tanpa revalidateTag", async () => {
    const res = await PATCH(
      new Request(`${BASE_URL}/${komponenId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      buatCtx(String(komponenId)),
    );

    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE /api/v1/komponen/{id} tanpa relasi mengembalikan 204 lalu GET mengembalikan 404", async () => {
    const resDel = await DELETE(
      new Request(`${BASE_URL}/${komponenId}`, { method: "DELETE" }),
      buatCtx(String(komponenId)),
    );

    expect(resDel.status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledWith("komponen", "max");

    const resGet = await GET(
      new Request(`${BASE_URL}/${komponenId}`),
      buatCtx(String(komponenId)),
    );
    expect(resGet.status).toBe(404);
  });

  it("DELETE /api/v1/komponen/{id} untuk ID tidak ada mengembalikan 404 problem+json", async () => {
    const res = await DELETE(
      new Request(`${BASE_URL}/999999`, { method: "DELETE" }),
      buatCtx("999999"),
    );

    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE /api/v1/komponen/{id} yang masih memiliki ulasan mengembalikan 409 problem+json", async () => {
    await prisma.ulasan.create({
      data: {
        komponenId,
        nama: "Pengulas Sintetis",
        nilai: 5,
        komentar: "Sangat senyap dan stabil untuk rig workstation.",
      },
    });

    const res = await DELETE(
      new Request(`${BASE_URL}/${komponenId}`, { method: "DELETE" }),
      buatCtx(String(komponenId)),
    );

    expect(res.status).toBe(409);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("GET /api/v1/komponen/{id}/ulasan mengembalikan 200 dengan daftar ulasan komponen", async () => {
    await prisma.ulasan.create({
      data: {
        komponenId,
        nama: "Pengulas Uji",
        nilai: 4,
        komentar: "Kabel modular rapi dan mudah dipasang.",
      },
    });

    const res = await GET_ULASAN(
      new Request(`${BASE_URL}/${komponenId}/ulasan?halaman=1&batas=5`),
      buatCtx(String(komponenId)),
    );
    const json = (await res.json()) as {
      komponen: { id: number };
      data: Array<{ nama: string; nilai: number }>;
      meta: { total: number };
    };

    expect(res.status).toBe(200);
    expect(json.komponen.id).toBe(komponenId);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].nama).toBe("Pengulas Uji");
    expect(json.meta.total).toBe(1);
  });
});
