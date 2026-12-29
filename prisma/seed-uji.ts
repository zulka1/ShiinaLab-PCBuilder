import { prisma } from "@/lib/prisma";
import { bersihkanDb, buatAkunUji, buatKomponenUji } from "../tests/fixture";

async function main() {
  await bersihkanDb();
  const p1 = await buatAkunUji("pengguna1");
  const p2 = await buatAkunUji("pengguna2");
  await buatAkunUji("admin", "ADMIN");

  await buatKomponenUji(p1.id, "AMD Ryzen 7 9800X3D Uji", "Processor", 9001);
  await buatKomponenUji(p2.id, "RTX 5090 Rahasia Pengguna 2", "GraphicsCard", 9002);

  console.log("Seed uji selesai: 3 akun dan 2 komponen sintetis (9001, 9002).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
