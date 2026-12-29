import { describe, expect, it } from "vitest";
import { boleh, cakupanKomponen, type Izin, type Peran } from "./otorisasi";

describe("matriks akses boleh(pengguna, izin)", () => {
  it.each<readonly [Peran, Izin, boolean]>([
    ["PENGGUNA", "komponen:buat", true],
    ["PENGGUNA", "komponen:kelola-semua", false],
    ["PENGGUNA", "pengguna:lihat", false],
    ["PENGGUNA", "pengguna:ubah-peran", false],
    ["ADMIN", "komponen:buat", true],
    ["ADMIN", "komponen:kelola-semua", true],
    ["ADMIN", "pengguna:lihat", true],
    ["ADMIN", "pengguna:ubah-peran", true],
  ])("%s, izin %s: %s", (peran, izin, hasil) => {
    expect(boleh({ id: "u-uji", peran }, izin)).toBe(hasil);
  });
});

describe("cakupanKomponen(pengguna)", () => {
  it("PENGGUNA dibatasi pada pemilikId miliknya sendiri", () => {
    expect(cakupanKomponen({ id: "u-1", peran: "PENGGUNA" })).toEqual({
      pemilikId: "u-1",
    });
  });

  it("ADMIN tidak dibatasi pemilikId", () => {
    expect(cakupanKomponen({ id: "u-admin", peran: "ADMIN" })).toEqual({});
  });
});
