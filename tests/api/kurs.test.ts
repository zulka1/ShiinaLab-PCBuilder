import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/eksternal/kurs", () => ({
  ambilKurs: vi.fn(),
}));

import { ambilKurs } from "@/lib/eksternal/kurs";
import { GET } from "@/app/api/v1/kurs/route";

describe("Route Handler GET /api/v1/kurs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 200 dengan Cache-Control: no-store dan body sesuai nilai tiruan", async () => {
    const nilaiTiruan = {
      dasar: "IDR",
      tanggal: "2026-12-10",
      idrPerUsd: 16250,
      idrPerEur: 17120,
      usdPerIdr: 0.00006154,
      eurPerIdr: 0.00005841,
    };
    vi.mocked(ambilKurs).mockResolvedValueOnce(nilaiTiruan);

    const res = await GET(new Request("http://localhost:3000/api/v1/kurs"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(json).toEqual(nilaiTiruan);
  });

  it("mengembalikan 503 application/problem+json saat ambilKurs mengembalikan null", async () => {
    vi.mocked(ambilKurs).mockResolvedValueOnce(null);

    const res = await GET(new Request("http://localhost:3000/api/v1/kurs"));
    const json = (await res.json()) as { status: number; title: string };

    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(json.status).toBe(503);
    expect(json.title).toBe("Service Unavailable");
  });
});
