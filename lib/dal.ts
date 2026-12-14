import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { Pengguna, Peran } from "@/lib/otorisasi";

export const ambilSesi = cache(async (): Promise<Pengguna | null> => {
  const sesi = await auth.api.getSession({ headers: await headers() });
  if (!sesi?.user) return null;

  const peranMentah = (sesi.user as { role?: string | null }).role;
  const peran: Peran = peranMentah === "ADMIN" ? "ADMIN" : "PENGGUNA";

  return {
    id: sesi.user.id,
    peran,
    name: sesi.user.name,
    email: sesi.user.email,
  };
});

export async function sesiWajib(): Promise<Pengguna> {
  const pengguna = await ambilSesi();
  if (!pengguna) redirect("/masuk");
  return pengguna;
}
