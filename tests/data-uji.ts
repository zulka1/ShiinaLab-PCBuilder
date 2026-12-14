import { prisma } from "@/lib/prisma";
import type { Pengguna } from "@/lib/otorisasi";

export const A: Pengguna = {
  id: "uji-pengguna-a",
  peran: "PENGGUNA",
  name: "Pengguna A",
  email: "a@contoh.test",
};

export const B: Pengguna = {
  id: "uji-pengguna-b",
  peran: "PENGGUNA",
  name: "Pengguna B",
  email: "b@contoh.test",
};

export const ADMIN: Pengguna = {
  id: "uji-admin",
  peran: "ADMIN",
  name: "Admin Utama",
  email: "admin@contoh.test",
};

export async function buatDataUji() {
  if (!process.env.DATABASE_URL?.includes("produk_test")) {
    throw new Error("buatDataUji hanya boleh berjalan pada basis data uji (produk_test).");
  }

  await prisma.ulasan.deleteMany();
  await prisma.komponen.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany({
    where: { email: { endsWith: "@contoh.test" } },
  });

  await prisma.user.createMany({
    data: [
      { id: A.id, name: A.name!, email: A.email!, role: A.peran },
      { id: B.id, name: B.name!, email: B.email!, role: B.peran },
      { id: ADMIN.id, name: ADMIN.name!, email: ADMIN.email!, role: ADMIN.peran },
    ],
  });

  const komponenMilikA = await prisma.komponen.create({
    data: {
      nama: "AMD Ryzen 7 9800X3D Uji Akses",
      kategori: "Processor",
      harga: 8250000,
      deskripsi: "Prosesor sintetis milik pengguna A untuk pengujian otorisasi & IDOR.",
      tersedia: true,
      gambar: null,
      pemilikId: A.id,
    },
  });

  return { komponenMilikA };
}
