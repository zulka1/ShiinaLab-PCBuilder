import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Penggunaan: npx tsx prisma/jadikan-admin.ts <email>");
    process.exit(1);
  }

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter });

  try {
    const user = await prisma.user.update({
      where: { email },
      data: { role: "ADMIN" },
      select: { id: true, name: true, email: true, role: true },
    });
    console.log("Berhasil mempromosikan akun menjadi ADMIN:", user);
  } catch (err) {
    console.error(`Gagal memperbarui peran untuk ${email}:`, err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
