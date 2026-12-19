import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { cakupanKomponen } from "@/lib/otorisasi";
import { skemaUbahKomponen } from "@/lib/skema";
import {
  bacaIdParam,
  bacaJsonBody,
  problemBelumMasuk,
  problemKonflik,
  problemServer,
  problemTidakDitemukan,
  problemValidasi,
} from "@/lib/api-problem";

type KonteksDetail = {
  params: Promise<{ id: string }>;
};

const kolomKomponenApi = {
  id: true,
  nama: true,
  kategori: true,
  harga: true,
  deskripsi: true,
  tersedia: true,
  gambar: true,
  dibuatPada: true,
} as const;

export async function GET(request: Request, context: KonteksDetail) {
  const url = new URL(request.url);
  const instance = url.pathname;

  const { id: rawId } = await context.params;
  const hasilId = bacaIdParam(rawId, instance);
  if (!hasilId.ok) {
    return hasilId.response;
  }

  try {
    const komponen = await prisma.komponen.findUnique({
      where: { id: hasilId.id },
      select: kolomKomponenApi,
    });

    if (!komponen) {
      return problemTidakDitemukan(
        `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
        instance,
      );
    }

    return NextResponse.json({ data: komponen }, { status: 200 });
  } catch (error) {
    console.error("GET /api/v1/komponen/[id] error:", error);
    return problemServer(
      "Gagal mengambil detail komponen dari basis data.",
      instance,
    );
  }
}

export async function PATCH(request: Request, context: KonteksDetail) {
  const url = new URL(request.url);
  const instance = url.pathname;

  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk(
      "Silakan masuk terlebih dahulu untuk mengubah komponen.",
      instance,
    );
  }

  const { id: rawId } = await context.params;
  const hasilId = bacaIdParam(rawId, instance);
  if (!hasilId.ok) {
    return hasilId.response;
  }

  const body = await bacaJsonBody(request, instance);
  if (!body.ok) {
    return body.response;
  }

  const hasil = skemaUbahKomponen.safeParse(body.data);
  if (!hasil.success) {
    return problemValidasi(hasil.error, { instance });
  }

  const cakupan = pengguna.peran === "ADMIN" ? {} : { pemilikId: pengguna.id };

  const dataUpdate: Prisma.KomponenUpdateInput = {};
  if (hasil.data.nama !== undefined) dataUpdate.nama = hasil.data.nama;
  if (hasil.data.kategori !== undefined) dataUpdate.kategori = hasil.data.kategori;
  if (hasil.data.harga !== undefined) dataUpdate.harga = hasil.data.harga;
  if (hasil.data.deskripsi !== undefined) dataUpdate.deskripsi = hasil.data.deskripsi;
  if (hasil.data.tersedia !== undefined) dataUpdate.tersedia = hasil.data.tersedia;
  if (hasil.data.gambar !== undefined) {
    dataUpdate.gambar = hasil.data.gambar?.trim() || null;
  }

  try {
    const hasilUpdate = await prisma.komponen.updateMany({
      where: { id: hasilId.id, ...cakupan },
      data: dataUpdate,
    });

    if (hasilUpdate.count === 0) {
      catatKejadian("akses_ditolak", {
        userId: pengguna.id,
        itemId: hasilId.id,
        rute: "PATCH /api/v1/komponen/[id]",
      });
      return problemTidakDitemukan(
        `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
        instance,
      );
    }

    const diperbarui = await prisma.komponen.findUnique({
      where: { id: hasilId.id },
      select: kolomKomponenApi,
    });

    revalidateTag("komponen", "max");

    return NextResponse.json({ data: diperbarui }, { status: 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return problemTidakDitemukan(
          `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
          instance,
        );
      }

      if (error.code === "P2002") {
        return problemKonflik(
          "Komponen dengan nama yang sama sudah terdaftar di katalog.",
          instance,
          [
            {
              field: "nama",
              message: "Nama komponen sudah digunakan",
              code: "unique_violation",
            },
          ],
        );
      }
    }

    console.error("PATCH /api/v1/komponen/[id] error:", error);
    return problemServer(
      "Gagal memperbarui data komponen di basis data.",
      instance,
    );
  }
}

export async function DELETE(request: Request, context: KonteksDetail) {
  const url = new URL(request.url);
  const instance = url.pathname;

  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk(
      "Silakan masuk terlebih dahulu untuk menghapus komponen.",
      instance,
    );
  }

  const { id: rawId } = await context.params;
  const hasilId = bacaIdParam(rawId, instance);
  if (!hasilId.ok) {
    return hasilId.response;
  }

  try {
    const cakupan = cakupanKomponen(pengguna);
    const komponen = await prisma.komponen.findFirst({
      where: { id: hasilId.id, ...cakupan },
      select: {
        id: true,
        _count: {
          select: { ulasan: true },
        },
      },
    });

    if (!komponen) {
      return problemTidakDitemukan(
        `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
        instance,
      );
    }

    if (komponen._count.ulasan > 0) {
      return problemKonflik(
        `Komponen dengan ID ${hasilId.id} tidak dapat dihapus karena masih memiliki ${komponen._count.ulasan} ulasan terkait (aturan onDelete: Restrict).`,
        instance,
      );
    }

    const terhapus = await prisma.komponen.deleteMany({
      where: { id: hasilId.id, ...cakupan },
    });

    if (terhapus.count === 0) {
      return problemTidakDitemukan(
        `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
        instance,
      );
    }

    revalidateTag("komponen", "max");

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return problemTidakDitemukan(
          `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
          instance,
        );
      }

      if (error.code === "P2003") {
        return problemKonflik(
          `Komponen dengan ID ${hasilId.id} tidak dapat dihapus karena masih direferensikan oleh ulasan terkait (aturan onDelete: Restrict).`,
          instance,
        );
      }
    }

    console.error("DELETE /api/v1/komponen/[id] error:", error);
    return problemServer(
      "Gagal menghapus komponen dari basis data.",
      instance,
    );
  }
}
