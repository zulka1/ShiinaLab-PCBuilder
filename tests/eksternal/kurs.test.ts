import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ambilKurs } from "@/lib/eksternal/kurs";

function stubFetch(fn: (...args: unknown[]) => Promise<Response>) {
  const mock = vi.fn(fn);
  vi.stubGlobal("fetch", mock);
  return mock;
}

describe("Layanan eksternal ambilKurs (Frankfurter API)", () => {
  it("mengembalikan data kurs tervalidasi dan memanggil URL dengan parameter base & symbols", async () => {
    const fetchMock = stubFetch(async () =>
      new Response(
        JSON.stringify({
          amount: 1.0,
          base: "IDR",
          date: "2026-12-10",
          rates: {
            USD: 0.0000625,
            EUR: 0.00005,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const hasil = await ambilKurs();

    expect(hasil).toEqual({
      dasar: "IDR",
      tanggal: "2026-12-10",
      idrPerUsd: 16000,
      idrPerEur: 20000,
      usdPerIdr: 0.0000625,
      eurPerIdr: 0.00005,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dipanggilUrl = String(fetchMock.mock.calls[0][0]);
    expect(dipanggilUrl).toContain("base=IDR");
    expect(decodeURIComponent(dipanggilUrl)).toContain("symbols=USD,EUR");
  });

  it("mengembalikan null saat layanan eksternal merespons status 503", async () => {
    stubFetch(async () => new Response("Service Unavailable", { status: 503 }));

    const hasil = await ambilKurs();
    expect(hasil).toBeNull();
  });

  it("mengembalikan null saat format respons JSON berubah dan gagal validasi Zod", async () => {
    stubFetch(async () =>
      new Response(
        JSON.stringify({
          base: "IDR",
          date: "2026-12-10",
          rates: { USD: "tidak-valid" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const hasil = await ambilKurs();
    expect(hasil).toBeNull();
  });

  it("mengembalikan null saat fetch melempar TimeoutError", async () => {
    stubFetch(async () => {
      throw new DOMException("habis", "TimeoutError");
    });

    const hasil = await ambilKurs();
    expect(hasil).toBeNull();
  });
});
