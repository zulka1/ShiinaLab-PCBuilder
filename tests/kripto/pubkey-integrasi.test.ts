import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { POST as postTandaTangan } from "@/app/api/v1/rakitan/tanda-tangan/route";
import { POST as postVerifikasi } from "@/app/api/v1/rakitan/verifikasi/route";
import {
  bangkitkanPasanganKunciEd25519,
  serialisasiKanonis,
  tandatanganiManifest,
} from "@/lib/crypto-pubkey";
import {
  ambilRegistryKunci,
  resetRegistryKunciUntukUji,
} from "@/lib/crypto-key-store";

const TEST_USER_ID = "u-vitest-kripto";

describe("Integrasi Kunci Publik Ed25519 — Alur Utama Manifest Rakitan PC", () => {
  let cpuId: number;
  let gpuId: number;

  beforeEach(async () => {
    expect(process.env.DATABASE_URL).toContain("produk_test");
    vi.clearAllMocks();
    resetRegistryKunciUntukUji();

    await prisma.ulasan.deleteMany();
    await prisma.komponen.deleteMany();
    await prisma.user.deleteMany({ where: { id: TEST_USER_ID } });

    await prisma.user.create({
      data: {
        id: TEST_USER_ID,
        name: "Pengguna Uji Kripto",
        email: "kripto-uji@contoh.local",
        emailVerified: true,
        role: "PENGGUNA",
      },
    });

    vi.mocked(ambilSesi).mockResolvedValue({
      id: TEST_USER_ID,
      name: "Pengguna Uji Kripto",
      email: "kripto-uji@contoh.local",
      peran: "PENGGUNA",
    });

    const cpu = await prisma.komponen.create({
      data: {
        nama: "AMD Ryzen 9 7950X Uji Kripto",
        kategori: "Processor",
        harga: 8900000,
        deskripsi: "CPU sintetis untuk uji Ed25519.",
        tersedia: true,
        pemilikId: TEST_USER_ID,
      },
    });
    const gpu = await prisma.komponen.create({
      data: {
        nama: "NVIDIA RTX 4080 Super Uji Kripto",
        kategori: "GraphicsCard",
        harga: 17500000,
        deskripsi: "GPU sintetis untuk uji Ed25519.",
        tersedia: true,
        pemilikId: TEST_USER_ID,
      },
    });
    cpuId = cpu.id;
    gpuId = gpu.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("Skenario 1 (Normal): menandatangani manifest dari harga DB & sesi, lalu memverifikasinya via registry", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        judul: "PC Workstation AI ShiinaLab",
        komponenIds: [cpuId, gpuId],
      }),
    });

    const resSign = await postTandaTangan(reqSign);
    expect(resSign.status).toBe(200);
    const jsonSign = await resSign.json();
    expect(jsonSign.data.algoritma).toBe("ed25519");
    expect(jsonSign.data.manifest.pemilikId).toBe(TEST_USER_ID);
    expect(jsonSign.data.manifest.totalHarga).toBe(26400000);
    expect(jsonSign.sidikJariKunciPublik).toMatch(/^sha256:[0-9a-f]{64}$/);

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(jsonSign.data),
    });
    const resVerify = await postVerifikasi(reqVerify);
    expect(resVerify.status).toBe(200);
    const jsonVerify = await resVerify.json();
    expect(jsonVerify.valid).toBe(true);
    expect(jsonVerify.statusKunci).toBe("ACTIVE");
  });

  it("Skenario 2 (Normal): serialisasi kanonis menghasilkan output deterministik", () => {
    const objA = { b: 2, a: 1, c: { y: 9, x: 8 } };
    const objB = { c: { x: 8, y: 9 }, a: 1, b: 2 };
    expect(serialisasiKanonis(objA)).toBe(serialisasiKanonis(objB));
  });

  it("Skenario 3 (Negatif - Autentikasi): POST /tanda-tangan tanpa sesi ditolak 401", async () => {
    vi.mocked(ambilSesi).mockResolvedValueOnce(null);

    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Tanpa Login", komponenIds: [cpuId] }),
    });
    const resSign = await postTandaTangan(reqSign);
    expect(resSign.status).toBe(401);
    expect(resSign.headers.get("content-type")).toContain("application/problem+json");
  });

  it("Skenario 4 (Negatif - Tampering): modifikasi totalHarga pada manifest ditolak (valid: false)", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Uji Tamper", komponenIds: [cpuId, gpuId] }),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();

    const tampered = { ...data, manifest: { ...data.manifest, totalHarga: 100000 } };
    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tampered),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
  });

  it("Skenario 5 (Negatif - Signature Palsu): tanda tangan yang dimodifikasi ditolak", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Uji Bad Sig", komponenIds: [cpuId] }),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();

    const sigBytes = Buffer.from(data.tandaTanganBase64, "base64");
    sigBytes[0] ^= 0xff;
    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, tandaTanganBase64: sigBytes.toString("base64") }),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
  });

  it("Skenario 6 (Negatif - Anti Self-Signed): publicKeyPem dari klien ditolak 422 & tanda tangan kunci penyerang ditolak", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Uji Attacker Key", komponenIds: [cpuId] }),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();
    const kunciPenyerang = bangkitkanPasanganKunciEd25519("kunci-penyerang");

    // 6a. Mencoba menyisipkan publicKeyPem ke body -> ditolak 422 oleh z.strictObject
    const reqInjectKey = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, publicKeyPem: kunciPenyerang.publicKeyPem }),
    });
    const resInjectKey = await postVerifikasi(reqInjectKey);
    expect(resInjectKey.status).toBe(422);

    // 6b. Menandatangani manifest palsu dengan kunci penyerang memakai keyId server -> ditolak valid: false
    const paketPalsu = tandatanganiManifest(
      { ...data.manifest, totalHarga: 1 },
      kunciPenyerang.privateKeyPem,
      data.keyId,
    );
    const reqForged = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(paketPalsu),
    });
    const jsonForged = await (await postVerifikasi(reqForged)).json();
    expect(jsonForged.valid).toBe(false);
  });

  it("Skenario 7 (Negatif - Pencabutan Langsung di Route): kunci yang dicabut di registry langsung ditolak /verifikasi", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Uji Revocation Live", komponenIds: [cpuId] }),
    });
    const { data } = await (await postTandaTangan(reqSign)).json();

    // Cabut kunci aktif pada registry runtime
    ambilRegistryKunci().cabutKunci(data.keyId, "Simulasi kebocoran kunci privat");

    const reqVerify = new NextRequest("http://localhost:3000/api/v1/rakitan/verifikasi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const jsonVerify = await (await postVerifikasi(reqVerify)).json();
    expect(jsonVerify.valid).toBe(false);
    expect(jsonVerify.statusKunci).toBe("REVOKED");
  });

  it("Skenario 8 (Negatif - Validasi Input): payload komponenIds kosong ditolak 422 Problem Details", async () => {
    const reqSign = new NextRequest("http://localhost:3000/api/v1/rakitan/tanda-tangan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Kosong", komponenIds: [] }),
    });
    const resSign = await postTandaTangan(reqSign);
    expect(resSign.status).toBe(422);
    expect(resSign.headers.get("content-type")).toContain("application/problem+json");
  });
});
