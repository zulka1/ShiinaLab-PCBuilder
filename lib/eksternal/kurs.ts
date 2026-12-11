import "server-only";
import { z } from "zod";

const skemaResponsKurs = z.object({
  base: z.string().min(1),
  date: z.string().min(1),
  rates: z.object({
    USD: z.number().positive(),
    EUR: z.number().positive(),
  }),
});

export type KursMataUang = {
  dasar: string;
  tanggal: string;
  idrPerUsd: number;
  idrPerEur: number;
  usdPerIdr: number;
  eurPerIdr: number;
};

const DEFAULT_KURS_URL = "https://api.frankfurter.dev/v1/latest";

export async function ambilKurs(
  dasar = "IDR",
  simbol: readonly string[] = ["USD", "EUR"],
): Promise<KursMataUang | null> {
  try {
    const url = new URL(process.env.EXCHANGE_RATE_API_URL ?? DEFAULT_KURS_URL);
    url.searchParams.set("base", dasar);
    url.searchParams.set("symbols", simbol.join(","));

    const res = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });

    if (!res.ok) {
      console.error("kurs: status", res.status);
      return null;
    }

    const mentah: unknown = await res.json();
    const hasil = skemaResponsKurs.safeParse(mentah);
    if (!hasil.success) {
      console.error("kurs: format respons berubah");
      return null;
    }

    const { base, date, rates } = hasil.data;
    return {
      dasar: base,
      tanggal: date,
      idrPerUsd: Math.round(1 / rates.USD),
      idrPerEur: Math.round(1 / rates.EUR),
      usdPerIdr: rates.USD,
      eurPerIdr: rates.EUR,
    };
  } catch (err) {
    const namaGalat = err instanceof Error ? err.name : String(err);
    console.error("kurs: gagal", namaGalat);
    return null;
  }
}
