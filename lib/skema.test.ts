import { describe, expect, it } from "vitest";
import {
  skemaBuatKomponen,
  skemaIdPositif,
  skemaKomponen,
  skemaQueryKomponen,
  skemaQueryUlasan,
  skemaUbahKomponen,
} from "./skema";

const sah = {
  nama: "AMD Ryzen 7 9800X3D",
  kategori: "Processor",
  harga: 8250000,
  deskripsi: "Prosesor gaming AM5 8-core dengan 3D V-Cache generasi kedua.",
  tersedia: true,
};

describe("skemaKomponen", () => {
  it.each([
    ["data lengkap", sah],
    ["nama tepat 3 karakter", { ...sah, nama: "CPU" }],
    ["normalisasi Graphics card", { ...sah, kategori: "Graphics card" }],
    ["normalisasi Power supply", { ...sah, kategori: "Power supply" }],
  ])("menerima %s", (_, data) => {
    expect(skemaKomponen.safeParse(data).success).toBe(true);
  });

  it.each([
    ["nama 2 karakter", { ...sah, nama: "PC" }, "nama"],
    ["nama hanya spasi", { ...sah, nama: "     " }, "nama"],
    ["kategori di luar pilihan", { ...sah, kategori: "Monitor" }, "kategori"],
  ])("menolak %s pada field yang tepat", (_, data, field) => {
    const hasil = skemaKomponen.safeParse(data);
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].path).toEqual([field]);
  });

  it("menolak field tambahan pemilikId (mass assignment)", () => {
    const hasil = skemaKomponen.safeParse({ ...sah, pemilikId: "u-lain" });
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].code).toBe("unrecognized_keys");
  });
});

describe("skema REST API v1", () => {
  it("skemaBuatKomponen menolak field tambahan pemilikId", () => {
    const hasil = skemaBuatKomponen.safeParse({ ...sah, pemilikId: "u-lain" });
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].code).toBe("unrecognized_keys");
  });

  it("skemaUbahKomponen menolak objek kosong", () => {
    const hasil = skemaUbahKomponen.safeParse({});
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].message).toBe(
      "Minimal satu field harus diisi untuk pembaruan parsial",
    );
  });

  it("skemaUbahKomponen menerima pembaruan parsial sah", () => {
    expect(skemaUbahKomponen.safeParse({ nama: "Intel Core Ultra 9" }).success).toBe(true);
  });

  it("skemaIdPositif menerima angka positif dan menolak 0/negatif", () => {
    expect(skemaIdPositif.safeParse("42")).toEqual({ success: true, data: 42 });
    expect(skemaIdPositif.safeParse("0").success).toBe(false);
    expect(skemaIdPositif.safeParse("-5").success).toBe(false);
  });

  it("skemaQueryKomponen menolak hargaMin lebih besar dari hargaMax", () => {
    const hasil = skemaQueryKomponen.safeParse({ hargaMin: "5000000", hargaMax: "1000000" });
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].path).toEqual(["hargaMin"]);
  });

  it("skemaQueryKomponen menerima filter valid dengan default", () => {
    const hasil = skemaQueryKomponen.safeParse({ halaman: "2", batas: "15" });
    expect(hasil.success).toBe(true);
    if (hasil.success) {
      expect(hasil.data.halaman).toBe(2);
      expect(hasil.data.batas).toBe(15);
      expect(hasil.data.urutkan).toBe("dibuatPada_desc");
    }
  });

  it("skemaQueryUlasan menerima nilaiMin 1-5 dan menolak di luar rentang", () => {
    expect(skemaQueryUlasan.safeParse({ nilaiMin: "4" }).success).toBe(true);
    expect(skemaQueryUlasan.safeParse({ nilaiMin: "6" }).success).toBe(false);
  });
});
