"use client";

import { useFormStatus } from "react-dom";
import { keluar } from "@/app/masuk/actions";

function TombolSubmit({ className }: { className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        className ??
        "w-full text-left flex items-center gap-2.5 px-4 py-2 text-red-600 hover:bg-red-50 font-bold disabled:opacity-50"
      }
    >
      <span>{pending ? "Signing Out..." : "Sign Out"}</span>
    </button>
  );
}

export default function TombolKeluar({ className }: { className?: string }) {
  return (
    <form action={keluar}>
      <TombolSubmit className={className} />
    </form>
  );
}
