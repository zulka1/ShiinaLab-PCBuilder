import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { cariKomponen } from "@/lib/layanan/komponen";
import {
  skemaBuatKomponen,
  skemaQueryKomponen,
  type UrutanKomponenApi,
} from "@/lib/skema";
import {
  ambilQueryObject,
  bacaJsonBody,
  problemBelumMasuk,
  problemDilarang,
  problemKonflik,
  problemQueryTidakValid,
  problemServer,
  problemValidasi,
} from "@/lib/api-problem";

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

function bangunOrderBy(
  urutkan: UrutanKomponenApi,
): Prisma.KomponenOrderByWithRelationInput {
  switch (urutkan) {
    case "dibuatPada_asc":
      return { dibuatPada: "asc" };
    case "harga_asc":
      return { harga: "asc" };
    case "harga_desc":
      return { harga: "desc" };
    case "nama_asc":
      return { nama: "asc" };
    case "nama_desc":
      return { nama: "desc" };
    case "dibuatPada_desc":
    default:
      return { dibuatPada: "desc" };
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const instance = url.pathname + url.search;

  const hasilQuery = skemaQueryKomponen.safeParse(ambilQueryObject(url));
  if (!hasilQuery.success) {
    return problemQueryTidakValid(hasilQuery.error, instance);
  }

  const { halaman, batas, kategori, tersedia, q, hargaMin, hargaMax, urutkan } =
    hasilQuery.data;

  const where: Prisma.KomponenWhereInput = {};

  if (kategori !== undefined) {
    where.kategori = kategori;
  }

  if (tersedia !== undefined) {
    where.tersedia = tersedia;
  }

  if (q !== undefined && q.length > 0) {
    try {
      const hasilCari = await cariKomponen(q);
      return NextResponse.json(
        {
          data: hasilCari,
          meta: {
            halaman: 1,
            batas: 50,
            total: hasilCari.length,
            totalHalaman: hasilCari.length === 0 ? 0 : 1,
          },
        },
        { status: 200 },
      );
    } catch (error) {
      console.error("GET /api/v1/komponen?q= error:", error);
      return problemServer("Gagal mencari komponen dari basis data.", instance);
    }
  }

  if (hargaMin !== undefined || hargaMax !== undefined) {
    where.harga = {
      ...(hargaMin !== undefined ? { gte: hargaMin } : {}),
      ...(hargaMax !== undefined ? { lte: hargaMax } : {}),
    };
  }

  try {
    const [data, total] = await prisma.$transaction([
      prisma.komponen.findMany({
        where,
        select: kolomKomponenApi,
        orderBy: bangunOrderBy(urutkan),
        skip: (halaman - 1) * batas,
        take: batas,
      }),
      prisma.komponen.count({ where }),
    ]);

    const totalHalaman = total === 0 ? 0 : Math.ceil(total / batas);

    return NextResponse.json(
      {
        data,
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
    console.error("GET /api/v1/komponen error:", error);
    return problemServer(
      "Gagal mengambil daftar komponen dari basis data.",
      instance,
    );
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const instance = url.pathname;

  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk(
      "Silakan masuk terlebih dahulu untuk menambahkan komponen.",
      instance,
    );
  }

  if (!boleh(pengguna, "komponen:buat")) {
    return problemDilarang(
      "Peran Anda tidak memiliki izin untuk menambahkan komponen.",
      instance,
    );
  }

  const body = await bacaJsonBody(request, instance);
  if (!body.ok) {
    return body.response;
  }

  const hasil = skemaBuatKomponen.safeParse(body.data);
  if (!hasil.success) {
    return problemValidasi(hasil.error, { instance });
  }

  const gambar = hasil.data.gambar?.trim() || null;

  try {
    const dibuat = await prisma.komponen.create({
      data: {
        nama: hasil.data.nama,
        kategori: hasil.data.kategori,
        harga: hasil.data.harga,
        deskripsi: hasil.data.deskripsi,
        tersedia: hasil.data.tersedia,
        gambar,
        pemilikId: pengguna.id,
      },
      select: kolomKomponenApi,
    });

    revalidateTag("komponen", "max");

    return NextResponse.json(
      { data: dibuat },
      {
        status: 201,
        headers: {
          Location: `/api/v1/komponen/${dibuat.id}`,
        },
      },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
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

    console.error("POST /api/v1/komponen error:", error);
    return problemServer(
      "Gagal menyimpan komponen baru ke basis data.",
      instance,
    );
  }
}
