"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import type { StatusForm } from "@/lib/status-form";

const SkemaDaftar = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(80, "Nama lengkap maksimal 80 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

const SkemaMasuk = SkemaDaftar.pick({ email: true, password: true });

export async function daftar(
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const mentah = Object.fromEntries(formData);
  const nilai = {
    name: String(mentah.name ?? ""),
    email: String(mentah.email ?? ""),
  };

  const hasil = SkemaDaftar.safeParse(mentah);
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali data pendaftaran Anda.",
      nilai,
    };
  }

  try {
    await auth.api.signUpEmail({
      body: {
        name: hasil.data.name,
        email: hasil.data.email,
        password: hasil.data.password,
      },
      headers: await headers(),
    });
  } catch (e) {
    if (isAPIError(e)) {
      return {
        pesan: e.body?.message || "Email sudah terdaftar atau pendaftaran gagal.",
        nilai,
      };
    }
    return {
      pesan: "Gagal membuat akun. Silakan coba lagi.",
      nilai,
    };
  }

  redirect("/account");
}

export async function masuk(
  _sebelumnya: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const mentah = Object.fromEntries(formData);
  const nilai = {
    email: String(mentah.email ?? ""),
  };

  const hasil = SkemaMasuk.safeParse(mentah);
  if (!hasil.success) {
    return {
      pesan: "Email atau kata sandi salah.",
      nilai,
    };
  }

  let peranPengguna: string | null | undefined;
  try {
    const res = await auth.api.signInEmail({
      body: {
        email: hasil.data.email,
        password: hasil.data.password,
      },
      headers: await headers(),
    });
    peranPengguna = (res?.user as { role?: string | null } | undefined)?.role;
  } catch (e) {
    if (isAPIError(e)) {
      return {
        pesan: "Email atau kata sandi salah.",
        nilai,
      };
    }
    return {
      pesan: "Gagal masuk ke sistem. Silakan coba lagi.",
      nilai,
    };
  }

  const tujuan = String(mentah.tujuan ?? "");
  if (tujuan.startsWith("/") && !tujuan.startsWith("//")) {
    redirect(tujuan);
  }

  if (peranPengguna === "ADMIN") {
    redirect("/admin");
  }

  redirect("/account");
}

export async function keluar() {
  await auth.api.signOut({
    headers: await headers(),
  });
  redirect("/masuk");
}
