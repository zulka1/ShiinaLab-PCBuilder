import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  problemBelumMasuk,
  problemResponse,
  problemTidakDitemukan,
  problemValidasi,
} from "@/lib/api-problem";
import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { ambilRegistryKunci } from "@/lib/crypto-key-store";
import type { ManifestRakitan } from "@/lib/crypto-pubkey";

const skemaBuatTandaTangan = z.strictObject({
  judul: z.string().trim().min(3).max(120),
  komponenIds: z.array(z.number().int().positive()).min(1).max(20),
});

export async function POST(request: NextRequest) {
  const instance = "/api/v1/rakitan/tanda-tangan";

  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk(
      "Silakan masuk terlebih dahulu untuk menerbitkan kuotasi rakitan bertanda tangan.",
      instance,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemResponse({
      type: "https://shiinalab.local/problems/invalid-json",
      title: "JSON Tidak Valid",
      status: 400,
      detail: "Body permintaan harus berupa JSON yang valid.",
      instance,
    });
  }

  const parsed = skemaBuatTandaTangan.safeParse(body);
  if (!parsed.success) {
    return problemValidasi(parsed.error, { instance });
  }

  const idUnik = Array.from(new Set(parsed.data.komponenIds));
  const daftarDb = await prisma.komponen.findMany({
    where: { id: { in: idUnik } },
    select: {
      id: true,
      nama: true,
      kategori: true,
      harga: true,
    },
  });

  const petaKomponen = new Map(daftarDb.map((k) => [k.id, k]));
  const hilang = idUnik.filter((id) => !petaKomponen.has(id));
  if (hilang.length > 0) {
    return problemTidakDitemukan(
      `Komponen dengan ID [${hilang.join(", ")}] tidak ditemukan di basis data.`,
      instance,
    );
  }

  const items = parsed.data.komponenIds.map((id) => {
    const k = petaKomponen.get(id)!;
    return {
      komponenId: k.id,
      nama: k.nama,
      kategori: String(k.kategori),
      harga: k.harga,
    };
  });

  const totalHarga = items.reduce((acc, item) => acc + item.harga, 0);
  const manifest: ManifestRakitan = {
    versi: "1.0",
    judul: parsed.data.judul,
    pemilikId: pengguna.id,
    mataUang: "IDR",
    totalHarga,
    items,
    dibuatPada: new Date().toISOString(),
  };

  const registry = ambilRegistryKunci();
  const paket = registry.tandatanganiDenganAktif(manifest);
  const infoKunci = registry.ambilInfoKunciPublik(paket.keyId);

  return NextResponse.json(
    {
      data: paket,
      sidikJariKunciPublik: infoKunci?.sidikJariSha256 ?? null,
    },
    { status: 200 },
  );
}
