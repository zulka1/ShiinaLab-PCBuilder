import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  problemBelumMasuk,
  problemDilarang,
  problemResponse,
  problemValidasi,
} from "@/lib/api-problem";
import { ambilSesi } from "@/lib/dal";
import { ambilRegistryKunci } from "@/lib/crypto-key-store";
import { PubKeyError } from "@/lib/crypto-pubkey";

const skemaAksiKunci = z.discriminatedUnion("aksi", [
  z.strictObject({
    aksi: z.literal("rotasi"),
    keyId: z.string().trim().min(3).max(64),
  }),
  z.strictObject({
    aksi: z.literal("cabut"),
    keyId: z.string().trim().min(3).max(64),
    alasan: z.string().trim().min(3).max(200),
  }),
]);

export async function GET() {
  const instance = "/api/v1/rakitan/kunci";
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk("Autentikasi ADMIN diperlukan untuk melihat metadata kunci.", instance);
  }
  if (pengguna.peran !== "ADMIN") {
    return problemDilarang("Hanya ADMIN yang berhak melihat daftar kunci penandatanganan.", instance);
  }

  return NextResponse.json(
    { data: ambilRegistryKunci().daftarMetadataKunci() },
    { status: 200 },
  );
}

export async function POST(request: NextRequest) {
  const instance = "/api/v1/rakitan/kunci";
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return problemBelumMasuk("Autentikasi ADMIN diperlukan untuk mengelola kunci.", instance);
  }
  if (pengguna.peran !== "ADMIN") {
    return problemDilarang("Hanya ADMIN yang berhak melakukan rotasi atau pencabutan kunci.", instance);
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

  const parsed = skemaAksiKunci.safeParse(body);
  if (!parsed.success) {
    return problemValidasi(parsed.error, { instance });
  }

  const registry = ambilRegistryKunci();
  try {
    if (parsed.data.aksi === "rotasi") {
      const hasil = registry.rotasiKunci(parsed.data.keyId);
      const info = registry.ambilInfoKunciPublik(hasil.keyId);
      return NextResponse.json(
        {
          aksi: "rotasi",
          keyId: hasil.keyId,
          status: "ACTIVE",
          sidikJariKunciPublik: info?.sidikJariSha256 ?? null,
        },
        { status: 200 },
      );
    }

    registry.cabutKunci(parsed.data.keyId, parsed.data.alasan);
    return NextResponse.json(
      {
        aksi: "cabut",
        keyId: parsed.data.keyId,
        status: "REVOKED",
        alasan: parsed.data.alasan,
      },
      { status: 200 },
    );
  } catch (err) {
    const detail = err instanceof PubKeyError ? err.message : "Gagal memproses aksi kunci.";
    return problemResponse({
      type: "https://shiinalab.local/problems/key-management-error",
      title: "Operasi Kunci Ditolak",
      status: 409,
      detail,
      instance,
    });
  }
}
