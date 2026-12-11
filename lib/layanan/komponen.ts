import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

export async function daftarKomponenPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("komponen");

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
}
