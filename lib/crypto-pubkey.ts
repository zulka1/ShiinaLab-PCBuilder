import crypto from "node:crypto";

/**
 * Modul Kriptografi Kunci Publik ShiinaLab — Tanda Tangan Digital Ed25519
 * Mengacu pada RFC 8032 (EdDSA) dan NIST FIPS 186-5 (DSS).
 *
 * Digunakan untuk menandatangani dan memverifikasi keaslian serta integritas
 * Manifest Rakitan PC (PC Build Quote) pada aplikasi ShiinaLab PC Builder.
 */

export const ALGORITMA_TANDA_TANGAN = "ed25519" as const;

export interface PasanganKunciEd25519 {
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  dibuatPada: string;
}

export interface ItemManifestRakitan {
  komponenId: number;
  nama: string;
  kategori: string;
  harga: number;
}

export interface ManifestRakitan {
  versi: "1.0";
  judul: string;
  pemilikId: string;
  mataUang: "IDR";
  totalHarga: number;
  items: ItemManifestRakitan[];
  dibuatPada: string;
}

export interface ManifestTertandatangani {
  algoritma: typeof ALGORITMA_TANDA_TANGAN;
  keyId: string;
  manifest: ManifestRakitan;
  tandaTanganBase64: string;
}

export class PubKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PubKeyError";
  }
}

/**
 * Membangkitkan pasangan kunci Ed25519 menggunakan CSPRNG bawaan Node.js crypto.
 * Kunci privat tidak pernah disimpan di dalam repository.
 */
export function bangkitkanPasanganKunciEd25519(keyId: string): PasanganKunciEd25519 {
  if (!keyId || typeof keyId !== "string" || keyId.trim().length < 3) {
    throw new PubKeyError("keyId wajib berupa string minimal 3 karakter.");
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  return {
    keyId: keyId.trim(),
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    dibuatPada: new Date().toISOString(),
  };
}

/**
 * Serialisasi JSON kanonis deterministik (kunci objek diurutkan rekursif)
 * agar representasi byte selalu identik saat penandatanganan maupun verifikasi.
 */
export function serialisasiKanonis(nilai: unknown): string {
  if (nilai === null || typeof nilai !== "object") {
    return JSON.stringify(nilai);
  }
  if (Array.isArray(nilai)) {
    return `[${nilai.map((item) => serialisasiKanonis(item)).join(",")}]`;
  }
  const obj = nilai as Record<string, unknown>;
  const kunciTerurut = Object.keys(obj).sort();
  const pasangan = kunciTerurut.map(
    (k) => `${JSON.stringify(k)}:${serialisasiKanonis(obj[k])}`
  );
  return `{${pasangan.join(",")}}`;
}

/**
 * Menandatangani ManifestRakitan menggunakan kunci privat Ed25519.
 */
export function tandatanganiManifest(
  manifest: ManifestRakitan,
  privateKeyPem: string,
  keyId: string
): ManifestTertandatangani {
  if (!manifest || !Array.isArray(manifest.items) || manifest.items.length === 0) {
    throw new PubKeyError("Manifest rakitan wajib memiliki minimal 1 item komponen.");
  }
  if (!privateKeyPem || !privateKeyPem.includes("PRIVATE KEY")) {
    throw new PubKeyError("Kunci privat Ed25519 (PEM) tidak valid.");
  }
  if (!keyId || keyId.trim().length === 0) {
    throw new PubKeyError("keyId wajib diisi.");
  }

  const pesanKanonis = Buffer.from(serialisasiKanonis(manifest), "utf-8");
  const keyObject = crypto.createPrivateKey(privateKeyPem);
  const signature = crypto.sign(null, pesanKanonis, keyObject);

  return {
    algoritma: ALGORITMA_TANDA_TANGAN,
    keyId: keyId.trim(),
    manifest,
    tandaTanganBase64: signature.toString("base64"),
  };
}

/**
 * Memverifikasi keaslian dan integritas ManifestTertandatangani menggunakan kunci publik Ed25519.
 * Bersifat fail-closed: segala kegagalan parsing, format, atau kecocokan mengembalikan false.
 */
export function verifikasiManifest(
  paket: ManifestTertandatangani,
  publicKeyPem: string
): boolean {
  try {
    if (
      !paket ||
      paket.algoritma !== ALGORITMA_TANDA_TANGAN ||
      !paket.manifest ||
      !paket.tandaTanganBase64 ||
      !publicKeyPem ||
      !publicKeyPem.includes("PUBLIC KEY")
    ) {
      return false;
    }

    const signatureBuffer = Buffer.from(paket.tandaTanganBase64, "base64");
    // Tanda tangan Ed25519 selalu tepat 64 byte (512 bit)
    if (signatureBuffer.length !== 64) {
      return false;
    }

    const pesanKanonis = Buffer.from(serialisasiKanonis(paket.manifest), "utf-8");
    const keyObject = crypto.createPublicKey(publicKeyPem);
    return crypto.verify(null, pesanKanonis, keyObject, signatureBuffer);
  } catch {
    return false;
  }
}


/**
 * Menghitung sidik jari (fingerprint) SHA-256 dari kunci publik SPKI PEM
 * agar klien/verifikator dapat memverifikasi keaslian kunci publik secara out-of-band.
 */
export function hitungSidikJariKunciPublik(publicKeyPem: string): string {
  const der = crypto
    .createPublicKey(publicKeyPem)
    .export({ type: "spki", format: "der" });
  const hash = crypto.createHash("sha256").update(der).digest("hex");
  return `sha256:${hash}`;
}
