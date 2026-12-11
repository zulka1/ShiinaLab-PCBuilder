import { ambilKurs } from "@/lib/eksternal/kurs";

const formatRupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export async function KartuKurs() {
  const kurs = await ambilKurs();

  if (!kurs) {
    return (
      <p
        role="status"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
      >
        Kurs mata uang global belum tersedia. Katalog harga IDR tetap dapat digunakan.
      </p>
    );
  }

  return (
    <section
      aria-label="Referensi kurs mata uang global"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold text-slate-900">
          Referensi Kurs Global:
        </span>
        <span>
          1 USD ≈ <strong>{formatRupiah.format(kurs.idrPerUsd)}</strong>
        </span>
        <span className="text-slate-300">|</span>
        <span>
          1 EUR ≈ <strong>{formatRupiah.format(kurs.idrPerEur)}</strong>
        </span>
      </div>
      <span className="text-xs text-slate-500">
        Data tanggal {kurs.tanggal}, sumber Frankfurter (ECB)
      </span>
    </section>
  );
}
