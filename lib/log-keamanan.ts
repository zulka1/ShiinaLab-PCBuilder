import "server-only";

export type JenisKejadianKeamanan =
  | "akses_ditolak"
  | "login_gagal"
  | "validasi_ditolak";

export type MetaKejadianKeamanan = {
  userId?: string;
  itemId?: number;
  email?: string;
  rute: string;
  detail?: string;
};

/**
 * Mencatat kejadian keamanan terstruktur satu baris JSON per kejadian
 * tanpa pernah menyertakan rahasia, kata sandi, token, atau nilai cookie sesi.
 */
export function catatKejadian(
  jenis: JenisKejadianKeamanan,
  meta: MetaKejadianKeamanan,
) {
  console.warn(
    JSON.stringify({
      waktu: new Date().toISOString(),
      jenis,
      ...meta,
    }),
  );
}

/**
 * Menyamarkan alamat email sebelum dicatat ke log (ani@contoh.test -> a***@contoh.test).
 */
export const samarkanEmail = (email: string) =>
  email.replace(/^(.).*@/, "$1***@");
