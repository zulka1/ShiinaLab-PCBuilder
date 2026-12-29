import { expect, test } from "@playwright/test";

test.describe("tanpa login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("halaman tambah komponen dialihkan ke /masuk", async ({ page }) => {
    await page.goto("/shop/tambah");
    await expect(page).toHaveURL(/\/masuk/);
  });

  test("POST /api/v1/komponen ditolak 401", async ({ page }) => {
    const namaUji = "Komponen Tanpa Sesi E2E";
    const res = await page.request.post("/api/v1/komponen", {
      data: {
        nama: namaUji,
        kategori: "Processor",
        harga: 3500000,
        deskripsi: "Seharusnya ditolak 401 karena permintaan tidak membawa sesi.",
      },
    });
    expect(res.status()).toBe(401);

    const daftarRes = await page.request.get(`/api/v1/komponen?q=${encodeURIComponent(namaUji)}`);
    expect(daftarRes.status()).toBe(200);
    const body = (await daftarRes.json()) as { data: Array<{ nama: string }> };
    expect(body.data.map((i) => i.nama)).not.toContain(namaUji);
  });
});

test.describe("sebagai pengguna1", () => {
  test.use({ storageState: "playwright/.auth/pengguna1.json" });

  test("peran salah: GET /api/v1/pengguna ditolak 403 tanpa email", async ({ page }) => {
    const res = await page.request.get("/api/v1/pengguna");
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain("@uji.local");
  });

  test("objek milik pengguna2: PATCH /api/v1/komponen/9002 menghasilkan 404 tanpa data", async ({
    page,
  }) => {
    const res = await page.request.patch("/api/v1/komponen/9002", {
      data: { nama: "Diubah Pengguna Lain" },
    });
    expect(res.status()).toBe(404);
    expect(await res.text()).not.toContain("RTX 5090 Rahasia Pengguna 2");
  });
});

test.describe("sebagai admin (kontrol positif)", () => {
  test.use({ storageState: "playwright/.auth/admin.json" });

  test("daftar pengguna dapat dibaca oleh admin", async ({ page }) => {
    const res = await page.request.get("/api/v1/pengguna");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { data: Array<{ email: string }> };
    expect(body.data.map((u) => u.email)).toContain("admin@uji.local");
  });
});
