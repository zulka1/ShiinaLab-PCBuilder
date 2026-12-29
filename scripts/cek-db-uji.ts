import { existsSync } from "node:fs";
import { resolve } from "node:path";

const envTestPath = resolve(process.cwd(), ".env.test");
if (!existsSync(envTestPath)) {
  console.error("Gagal: berkas .env.test tidak ditemukan.");
  process.exit(1);
}

const rawUrl = process.env.DATABASE_URL ?? "";
let dbName = "";
try {
  const parsed = new URL(rawUrl);
  dbName = parsed.pathname.replace(/^\/+/, "");
} catch {
  console.error("Gagal: DATABASE_URL di .env.test tidak valid atau kosong.");
  process.exit(1);
}

if (!dbName.includes("_uji")) {
  console.error("Gagal: nama basis data pada DATABASE_URL tidak memuat '_uji'. Reset dibatalkan demi keamanan.");
  process.exit(1);
}

console.log(`Pemeriksaan basis data uji lolos (nama DB memuat '_uji': ${dbName}).`);
