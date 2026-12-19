import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { problemResponse, problemValidasi } from "@/lib/api-problem";
import { ambilRegistryKunci } from "@/lib/crypto-key-store";
import type { ManifestTertandatangani } from "@/lib/crypto-pubkey";

/**
 * Skema verifikasi ketat (z.strictObject):
 * Sengaja TIDAK menerima `publicKeyPem` dari klien agar penyerang tidak dapat
 * memalsukan tanda tangan menggunakan pasangan kunci sendiri.
 * Kunci publik selalu diambil dari registry server (PengelolaKunciEd25519) berdasarkan `keyId`.
 */
const skemaVerifikasi = z.strictObject({
  algoritma: z.literal("ed25519"),
  keyId: z.string().trim().min(3),
  tandaTanganBase64: z.string().min(16),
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
        }),
      )
      .min(1),
  }),
});

export async function POST(request: NextRequest) {
  const instance = "/api/v1/rakitan/verifikasi";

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

  const parsed = skemaVerifikasi.safeParse(body);
  if (!parsed.success) {
    return problemValidasi(parsed.error, { instance });
  }

  const paket: ManifestTertandatangani = {
    algoritma: parsed.data.algoritma,
    keyId: parsed.data.keyId,
    manifest: parsed.data.manifest,
    tandaTanganBase64: parsed.data.tandaTanganBase64,
  };

  const registry = ambilRegistryKunci();
  const hasil = registry.verifikasiDenganRegistry(paket);
  const infoKunci = registry.ambilInfoKunciPublik(paket.keyId);

  return NextResponse.json(
    {
      valid: hasil.valid,
      keyId: hasil.keyId,
      statusKunci: hasil.statusKunci,
      sidikJariKunciPublik: infoKunci?.sidikJariSha256 ?? null,
      alasan: hasil.alasan,
    },
    { status: 200 },
  );
}
