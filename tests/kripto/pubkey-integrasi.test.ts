import { describe, expect, it, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as postTandaTangan } from "@/app/api/v1/rakitan/tanda-tangan/route";
import { POST as postVerifikasi } from "@/app/api/v1/rakitan/verifikasi/route";
import {
  bangkitkanPasanganKunciEd25519,
  serialisasiKanonis,
} from "@/lib/crypto-pubkey";
import { resetKunciEphemeralUntukUji } from "@/lib/crypto-key-store";

describe("Integrasi Kunci Publik Ed25519 — Alur Utama Manifest Rakitan PC", () => {
  beforeEach(() => {
    resetKunciEphemeralUntukUji();
  });

  const payloadRakitanValid = {
    judul: "PC Workstation AI ShiinaLab",
    pemilikId: "user-sintetis-01",
    items: [
      { komponenId: 10, nama: "AMD Ryzen 9 7950X", kategori: "CPU", harga: 8900000 },
      { komponenId: 20, nama: "NVIDIA RTX 4080 Super", kategori: "GPU", harga: 17500000 },
    ],
  };

  it("Skenario 1 (Normal): menandatangani manifest rakitan dan memverifikasinya sebagai sah", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadRakitanValid),
    });

    const resSign = await postTandaTangan(reqSign);
    expect(resSign.status).toBe(200);
    const jsonSign = await resSign.json();
    expect(jsonSign.data.algoritma).toBe("ed25519");
    expect(jsonSign.data.manifest.totalHarga).toBe(26400000);
    expect(jsonSign.publicKeyPem).toContain("BEGIN PUBLIC KEY");

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(jsonSign.data),
    });
    const resVerify = await postVerifikasi(reqVerify);
    expect(resVerify.status).toBe(200);
    const jsonVerify = await resVerify.json();
    expect(jsonVerify.valid).toBe(true);
  });

  it("Skenario 2 (Normal): serialisasi kanonis menghasilkan output deterministik meski urutan properti berbeda", () => {
    const objA = { b: 2, a: 1, c: { y: 9, x: 8 } };
    const objB = { c: { x: 8, y: 9 }, a: 1, b: 2 };
    expect(serialisasiKanonis(objA)).toBe(serialisasiKanonis(objB));
  });

  it("Skenario 3 (Negatif - Tampering): modifikasi totalHarga pada manifest ditolak (valid: false)", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadRakitanValid),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();

    const tampered = {
      ...data,
      manifest: { ...data.manifest, totalHarga: 100000 },
    };

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tampered),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
  });

  it("Skenario 4 (Negatif - Signature Palsu): tanda tangan yang dimodifikasi ditolak (valid: false)", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadRakitanValid),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();

    const sigBytes = Buffer.from(data.tandaTanganBase64, "base64");
    sigBytes[0] ^= 0xff; // balikkan bit pertama
    const badSig = { ...data, tandaTanganBase64: sigBytes.toString("base64") };

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(badSig),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
  });

  it("Skenario 5 (Negatif - Kunci Publik Salah): verifikasi dengan kunci publik pihak lain ditolak", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadRakitanValid),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();
    const kunciLain = bangkitkanPasanganKunciEd25519("kunci-lain-999");

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, publicKeyPem: kunciLain.publicKeyPem }),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
  });

  it("Skenario 6 (Negatif - Validasi Input): payload items kosong ditolak dengan 422 Problem Details", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Kosong", items: [] }),
    });
    const resSign = await postTandaTangan(reqSign);
    expect(resSign.status).toBe(422);
    expect(resSign.headers.get("content-type")).toContain("application/problem+json");
  });
});
