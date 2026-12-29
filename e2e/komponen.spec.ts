import { expect, test } from "@playwright/test";

test.use({ storageState: "playwright/.auth/pengguna1.json" });

test("pengguna menambah komponen dan melihatnya di katalog", async ({ page }) => {
  const namaKomponen = "DeepCool Assassin IV Uji E2E";

  await page.goto("/shop/tambah");
  await page.getByLabel("Nama Komponen").fill(namaKomponen);
  await page.getByLabel("Kategori Komponen").selectOption("Cooler");
  await page.getByLabel("Harga Komponen (Rupiah)").fill("1450000");
  await page
    .getByLabel(/Deskripsi/)
    .fill("Pendingin udara dual-tower sintetis dari pengujian E2E Playwright.");
  await page.getByRole("button", { name: "Simpan Komponen" }).click();

  await expect(page).toHaveURL(/\/shop\/\d+/);
  await expect(page.getByRole("heading", { name: namaKomponen })).toBeVisible();

  await page.goto("/shop");
  await expect(page.getByRole("heading", { name: namaKomponen })).toBeVisible();
});
