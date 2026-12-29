import { afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("_uji")) {
  throw new Error("DATABASE_URL bukan basis data uji (_uji). Periksa .env.test.");
}

const { prisma } = await import("@/lib/prisma");

afterAll(async () => {
  await prisma.$disconnect();
});
