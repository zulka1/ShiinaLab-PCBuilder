import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { skemaQueryUlasan } from "@/lib/skema";
import {
  ambilQueryObject,
  bacaIdParam,
  problemQueryTidakValid,
  problemServer,
  problemTidakDitemukan,
} from "@/lib/api-problem";

type KonteksUlasan = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: KonteksUlasan) {
  const url = new URL(request.url);
  const instance = url.pathname + url.search;

  const { id: rawId } = await context.params;
  const hasilId = bacaIdParam(rawId, instance);
  if (!hasilId.ok) {
    return hasilId.response;
  }

  const hasilQuery = skemaQueryUlasan.safeParse(ambilQueryObject(url));
  if (!hasilQuery.success) {
    return problemQueryTidakValid(hasilQuery.error, instance);
  }

  const { halaman, batas, nilaiMin } = hasilQuery.data;
  const whereUlasan: Prisma.UlasanWhereInput =
    nilaiMin !== undefined ? { nilai: { gte: nilaiMin } } : {};

  try {
    const komponen = await prisma.komponen.findUnique({
      where: { id: hasilId.id },
      select: {
        id: true,
        nama: true,
        ulasan: {
          where: whereUlasan,
          select: {
            id: true,
            nama: true,
            nilai: true,
            komentar: true,
            dibuatPada: true,
            komponenId: true,
          },
          orderBy: { dibuatPada: "desc" },
          skip: (halaman - 1) * batas,
          take: batas,
        },
        _count: {
          select: {
            ulasan: {
              where: whereUlasan,
            },
          },
        },
      },
    });

    if (!komponen) {
      return problemTidakDitemukan(
        `Komponen dengan ID ${hasilId.id} tidak ditemukan.`,
        instance,
      );
    }

    const total = komponen._count.ulasan;
    const totalHalaman = total === 0 ? 0 : Math.ceil(total / batas);

    return NextResponse.json(
      {
        komponen: {
          id: komponen.id,
          nama: komponen.nama,
        },
        data: komponen.ulasan,
        meta: {
          halaman,
          batas,
          total,
          totalHalaman,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/v1/komponen/[id]/ulasan error:", error);
    return problemServer(
      "Gagal mengambil daftar ulasan komponen dari basis data.",
      instance,
    );
  }
}
