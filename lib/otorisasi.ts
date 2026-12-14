export type Peran = "PENGGUNA" | "ADMIN";

export type Pengguna = {
  id: string;
  peran: Peran;
  name?: string;
  email?: string;
};

export const IZIN = {
  "komponen:buat": ["PENGGUNA", "ADMIN"],
  "komponen:kelola-semua": ["ADMIN"],
  "pengguna:lihat": ["ADMIN"],
  "pengguna:ubah-peran": ["ADMIN"],
} as const satisfies Record<string, readonly Peran[]>;

export type Izin = keyof typeof IZIN;

export function boleh(p: Pengguna, izin: Izin): boolean {
  return (IZIN[izin] as readonly Peran[]).includes(p.peran);
}

export function cakupanKomponen(p: Pengguna) {
  return boleh(p, "komponen:kelola-semua") ? {} : { pemilikId: p.id };
}
