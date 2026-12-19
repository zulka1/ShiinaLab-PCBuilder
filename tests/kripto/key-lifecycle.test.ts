import { describe, expect, it } from "vitest";
import { PengelolaKunciEd25519 } from "@/lib/crypto-key-manager";
import type { ManifestRakitan } from "@/lib/crypto-pubkey";

const contohManifest: ManifestRakitan = {
  versi: "1.0",
  judul: "Rakitan Uji Siklus Hidup Kunci",
  pemilikId: "user-sintetis-lifecycle",
  mataUang: "IDR",
  totalHarga: 12500000,
  items: [
    { komponenId: 1, nama: "Intel Core i5-14600K", kategori: "CPU", harga: 5000000 },
    { komponenId: 2, nama: "RTX 4060 Ti 16GB", kategori: "GPU", harga: 7500000 },
  ],
  dibuatPada: "2026-12-19T05:00:00.000Z",
};

describe("Eksperimen Pekan 11 — Siklus Hidup & Manajemen Kunci Ed25519", () => {
  it("Rotasi kunci: manifest lama tetap terverifikasi (VERIFY_ONLY) dan manifest baru memakai kunci ACTIVE terbaru", () => {
    const mgr = new PengelolaKunciEd25519();
    mgr.rotasiKunci("shiina-2026-v1");
    const paketV1 = mgr.tandatanganiDenganAktif(contohManifest);

    // Rotasi ke v2
    mgr.rotasiKunci("shiina-2026-v2");
    const paketV2 = mgr.tandatanganiDenganAktif(contohManifest);

    expect(paketV1.keyId).toBe("shiina-2026-v1");
    expect(paketV2.keyId).toBe("shiina-2026-v2");

    const verV1 = mgr.verifikasiDenganRegistry(paketV1);
    const verV2 = mgr.verifikasiDenganRegistry(paketV2);
    expect(verV1.valid).toBe(true);
    expect(verV1.statusKunci).toBe("VERIFY_ONLY");
    expect(verV2.valid).toBe(true);
    expect(verV2.statusKunci).toBe("ACTIVE");
  });

  it("Pencabutan kunci (Revocation): manifest dari kunci REVOKED langsung ditolak fail-closed", () => {
    const mgr = new PengelolaKunciEd25519();
    mgr.rotasiKunci("shiina-2026-kompromi");
    const paket = mgr.tandatanganiDenganAktif(contohManifest);

    mgr.cabutKunci("shiina-2026-kompromi", "Diduga bocor di server staging");

    const hasil = mgr.verifikasiDenganRegistry(paket);
    expect(hasil.valid).toBe(false);
    expect(hasil.statusKunci).toBe("REVOKED");
    expect(() => mgr.tandatanganiDenganAktif(contohManifest)).toThrow();
  });

  it("Pemusnahan kunci (Destruction): kunci DESTROYED tidak dapat menandatangani maupun memverifikasi", () => {
    const mgr = new PengelolaKunciEd25519();
    mgr.rotasiKunci("shiina-2026-hapus");
    const paket = mgr.tandatanganiDenganAktif(contohManifest);

    mgr.musnahkanKunci("shiina-2026-hapus");

    const hasil = mgr.verifikasiDenganRegistry(paket);
    expect(hasil.valid).toBe(false);
    expect(hasil.statusKunci).toBe("DESTROYED");
  });

  it("Mencegah pemakaian ulang keyId yang sama", () => {
    const mgr = new PengelolaKunciEd25519();
    mgr.rotasiKunci("shiina-unik-1");
    expect(() => mgr.rotasiKunci("shiina-unik-1")).toThrow();
  });

  it("Bukti Manfaat Fitur (Sebelum vs Sesudah): pencabutan + rotasi menolak kunci kompromi tanpa menghentikan layanan", () => {
    const mgr = new PengelolaKunciEd25519();
    mgr.rotasiKunci("shiina-before-v1");
    const infoLama = mgr.ambilInfoKunciPublik("shiina-before-v1");
    const paketKompromi = mgr.tandatanganiDenganAktif(contohManifest);

    // Sebelum pencabutan: manifest masih diterima
    expect(mgr.verifikasiDenganRegistry(paketKompromi).valid).toBe(true);

    // Sesudah insiden: cabut kunci lama & rotasi ke kunci baru
    mgr.cabutKunci("shiina-before-v1", "Indikasi kompromi");
    mgr.rotasiKunci("shiina-after-v2");
    const infoBaru = mgr.ambilInfoKunciPublik("shiina-after-v2");
    const paketBaru = mgr.tandatanganiDenganAktif(contohManifest);

    expect(mgr.verifikasiDenganRegistry(paketKompromi).valid).toBe(false);
    expect(mgr.verifikasiDenganRegistry(paketBaru).valid).toBe(true);
    expect(infoBaru?.sidikJariSha256).not.toBe(infoLama?.sidikJariSha256);
  });
});
