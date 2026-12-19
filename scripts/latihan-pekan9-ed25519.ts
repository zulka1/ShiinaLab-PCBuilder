import {
  bangkitkanPasanganKunciEd25519,
  tandatanganiManifest,
  verifikasiManifest,
  type ManifestRakitan,
} from "../lib/crypto-pubkey";

/**
 * Latihan Pekan 9 (Checkpoint 1 Tugas 3 Kriptografi):
 * Demonstrasi alur tanda tangan digital Ed25519 pada Manifest Rakitan PC ShiinaLab.
 */
function main() {
  console.log("=== Latihan Pekan 9: Tanda Tangan Digital Ed25519 (ShiinaLab) ===");

  // 1. Bangkitkan pasangan kunci sintetis untuk sesi latihan (tidak disimpan ke repo)
  const pasanganUtama = bangkitkanPasanganKunciEd25519("shiina-sign-2026-v1");
  const pasanganLain = bangkitkanPasanganKunciEd25519("shiina-sign-attacker");

  // 2. Buat manifest rakitan PC sintetis
  const manifest: ManifestRakitan = {
    versi: "1.0",
    judul: "Rakitan Gaming 1440p ShiinaLab",
    pemilikId: "user-sintetis-01",
    mataUang: "IDR",
    totalHarga: 18500000,
    items: [
      { komponenId: 1, nama: "AMD Ryzen 7 7800X3D", kategori: "CPU", harga: 6500000 },
      { komponenId: 2, nama: "NVIDIA RTX 4070 Super", kategori: "GPU", harga: 12000000 },
    ],
    dibuatPada: "2026-12-19T05:00:00.000Z",
  };

  // 3. Tandatangani manifest dengan kunci privat server
  const paket = tandatanganiManifest(
    manifest,
    pasanganUtama.privateKeyPem,
    pasanganUtama.keyId
  );
  console.log("Key ID        :", paket.keyId);
  console.log("Algoritma     :", paket.algoritma);
  console.log("Signature(b64):", paket.tandaTanganBase64.slice(0, 44) + "...");

  // 4. Verifikasi normal (harus TRUE)
  const validNormal = verifikasiManifest(paket, pasanganUtama.publicKeyPem);
  console.log("[Uji 1] Verifikasi normal (kunci benar)      :", validNormal ? "LULUS" : "GAGAL");

  // 5. Verifikasi payload diubah (tampering harga -> harus FALSE)
  const paketDiubah = {
    ...paket,
    manifest: { ...paket.manifest, totalHarga: 1000000 },
  };
  const validTamper = verifikasiManifest(paketDiubah, pasanganUtama.publicKeyPem);
  console.log("[Uji 2] Verifikasi payload diubah (tamper)   :", !validTamper ? "LULUS (Ditolak)" : "GAGAL");

  // 6. Verifikasi dengan kunci publik salah (harus FALSE)
  const validKunciSalah = verifikasiManifest(paket, pasanganLain.publicKeyPem);
  console.log("[Uji 3] Verifikasi kunci publik salah        :", !validKunciSalah ? "LULUS (Ditolak)" : "GAGAL");

  if (!validNormal || validTamper || validKunciSalah) {
    process.exit(1);
  }
}

main();
