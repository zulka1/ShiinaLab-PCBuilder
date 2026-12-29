import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  ambilKomponenMilik,
  buatKomponenMilik,
  cariKomponen,
  daftarKomponenMilik,
  hapusKomponenMilik,
} from "@/lib/layanan/komponen";
import type { Pengguna } from "@/lib/otorisasi";
import { bersihkanDb, buatAkunUji, buatKomponenUji } from "../fixture";

let a: Pengguna;
let b: Pengguna;

beforeEach(async () => {
  await bersihkanDb();
  const akunA = await buatAkunUji("pemilik-a");
  const akunB = await buatAkunUji("pemilik-b");
  a = { id: akunA.id, peran: "PENGGUNA", name: akunA.name, email: akunA.email };
  b = { id: akunB.id, peran: "PENGGUNA", name: akunB.name, email: akunB.email };
  await buatKomponenUji(a.id, "Ryzen 7 9800X3D A", "Processor");
});

describe("DAL komponen dengan basis data uji", () => {
  it("daftarKomponenMilik hanya mengembalikan komponen milik pemanggil", async () => {
    await buatKomponenUji(b.id, "RTX 5070 Ti B", "GraphicsCard");
    const hasil = await daftarKomponenMilik(a);
    expect(hasil.map((k) => k.nama)).toEqual(["Ryzen 7 9800X3D A"]);
  });

  it("komponen milik pengguna lain menghasilkan null", async () => {
    const milikB = await buatKomponenUji(b.id, "Komponen Rahasia B", "Memory");
    expect(await ambilKomponenMilik(a, milikB.id)).toBeNull();
  });

  it("menghapus komponen milik pengguna lain tidak menghapus apa pun", async () => {
    const milikB = await buatKomponenUji(b.id, "Jangan Dihapus B", "Storage");
    const terhapus = await hapusKomponenMilik(a, milikB.id);
    expect(terhapus).toBe(false);
    expect(await prisma.komponen.count({ where: { id: milikB.id } })).toBe(1);
  });

  it("buatKomponenMilik menetapkan pemilikId dari pengguna pemanggil", async () => {
    const baru = await buatKomponenMilik(a, {
      nama: "Noctua NH-D15 G2 Uji",
      kategori: "Cooler",
      harga: 2150000,
      deskripsi: "Pendingin udara dual-tower sintetis untuk uji buatKomponenMilik.",
    });
    expect(baru.pemilikId).toBe(a.id);
    expect((await ambilKomponenMilik(a, baru.id))?.nama).toBe("Noctua NH-D15 G2 Uji");
  });

  it("hapusKomponenMilik menghapus komponen milik sendiri beserta ulasannya", async () => {
    const milikA = await buatKomponenUji(a.id, "SSD Hapus A", "Storage");
    const terhapus = await hapusKomponenMilik(a, milikA.id);
    expect(terhapus).toBe(true);
    expect(await prisma.komponen.count({ where: { id: milikA.id } })).toBe(0);
  });

  it("cariKomponen menemukan komponen tersedia berdasarkan kata kunci", async () => {
    const hasil = await cariKomponen("Ryzen 7");
    expect(hasil.map((k) => k.nama)).toEqual(["Ryzen 7 9800X3D A"]);
  });
});
