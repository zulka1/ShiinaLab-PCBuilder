import {
  bangkitkanPasanganKunciEd25519,
  hitungSidikJariKunciPublik,
  tandatanganiManifest,
  verifikasiManifest,
  PubKeyError,
  type ManifestRakitan,
  type ManifestTertandatangani,
} from "./crypto-pubkey";

/**
 * Pengelola Siklus Hidup Kunci Ed25519 (Key Lifecycle Manager)
 * Mengacu pada NIST SP 800-57 Part 1 Rev. 5 & OWASP Key Management Cheat Sheet.
 *
 * Siklus hidup: ACTIVE -> VERIFY_ONLY (saat rotasi) -> REVOKED / DESTROYED.
 */

export type StatusKunci = "ACTIVE" | "VERIFY_ONLY" | "REVOKED" | "DESTROYED";

export interface EntriKunci {
  keyId: string;
  status: StatusKunci;
  publicKeyPem: string | null;
  privateKeyBuffer: Buffer | null;
  dibuatPada: string;
  diubahPada: string;
  alasanPencabutan?: string;
}

export interface HasilVerifikasiRegistry {
  valid: boolean;
  keyId: string;
  statusKunci: StatusKunci | "UNKNOWN";
  alasan: string;
}

export class PengelolaKunciEd25519 {
  private readonly registry = new Map<string, EntriKunci>();
  private activeKeyId: string | null = null;

  /**
   * 1. Pembangkitan & Rotasi Kunci:
   *    Membangkitkan kunci baru berstatus ACTIVE.
   *    Kunci ACTIVE sebelumnya otomatis diturunkan ke VERIFY_ONLY agar manifest lama tetap dapat diverifikasi.
   */
  public rotasiKunci(keyIdBaru: string): { keyId: string; publicKeyPem: string } {
    if (this.registry.has(keyIdBaru)) {
      throw new PubKeyError(`keyId '${keyIdBaru}' sudah pernah digunakan dan tidak boleh dipakai ulang.`);
    }

    const sekarang = new Date().toISOString();

    if (this.activeKeyId) {
      const kunciLama = this.registry.get(this.activeKeyId);
      if (kunciLama && kunciLama.status === "ACTIVE") {
        // Hapus salinan kunci privat dari memori karena tidak lagi dipakai menandatangani
        if (kunciLama.privateKeyBuffer) {
          kunciLama.privateKeyBuffer.fill(0);
          kunciLama.privateKeyBuffer = null;
        }
        kunciLama.status = "VERIFY_ONLY";
        kunciLama.diubahPada = sekarang;
      }
    }

    const pasangan = bangkitkanPasanganKunciEd25519(keyIdBaru);
    const entri: EntriKunci = {
      keyId: pasangan.keyId,
      status: "ACTIVE",
      publicKeyPem: pasangan.publicKeyPem,
      privateKeyBuffer: Buffer.from(pasangan.privateKeyPem, "utf-8"),
      dibuatPada: sekarang,
      diubahPada: sekarang,
    };

    this.registry.set(entri.keyId, entri);
    this.activeKeyId = entri.keyId;

    return { keyId: entri.keyId, publicKeyPem: pasangan.publicKeyPem };
  }

  /**
   * 2. Pencabutan Kunci (Revocation):
   *    Menandai kunci sebagai REVOKED, menimpa buffer privat dengan nol,
   *    dan menolak seluruh verifikasi yang memakai kunci tersebut (fail-closed).
   */
  public cabutKunci(keyId: string, alasan: string): void {
    const entri = this.registry.get(keyId);
    if (!entri) {
      throw new PubKeyError(`keyId '${keyId}' tidak ditemukan.`);
    }
    if (entri.privateKeyBuffer) {
      entri.privateKeyBuffer.fill(0);
      entri.privateKeyBuffer = null;
    }
    entri.status = "REVOKED";
    entri.alasanPencabutan = alasan;
    entri.diubahPada = new Date().toISOString();

    if (this.activeKeyId === keyId) {
      this.activeKeyId = null;
    }
  }

  /**
   * 3. Pemusnahan Kunci (Destruction):
   *    Menghapus seluruh material kunci (privat & publik) dan menimpa buffer memori dengan nol.
   */
  public musnahkanKunci(keyId: string): void {
    const entri = this.registry.get(keyId);
    if (!entri) {
      throw new PubKeyError(`keyId '${keyId}' tidak ditemukan.`);
    }
    if (entri.privateKeyBuffer) {
      entri.privateKeyBuffer.fill(0);
      entri.privateKeyBuffer = null;
    }
    entri.publicKeyPem = null;
    entri.status = "DESTROYED";
    entri.diubahPada = new Date().toISOString();

    if (this.activeKeyId === keyId) {
      this.activeKeyId = null;
    }
  }

