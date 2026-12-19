import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { problemResponse, problemValidasi } from "@/lib/api-problem";
import { ambilKunciPenandatanganAktif } from "@/lib/crypto-key-store";
import { tandatanganiManifest, type ManifestRakitan } from "@/lib/crypto-pubkey";

const skemaItemRakitan = z.strictObject({
  komponenId: z.number().int().positive(),
  nama: z.string().trim().min(2).max(120),
  kategori: z.string().trim().min(2).max(40),
  harga: z.number().int().nonnegative(),
});

const skemaBuatTandaTangan = z.strictObject({
  judul: z.string().trim().min(3).max(120),
  pemilikId: z.string().trim().min(1).max(80).default("tamu-sintetis"),
  items: z.array(skemaItemRakitan).min(1).max(20),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemResponse({
      type: "https://shiinalab.local/problems/invalid-json",
      title: "JSON Tidak Valid",
      status: 400,
      detail: "Body permintaan harus berupa JSON yang valid.",
      instance: "/api/v1/rakitan/tanda-tangan",
    });
  }

  const parsed = skemaBuatTandaTangan.safeParse(body);
  if (!parsed.success) {
    return problemValidasi(parsed.error, {
      instance: "/api/v1/rakitan/tanda-tangan",
    });
  }

  const totalHarga = parsed.data.items.reduce((acc, item) => acc + item.harga, 0);
  const manifest: ManifestRakitan = {
    versi: "1.0",
    judul: parsed.data.judul,
    pemilikId: parsed.data.pemilikId,
    mataUang: "IDR",
    totalHarga,
    items: parsed.data.items,
    dibuatPada: new Date().toISOString(),
  };

  const kunciAktif = ambilKunciPenandatanganAktif();
  const paket = tandatanganiManifest(
    manifest,
    kunciAktif.privateKeyPem,
    kunciAktif.keyId
  );

  return NextResponse.json(
    {
      data: paket,
      publicKeyPem: kunciAktif.publicKeyPem,
    },
    { status: 200 }
  );
}
