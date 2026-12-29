import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Kategori } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { cakupanKomponen, type Pengguna } from "@/lib/otorisasi";

export async function daftarKomponenPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("komponen");

  try {
    const items = await prisma.komponen.findMany({
      select: {
        id: true,
        nama: true,
        kategori: true,
        harga: true,
        deskripsi: true,
        tersedia: true,
        gambar: true,
        dibuatPada: true,
        ulasan: {
          select: {
            nilai: true,
          },
        },
      },
      orderBy: { id: "asc" },
    });

    return {
      items,
      diambilPada: new Date().toISOString(),
    };
  } catch {
    return {
      items: [],
      diambilPada: new Date().toISOString(),
    };
  }
}

export async function cariKomponen(q: string) {
  const kataKunci = q.trim().slice(0, 50);
  return prisma.komponen.findMany({
    where: {
      tersedia: true,
      OR: [
        { nama: { contains: kataKunci, mode: "insensitive" } },
        { deskripsi: { contains: kataKunci, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      nama: true,
      kategori: true,
      harga: true,
      deskripsi: true,
      tersedia: true,
      gambar: true,
      dibuatPada: true,
    },
    orderBy: { dibuatPada: "desc" },
    take: 50,
  });
}

export async function daftarKomponenMilik(p: Pengguna) {
  return prisma.komponen.findMany({
    where: cakupanKomponen(p),
    orderBy: { dibuatPada: "desc" },
  });
}

export async function ambilKomponenMilik(p: Pengguna, id: number) {
  return prisma.komponen.findFirst({
    where: { id, ...cakupanKomponen(p) },
  });
}

export type DataBuatKomponen = {
  nama: string;
  kategori: Kategori;
  harga: number;
  deskripsi: string;
  tersedia?: boolean;
  gambar?: string | null;
};

export async function buatKomponenMilik(p: Pengguna, data: DataBuatKomponen) {
  return prisma.komponen.create({
    data: {
      nama: data.nama,
      kategori: data.kategori,
      harga: data.harga,
      deskripsi: data.deskripsi,
      tersedia: data.tersedia ?? true,
      gambar: data.gambar ?? null,
      pemilikId: p.id,
    },
  });
}

export async function hapusKomponenMilik(p: Pengguna, id: number): Promise<boolean> {
  const cakupan = cakupanKomponen(p);
  const target = await prisma.komponen.findFirst({
    where: { id, ...cakupan },
    select: { id: true },
  });

  if (!target) return false;

  const hasil = await prisma.$transaction(async (tx) => {
    await tx.ulasan.deleteMany({ where: { komponenId: id } });
    return tx.komponen.deleteMany({
      where: { id, ...cakupan },
    });
  });

  return hasil.count > 0;
}