  public muatKunciEksternal(
    keyId: string,
    publicKeyPem: string,
    privateKeyPem: string
  ): { keyId: string; publicKeyPem: string; sidikJariSha256: string } {
    if (this.registry.has(keyId)) {
      throw new PubKeyError(`keyId '${keyId}' sudah terdaftar.`);
    }
    const sekarang = new Date().toISOString();
    const entri: EntriKunci = {
      keyId,
      status: "ACTIVE",
      publicKeyPem,
      privateKeyBuffer: Buffer.from(privateKeyPem, "utf-8"),
      dibuatPada: sekarang,
      diubahPada: sekarang,
    };
    this.registry.set(keyId, entri);
    this.activeKeyId = keyId;
    return {
      keyId,
      publicKeyPem,
      sidikJariSha256: hitungSidikJariKunciPublik(publicKeyPem),
    };
  }

  public ambilInfoKunciPublik(keyId?: string): {
    keyId: string;
    status: StatusKunci;
    publicKeyPem: string;
    sidikJariSha256: string;
  } | null {
    const targetId = keyId ?? this.activeKeyId;
    if (!targetId) return null;
    const entri = this.registry.get(targetId);
    if (!entri || !entri.publicKeyPem) return null;
    return {
      keyId: entri.keyId,
      status: entri.status,
      publicKeyPem: entri.publicKeyPem,
      sidikJariSha256: hitungSidikJariKunciPublik(entri.publicKeyPem),
    };
  }

  public daftarMetadataKunci(): Array<{
    keyId: string;
    status: StatusKunci;
    sidikJariSha256: string | null;
    dibuatPada: string;
    diubahPada: string;
    alasanPencabutan?: string;
  }> {
    return Array.from(this.registry.values()).map((e) => ({
      keyId: e.keyId,
      status: e.status,
      sidikJariSha256: e.publicKeyPem ? hitungSidikJariKunciPublik(e.publicKeyPem) : null,
      dibuatPada: e.dibuatPada,
      diubahPada: e.diubahPada,
      ...(e.alasanPencabutan ? { alasanPencabutan: e.alasanPencabutan } : {}),
    }));
  }

  public tandatanganiDenganAktif(manifest: ManifestRakitan): ManifestTertandatangani {
    if (!this.activeKeyId) {
      throw new PubKeyError("Tidak ada kunci ACTIVE untuk menandatangani manifest (fail-closed).");
    }
    const entri = this.registry.get(this.activeKeyId);
    if (!entri || entri.status !== "ACTIVE" || !entri.privateKeyBuffer) {
      throw new PubKeyError("Kunci aktif tidak valid atau telah dicabut/dimusnahkan.");
    }
    return tandatanganiManifest(
      manifest,
      entri.privateKeyBuffer.toString("utf-8"),
      entri.keyId
    );
  }

  public verifikasiDenganRegistry(paket: ManifestTertandatangani): HasilVerifikasiRegistry {
    const entri = this.registry.get(paket.keyId);
    if (!entri) {
      return {
        valid: false,
        keyId: paket.keyId,
        statusKunci: "UNKNOWN",
        alasan: "keyId tidak dikenali oleh registry (fail-closed).",
      };
    }

    if (entri.status === "REVOKED") {
      return {
        valid: false,
        keyId: paket.keyId,
        statusKunci: "REVOKED",
        alasan: `Kunci telah dicabut: ${entri.alasanPencabutan ?? "insiden keamanan"}.`,
      };
    }

    if (entri.status === "DESTROYED" || !entri.publicKeyPem) {
      return {
        valid: false,
        keyId: paket.keyId,
        statusKunci: "DESTROYED",
        alasan: "Material kunci telah dimusnahkan.",
      };
    }

    const valid = verifikasiManifest(paket, entri.publicKeyPem);
    return {
      valid,
      keyId: paket.keyId,
      statusKunci: entri.status,
      alasan: valid
        ? `Tanda tangan sah menggunakan kunci berstatus ${entri.status}.`
        : "Tanda tangan tidak cocok atau manifest telah dimodifikasi.",
    };
  }
}
