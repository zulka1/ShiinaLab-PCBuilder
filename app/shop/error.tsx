"use client";

import { useEffect } from "react";

export default function ErrorKatalog({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    console.error("galat katalog", error.digest);
  }, [error]);

  const handleCobaLagi = () => {
    if (typeof retry === "function") {
      retry();
      return;
    }
    reset();
  };

  return (
    <main
      role="alert"
      className="min-h-[60vh] flex items-center justify-center p-6 bg-[#f8fafc]"
    >
      <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          Katalog gagal dimuat
        </h1>
        <p className="text-sm text-slate-600">
          Periksa koneksi Anda, lalu coba lagi.
        </p>
        {error.digest && (
          <p className="text-xs font-mono text-slate-400">
            Kode referensi: {error.digest}
          </p>
        )}
        <button
          type="button"
          onClick={handleCobaLagi}
          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
        >
          Coba lagi
        </button>
      </div>
    </main>
  );
}
