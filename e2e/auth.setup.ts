import { expect, test as setup } from "@playwright/test";

const AKUN = [
  { nama: "pengguna1", tujuan: /\/account/ },
  { nama: "pengguna2", tujuan: /\/account/ },
  { nama: "admin", tujuan: /\/admin/ },
] as const;

for (const akun of AKUN) {
  setup(`masuk sebagai ${akun.nama}`, async ({ page }) => {
    await page.goto("/masuk");
    await page.getByLabel("Email Address").fill(`${akun.nama}@uji.local`);
    await page.getByLabel("Password").fill(process.env.SANDI_UJI!);
    await page.getByRole("button", { name: "Sign In", exact: true }).last().click();
    await expect(page).toHaveURL(akun.tujuan);
    await page.context().storageState({
      path: `playwright/.auth/${akun.nama}.json`,
    });
  });
}
