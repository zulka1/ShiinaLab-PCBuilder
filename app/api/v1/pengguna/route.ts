import { NextResponse } from "next/server";
import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { problemBelumMasuk, problemDilarang } from "@/lib/api-problem";

export async function GET(request: Request) {
  const instance = new URL(request.url).pathname;

  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk(
      "Silakan masuk terlebih dahulu untuk mengakses daftar pengguna.",
      instance,
    );
  }

  if (!boleh(pengguna, "pengguna:lihat")) {
    return problemDilarang(
      "Hanya ADMIN yang berhak melihat daftar pengguna.",
      instance,
    );
  }

  const daftar = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ data: daftar }, { status: 200 });
}
