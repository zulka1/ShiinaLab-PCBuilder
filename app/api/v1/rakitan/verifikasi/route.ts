import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { problemResponse, problemValidasi } from "@/lib/api-problem";
import { ambilKunciPenandatanganAktif } from "@/lib/crypto-key-store";
import { verifikasiManifest, type ManifestTertandatangani } from "@/lib/crypto-pubkey";

const skemaVerifikasi = z.strictObject({
  algoritma: z.literal("ed25519"),
  keyId: z.string().trim().min(3),
  tandaTanganBase64: z.string().min(16),
  publicKeyPem: z.string().optional(),
  manifest: z.strictObject({
    versi: z.literal("1.0"),
    judul: z.string().min(1),
    pemilikId: z.string().min(1),
    mataUang: z.literal("IDR"),
    totalHarga: z.number().int().nonnegative(),
    dibuatPada: z.string().min(1),
    items: z
      .array(
        z.strictObject({
          komponenId: z.number().int().positive(),
          nama: z.string().min(1),
          kategori: z.string().min(1),
          harga: z.number().int().nonnegative(),
        })
      )
      .min(1),
  }),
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
      instance: "/api/v1/rakitan/verifikasi",
    });
  }

  const parsed = skemaVerifikasi.safeParse(body);
  if (!parsed.success) {
    return problemValidasi(parsed.error, {
      instance: "/api/v1/rakitan/verifikasi",
    });
  }

  const kunciAktif = ambilKunciPenandatanganAktif();
  const kunciPublik = parsed.data.publicKeyPem ?? kunciAktif.publicKeyPem;

  // Fail-closed: jika memakai kunci server tetapi keyId tidak cocok, langsung tolak
  if (!parsed.data.publicKeyPem && parsed.data.keyId !== kunciAktif.keyId) {
    return NextResponse.json(
      {
        valid: false,
        keyId: parsed.data.keyId,
        alasan: "keyId tidak terdaftar pada kunci penandatangan aktif.",
      },
      { status: 200 }
    );
  }

  const paket: ManifestTertandatangani = {
    algoritma: parsed.data.algoritma,
    keyId: parsed.data.keyId,
    manifest: parsed.data.manifest,
    tandaTanganBase64: parsed.data.tandaTanganBase64,
  };

  const valid = verifikasiManifest(paket, kunciPublik);

  return NextResponse.json(
    {
      valid,
      keyId: paket.keyId,
      alasan: valid
        ? "Tanda tangan Ed25519 sah dan integritas manifest terverifikasi."
        : "Verifikasi gagal: manifest atau tanda tangan telah dimodifikasi atau kunci publik tidak cocok.",
    },
    { status: 200 }
  );
}
