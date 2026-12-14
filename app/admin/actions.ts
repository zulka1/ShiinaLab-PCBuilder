"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { skemaIdPositif, skemaKomponen } from "@/lib/skema";
import { ambilSesi } from "@/lib/dal";
import { boleh, cakupanKomponen } from "@/lib/otorisasi";
import { buatKomponenMilik, hapusKomponenMilik } from "@/lib/layanan/komponen";
import { inferProductAttributes } from "@/app/data/mock-products";
import type { StatusForm } from "@/lib/status-form";

const SkemaHapusItem = z.object({
  id: skemaIdPositif,
});

export async function buatItem(
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { pesan: "Sesi berakhir. Silakan masuk kembali." };
  }
  if (!boleh(pengguna, "komponen:buat")) {
    return { pesan: "Anda tidak memiliki izin untuk menambahkan komponen." };
  }

  const mentah = Object.fromEntries(formData);
  const tersediaRaw = formData.get("tersedia");
  const tersedia =
    tersediaRaw === "on" || tersediaRaw === "true" || tersediaRaw === null;

  const hasil = skemaKomponen.safeParse({
    ...mentah,
    tersedia,
  });

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian formulir komponen.",
    };
  }

  const gambarInput = hasil.data.gambar?.trim() || null;
  const inferred = inferProductAttributes(
    hasil.data.nama,
    hasil.data.kategori,
    gambarInput,
  );

  try {
    await buatKomponenMilik(pengguna, {
      nama: hasil.data.nama,
      kategori: hasil.data.kategori,
      harga: hasil.data.harga,
      deskripsi: hasil.data.deskripsi,
      tersedia: hasil.data.tersedia,
      gambar: gambarInput || inferred.image,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { pesan: "Nama komponen sudah terdaftar di katalog." };
    }
    return { pesan: "Gagal menyimpan komponen ke PostgreSQL." };
  }

  revalidatePath("/shop");
  revalidatePath("/admin");
  return { pesan: "Komponen berhasil ditambahkan." };
}

export async function hapusItem(
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  const hasil = SkemaHapusItem.safeParse({ id: formData.get("id") });
  if (!hasil.success) {
    return { pesan: "ID komponen tidak valid." };
  }

  const terhapus = await hapusKomponenMilik(pengguna, hasil.data.id);
  if (!terhapus) {
    return { pesan: "Item tidak ditemukan." };
  }

  revalidatePath("/shop");
  revalidatePath("/admin");
  return { pesan: "Item berhasil dihapus." };
}

export async function tambahKomponenAdmin(formData: FormData) {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { error: "Silakan masuk terlebih dahulu." };
  }
  if (!boleh(pengguna, "komponen:buat")) {
    return { error: "Akses ditolak. Anda tidak memiliki izin menambah komponen." };
  }

  const mentah = Object.fromEntries(formData);
  const tersediaRaw = formData.get("tersedia");
  const tersedia =
    tersediaRaw === "on" || tersediaRaw === "true" || tersediaRaw === null;

  const hasil = skemaKomponen.safeParse({
    ...mentah,
    tersedia,
  });

  if (!hasil.success) {
    const flat = z.flattenError(hasil.error).fieldErrors;
    const firstMsg = Object.values(flat).flat().find(Boolean);
    return { error: firstMsg || "Periksa kembali isian formulir komponen." };
  }

  const gambarInput = hasil.data.gambar?.trim() || null;
  const inferred = inferProductAttributes(
    hasil.data.nama,
    hasil.data.kategori,
    gambarInput,
  );

  try {
    const item = await buatKomponenMilik(pengguna, {
      nama: hasil.data.nama,
      kategori: hasil.data.kategori,
      harga: hasil.data.harga,
      deskripsi: hasil.data.deskripsi,
      tersedia: hasil.data.tersedia,
      gambar: gambarInput || inferred.image,
    });
    revalidatePath("/shop");
    revalidatePath("/admin");
    return { item };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "Nama komponen sudah terdaftar di katalog." };
    }
    return { error: "Gagal menyimpan komponen ke PostgreSQL." };
  }
}

export async function editKomponenAdmin(
  formData: FormData,
): Promise<{ item?: unknown; error?: string }> {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return { error: "Silakan masuk terlebih dahulu." };
  }

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return { error: "ID komponen tidak valid." };
  }

  const mentah = Object.fromEntries(formData);
  const hasil = skemaKomponen.safeParse(mentah);

  if (!hasil.success) {
    const flat = z.flattenError(hasil.error).fieldErrors;
    const firstMsg = Object.values(flat).flat().find(Boolean);
    return { error: firstMsg || "Periksa kembali isian formulir komponen." };
  }

  const target = await prisma.komponen.findFirst({
    where: { id, ...cakupanKomponen(pengguna) },
    select: { id: true },
  });
  if (!target) {
    return { error: "Item tidak ditemukan." };
  }

  const gambarInput = hasil.data.gambar?.trim() || null;
  const inferred = inferProductAttributes(
    hasil.data.nama,
    hasil.data.kategori,
    gambarInput,
  );

  try {
    const item = await prisma.komponen.update({
      where: { id },
      data: {
        nama: hasil.data.nama,
        kategori: hasil.data.kategori,
        harga: hasil.data.harga,
        deskripsi: hasil.data.deskripsi,
        tersedia: hasil.data.tersedia,
        gambar: gambarInput || inferred.image,
      },
    });

    revalidatePath("/shop");
    revalidatePath(`/shop/${id}`);
    revalidatePath("/admin");
    return { item };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { error: "Nama komponen sudah digunakan oleh komponen lain." };
    }
    return { error: "Gagal memperbarui data komponen di PostgreSQL." };
  }
}

export async function toggleStokKomponen(
  id: number,
  nextStatus: boolean,
): Promise<{ success?: boolean; error?: string }> {
  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return { error: "Silakan masuk terlebih dahulu." };
    }

    const hasil = await prisma.komponen.updateMany({
      where: { id, ...cakupanKomponen(pengguna) },
      data: { tersedia: nextStatus },
    });

    if (hasil.count === 0) {
      return { error: "Item tidak ditemukan." };
    }

    revalidatePath("/shop");
    revalidatePath(`/shop/${id}`);
    revalidatePath("/admin");
    return { success: true };
  } catch {
    return { error: "Gagal memperbarui status stok komponen di basis data." };
  }
}

export async function hapusKomponenAdmin(
  id: number,
): Promise<{ success?: boolean; error?: string }> {
  try {
    const pengguna = await ambilSesi();
    if (!pengguna) {
      return { error: "Silakan masuk terlebih dahulu." };
    }

    const terhapus = await hapusKomponenMilik(pengguna, id);
    if (!terhapus) {
      return { error: "Item tidak ditemukan." };
    }

    revalidatePath("/shop");
    revalidatePath("/admin");
    return { success: true };
  } catch (e) {
    console.error("Gagal menghapus:", e);
    return { error: "Gagal menghapus komponen dari basis data." };
  }
}
