"use client";

import { useActionState, useEffect } from "react";
import { hapusItem } from "./actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};

export default function FormHapusKomponen({
  id,
  nama,
  onDeleted,
  onError,
}: {
  id: number;
  nama: string;
  onDeleted?: (id: number) => void;
  onError?: (pesan: string) => void;
}) {
  const [status, aksi, pending] = useActionState(hapusItem, awal);

  useEffect(() => {
    if (!status.pesan) return;
    if (status.pesan === "Item berhasil dihapus.") {
      onDeleted?.(id);
    } else {
      onError?.(status.pesan);
    }
  }, [status.pesan, id, onDeleted, onError]);

  return (
    <form
      action={aksi}
      onSubmit={(e) => {
        if (!confirm(`Yakin ingin menghapus "${nama}" secara permanen?`)) {
          e.preventDefault();
        }
      }}
      className="inline-flex items-center"
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition disabled:opacity-40"
        title="Hapus Komponen"
        aria-label={`Hapus ${nama}`}
      >
        {pending ? "…" : "🗑️"}
      </button>
    </form>
  );
}
