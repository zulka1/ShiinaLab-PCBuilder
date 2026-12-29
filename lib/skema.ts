import { z } from "zod";

export const kategoriKomponen = [
  "Processor",
  "Motherboard",
  "GraphicsCard",
  "Memory",
  "Storage",
  "PowerSupply",
  "Case",
  "Cooler",
] as const;

export type KategoriKomponen = (typeof kategoriKomponen)[number];

export const labelKategori: Record<KategoriKomponen, string> = {
  Processor: "Processors",
  Motherboard: "Motherboards",
  GraphicsCard: "Graphics Cards",
  Memory: "Memory (RAM)",
  Storage: "Storage (SSD)",
  PowerSupply: "Power Supply (PSU)",
  Case: "Cases",
  Cooler: "Liquid Cooling",
};

export const skemaKomponen = z.strictObject({
  nama: z
    .string()
    .trim()
    .min(3, "Nama komponen minimal 3 karakter")
    .max(100, "Nama komponen maksimal 100 karakter"),
  kategori: z
    .string()
    .transform((val) => {
      if (val === "Graphics card") return "GraphicsCard";
      if (val === "Power supply") return "PowerSupply";
      return val;
    })
    .pipe(
      z.enum(kategoriKomponen, {
        error: "Pilih salah satu kategori komponen",
      }),
    ),
  harga: z.coerce
    .number({ error: "Harga wajib berupa angka" })
    .int("Harga harus berupa bilangan bulat")
    .min(10000, "Harga minimal Rp10.000")
    .max(100000000, "Harga maksimal Rp100.000.000"),
  deskripsi: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(300, "Deskripsi maksimal 300 karakter"),
  // MODUL 7 PERBAIKAN: z.stringbool() memetakan "true" -> true, "false" -> false
  tersedia: z.union([z.boolean(), z.stringbool()]).default(true),
  gambar: z.string().optional().nullable(),
});

export type MasukanKomponen = z.infer<typeof skemaKomponen>;

export const skemaUlasan = z.object({
  nama: z
    .string()
    .trim()
    .min(2, "Nama pengulas minimal 2 karakter")
    .max(60, "Nama pengulas maksimal 60 karakter"),
  nilai: z.coerce
    .number({ error: "Nilai harus berupa angka" })
    .int("Nilai harus bilangan bulat")
    .min(1, "Nilai minimal 1")
    .max(5, "Nilai maksimal 5"),
  komentar: z
    .string()
    .trim()
    .min(5, "Komentar minimal 5 karakter")
    .max(500, "Komentar maksimal 500 karakter"),
});

export type MasukanUlasan = z.infer<typeof skemaUlasan>;

export const skemaMasuk = z.object({
  email: z
    .string()
    .trim()
    .min(3, "Masukkan email atau username (minimal 3 karakter)"),
  kataSandi: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

export const skemaDaftar = z.object({
  username: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9_]{3,24}$/,
      "Username harus 3-24 karakter (huruf, angka, atau garis bawah)",
    ),
  email: z.email("Format email tidak valid"),
  namaLengkap: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(80, "Nama lengkap maksimal 80 karakter"),
  kataSandi: z.string().min(8, "Kata sandi minimal 8 karakter"),
});

// ============================================================================
// Skema REST API v1 (/api/v1/komponen)
// ============================================================================

const INT4_MAX = 2_147_483_647;

export const skemaIdPositif = z
  .string()
  .trim()
  .regex(/^[1-9]\d*$/, "ID harus berupa bilangan bulat positif")
  .transform((val) => Number(val))
  .pipe(
    z
      .number()
      .int("ID harus berupa bilangan bulat positif")
      .positive("ID harus lebih besar dari 0")
      .max(INT4_MAX, "ID melebihi batas maksimum integer 32-bit"),
  );

const skemaHargaApi = z
  .number({ error: "Harga wajib berupa angka" })
  .int("Harga harus berupa bilangan bulat")
  .min(10000, "Harga minimal Rp10.000")
  .max(100000000, "Harga maksimal Rp100.000.000");

const skemaGambarApi = z
  .string()
  .trim()
  .max(500, "URL gambar maksimal 500 karakter")
  .nullable()
  .optional();

