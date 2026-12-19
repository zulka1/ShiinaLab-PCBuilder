import {
  bangkitkanPasanganKunciEd25519,
  PubKeyError,
  type PasanganKunciEd25519,
} from "./crypto-pubkey";

/**
 * Loader kunci penandatanganan Ed25519 dari environment variable.
 * - Production: fail-closed jika SIGNING_PRIVATE_KEY atau SIGNING_PUBLIC_KEY tidak disetel.
 * - Development / Test: membangkitkan pasangan kunci ephemeral di memori menggunakan CSPRNG
 *   (tidak pernah ada kunci privat hardcode di repository).
 */

let kunciEphemeral: PasanganKunciEd25519 | null = null;

export function ambilKunciPenandatanganAktif(): PasanganKunciEd25519 {
  const envPrivate = process.env.SIGNING_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const envPublic = process.env.SIGNING_PUBLIC_KEY?.replace(/\\n/g, "\n");
  const envKeyId = process.env.SIGNING_KEY_ID || "shiina-sign-2026-v1";

  if (envPrivate && envPublic) {
    return {
      keyId: envKeyId,
      privateKeyPem: envPrivate,
      publicKeyPem: envPublic,
      dibuatPada: new Date().toISOString(),
    };
  }

  if (process.env.NODE_ENV === "production") {
    throw new PubKeyError(
      "SIGNING_PRIVATE_KEY dan SIGNING_PUBLIC_KEY wajib dikonfigurasi di environment production."
    );
  }

  if (!kunciEphemeral) {
    kunciEphemeral = bangkitkanPasanganKunciEd25519(envKeyId);
  }
  return kunciEphemeral;
}

export function resetKunciEphemeralUntukUji(): void {
  kunciEphemeral = null;
}
