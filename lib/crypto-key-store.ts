import { PengelolaKunciEd25519 } from "./crypto-key-manager";
import { PubKeyError } from "./crypto-pubkey";

/**
 * Singleton Registry Pengelola Kunci Ed25519 untuk Route Handlers ShiinaLab.
 * - Production: wajib memuat SIGNING_PRIVATE_KEY & SIGNING_PUBLIC_KEY dari environment (fail-closed).
 * - Development / Test: melakukan bootstrap kunci ephemeral via CSPRNG melalui PengelolaKunciEd25519.
 * - Seluruh verifikasi di /api/v1/rakitan/verifikasi merujuk langsung ke registry server ini
 *   (tidak pernah menerima publicKeyPem dari input klien).
 */

let registrySingleton: PengelolaKunciEd25519 | null = null;

export function ambilRegistryKunci(): PengelolaKunciEd25519 {
  if (registrySingleton) {
    return registrySingleton;
  }

  const registry = new PengelolaKunciEd25519();
  const envPrivate = process.env.SIGNING_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const envPublic = process.env.SIGNING_PUBLIC_KEY?.replace(/\\n/g, "\n");
  const envKeyId = process.env.SIGNING_KEY_ID || "shiina-sign-2026-v1";

  if (envPrivate && envPublic) {
    registry.muatKunciEksternal(envKeyId, envPublic, envPrivate);
  } else if (process.env.NODE_ENV === "production") {
    throw new PubKeyError(
      "SIGNING_PRIVATE_KEY dan SIGNING_PUBLIC_KEY wajib dikonfigurasi di environment production."
    );
  } else {
    registry.rotasiKunci(envKeyId);
  }

  registrySingleton = registry;
  return registrySingleton;
}

export function resetRegistryKunciUntukUji(): void {
  registrySingleton = null;
}
