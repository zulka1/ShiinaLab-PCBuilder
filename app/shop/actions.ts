"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { skemaKomponen } from "@/lib/skema";
import { ambilSesi } from "@/lib/dal";
import { boleh, cakupanKomponen } from "@/lib/otorisasi";
import { buatKomponenMilik, hapusKomponenMilik } from "@/lib/layanan/komponen";
import { inferProductAttributes } from "@/app/data/mock-products";
import type { StatusForm } from "@/lib/status-form";

export async function simpanKomponen(
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { pesan: "Sesi berakhir. Silakan masuk kembali." };
  }
  if (!boleh(pengguna, "komponen:buat")) {
    return { pesan: "Anda tidak memiliki izin untuk menambah komponen." };
  }

  const mentah = Object.fromEntries(formData);
  const nilai = {
    nama: String(mentah.nama ?? ""),
    kategori: String(mentah.kategori ?? ""),
    harga: String(mentah.harga ?? ""),
    deskripsi: String(mentah.deskripsi ?? ""),
    gambar: String(mentah.gambar ?? ""),
  };

  const tersediaRaw = formData.get("tersedia");
  const tersedia =
    tersediaRaw === "on" || tersediaRaw === "true" || tersediaRaw === "1";

  const gambarMentah = formData.get("gambar");
  const hasil = skemaKomponen.safeParse({
    nama: formData.get("nama") ?? "",
    kategori: formData.get("kategori") ?? "",
    harga: formData.get("harga") ?? "",
    deskripsi: formData.get("deskripsi") ?? "",
    tersedia,
    ...(gambarMentah !== null ? { gambar: String(gambarMentah) } : {}),
  });

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian formulir.",
      nilai,
    };
  }

  const gambarInput = hasil.data.gambar?.trim() || null;
  const inferred = inferProductAttributes(
    hasil.data.nama,
    hasil.data.kategori,
    gambarInput,
  );

  let itemBaru: { id: number };
  try {
    itemBaru = await buatKomponenMilik(pengguna, {
      nama: hasil.data.nama,
      kategori: hasil.data.kategori,
      harga: hasil.data.harga,
      deskripsi: hasil.data.deskripsi,
      tersedia: hasil.data.tersedia,
      gambar: gambarInput || inferred.image,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return {
        galat: { nama: ["Nama komponen sudah terdaftar di katalog"] },
        pesan: "Komponen dengan nama yang sama sudah ada.",
        nilai,
      };
    }
    console.error("simpanKomponen error:", e);
    return {
      pesan: "Gagal menyimpan ke basis data. Coba beberapa saat lagi.",
      nilai,
    };
  }

  revalidatePath("/shop");
  revalidatePath("/admin");
  redirect(`/shop/${itemBaru.id}`);
}

export async function ubahKomponen(
  id: number,
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  const tersediaRaw = formData.get("tersedia");
  const tersedia =
    tersediaRaw === "on" || tersediaRaw === "true" || tersediaRaw === "1";

  const hasil = skemaKomponen.safeParse({
    nama: formData.get("nama") ?? "",
    kategori: formData.get("kategori") ?? "",
    harga: formData.get("harga") ?? "",
    deskripsi: formData.get("deskripsi") ?? "",
    tersedia,
  });

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian formulir.",
    };
  }

  const target = await prisma.komponen.findFirst({
    where: { id, ...cakupanKomponen(pengguna) },
    select: { id: true },
  });
  if (!target) {
    return { pesan: "Item tidak ditemukan." };
  }

  await prisma.komponen.update({
    where: { id },
    data: {
      nama: hasil.data.nama,
      kategori: hasil.data.kategori,
      harga: hasil.data.harga,
      deskripsi: hasil.data.deskripsi,
      tersedia: hasil.data.tersedia,
    },
  });

  revalidatePath("/shop");
  revalidatePath(`/shop/${id}`);
  return { pesan: "Perubahan disimpan." };
}

export async function hapusKomponen(id: number) {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    redirect("/masuk");
  }

  const terhapus = await hapusKomponenMilik(pengguna, id);
  if (!terhapus) {
    redirect("/shop");
  }

  revalidatePath("/shop");
  revalidatePath("/admin");
  redirect("/shop");
}
