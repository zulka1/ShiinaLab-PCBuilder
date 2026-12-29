import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Kategori } from "@/generated/prisma/client";
import type { Peran } from "@/lib/otorisasi";

function pastikanDbUji() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("_uji")) {
    throw new Error("Operasi fixture ditolak: DATABASE_URL tidak memuat '_uji'.");
  }
}

export async function bersihkanDb() {
  pastikanDbUji();
  await prisma.ulasan.deleteMany();
  await prisma.komponen.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
}

export async function buatAkunUji(nama: string, peran: Peran = "PENGGUNA") {
  pastikanDbUji();
  const email = `${nama}@uji.local`;
  const password = process.env.SANDI_UJI ?? "SandiUjiLokal#2026";

  const hasil = await auth.api.signUpEmail({
    body: {
      name: nama,
      email,
      password,
    },
  });

  if (peran !== "PENGGUNA") {
    return prisma.user.update({
      where: { id: hasil.user.id },
      data: { role: peran },
    });
  }

  return prisma.user.findUniqueOrThrow({
    where: { id: hasil.user.id },
  });
}

export async function buatKomponenUji(
  pemilikId: string,
  nama: string,
  kategori: Kategori = "Processor",
  id?: number,
) {
  pastikanDbUji();
  return prisma.komponen.create({
    data: {
      ...(id !== undefined ? { id } : {}),
      nama,
      kategori,
      harga: 5250000,
      deskripsi: "Data sintetis untuk pengujian otomatis Modul 12.",
      tersedia: true,
      gambar: null,
      pemilikId,
    },
  });
}