export const skemaBuatKomponen = z.strictObject({
  nama: skemaKomponen.shape.nama,
  kategori: z.enum(kategoriKomponen, {
    error: "Kategori komponen tidak valid",
  }),
  harga: skemaHargaApi,
  deskripsi: skemaKomponen.shape.deskripsi,
  tersedia: z
    .boolean({ error: "Field tersedia harus berupa boolean" })
    .default(true),
  gambar: skemaGambarApi,
});

export type MasukanBuatKomponenApi = z.infer<typeof skemaBuatKomponen>;

export const skemaUbahKomponen = z
  .strictObject({
    nama: skemaKomponen.shape.nama.optional(),
    kategori: z
      .enum(kategoriKomponen, {
        error: "Kategori komponen tidak valid",
      })
      .optional(),
    harga: skemaHargaApi.optional(),
    deskripsi: skemaKomponen.shape.deskripsi.optional(),
    tersedia: z
      .boolean({ error: "Field tersedia harus berupa boolean" })
      .optional(),
    gambar: skemaGambarApi,
  })
  .refine(
    (data) => Object.values(data).some((nilai) => nilai !== undefined),
    {
      message: "Minimal satu field harus diisi untuk pembaruan parsial",
    },
  );

export type MasukanUbahKomponenApi = z.infer<typeof skemaUbahKomponen>;

const skemaBilanganQuery = (pesan: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, pesan)
    .transform((val) => Number(val))
    .pipe(z.number().int(pesan).max(INT4_MAX, "Nilai melebihi batas integer"));

export const urutanKomponenApi = [
  "dibuatPada_desc",
  "dibuatPada_asc",
  "harga_asc",
  "harga_desc",
  "nama_asc",
  "nama_desc",
] as const;

export type UrutanKomponenApi = (typeof urutanKomponenApi)[number];

export const skemaQueryKomponen = z
  .object({
    halaman: skemaBilanganQuery("Parameter halaman harus berupa bilangan bulat positif")
      .pipe(z.number().int().min(1, "Parameter halaman minimal 1"))
      .optional()
      .default(1),
    batas: skemaBilanganQuery("Parameter batas harus berupa bilangan bulat")
      .pipe(
        z
          .number()
          .int()
          .min(1, "Parameter batas minimal 1")
          .max(50, "Parameter batas maksimal 50"),
      )
      .optional()
      .default(10),
    kategori: z
      .enum(kategoriKomponen, {
        error: "Parameter kategori tidak valid",
      })
      .optional(),
    tersedia: z
      .stringbool({ error: "Parameter tersedia harus bernilai true atau false" })
      .optional(),
    q: z
      .string()
      .trim()
      .max(50, "Kata kunci pencarian maksimal 50 karakter")
      .optional(),
    hargaMin: skemaBilanganQuery("Parameter hargaMin harus berupa bilangan bulat >= 0").optional(),
    hargaMax: skemaBilanganQuery("Parameter hargaMax harus berupa bilangan bulat >= 0").optional(),
    urutkan: z
      .enum(urutanKomponenApi, {
        error: "Parameter urutkan tidak valid",
      })
      .optional()
      .default("dibuatPada_desc"),
  })
  .refine(
    (data) =>
      data.hargaMin === undefined ||
      data.hargaMax === undefined ||
      data.hargaMin <= data.hargaMax,
    {
      path: ["hargaMin"],
      message: "Parameter hargaMin tidak boleh lebih besar dari hargaMax",
    },
  );

export type QueryKomponenApi = z.infer<typeof skemaQueryKomponen>;

export const skemaQueryUlasan = z.object({
  halaman: skemaBilanganQuery("Parameter halaman harus berupa bilangan bulat positif")
    .pipe(z.number().int().min(1, "Parameter halaman minimal 1"))
    .optional()
    .default(1),
  batas: skemaBilanganQuery("Parameter batas harus berupa bilangan bulat")
    .pipe(
      z
        .number()
        .int()
        .min(1, "Parameter batas minimal 1")
        .max(50, "Parameter batas maksimal 50"),
    )
    .optional()
    .default(10),
  nilaiMin: skemaBilanganQuery("Parameter nilaiMin harus berupa bilangan bulat 1-5")
    .pipe(
      z
        .number()
        .int()
        .min(1, "Parameter nilaiMin minimal 1")
        .max(5, "Parameter nilaiMin maksimal 5"),
    )
    .optional(),
});

export type QueryUlasanApi = z.infer<typeof skemaQueryUlasan>;
