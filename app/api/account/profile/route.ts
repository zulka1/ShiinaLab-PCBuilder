import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: pengguna.id,
      username: pengguna.email?.split("@")[0] ?? pengguna.id,
      fullName: pengguna.name ?? null,
      email: pengguna.email ?? null,
      role: pengguna.peran,
    },
  });
}

export async function PATCH(request: Request) {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Isi permintaan harus JSON yang valid." }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: "Data profil tidak valid." }, { status: 400 });
  }

  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";

  if (!fullName || fullName.length > 80) {
    return NextResponse.json({ error: "Nama wajib diisi dan maksimal 80 karakter." }, { status: 400 });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Format email tidak valid." }, { status: 400 });
  }

  try {
    await prisma.user.update({
      where: { id: pengguna.id },
      data: {
        name: fullName,
        email,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Email sudah digunakan akun lain." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Gagal memperbarui profil." }, { status: 500 });
  }

  return NextResponse.json({ message: "Profil berhasil diperbarui." });
}
