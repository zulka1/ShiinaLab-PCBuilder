export default function LoadingKatalog() {
  return (
    <main
      aria-busy="true"
      className="min-h-screen w-full max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 py-8 space-y-6 bg-[#f8fafc]"
    >
      <p className="sr-only">Memuat katalog…</p>

      {/* Bar waktu & kartu kurs */}
      <div className="h-4 w-56 rounded bg-slate-200 animate-pulse" />
      <div className="h-12 w-full rounded-xl bg-slate-200 animate-pulse" />

      {/* Layout utama: sidebar filter + grid kartu katalog */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <aside className="hidden lg:block space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-5 w-24 rounded bg-slate-200 animate-pulse" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-8 w-24 rounded-full bg-slate-200 animate-pulse"
              />
            ))}
          </div>
          <div className="h-4 w-32 rounded bg-slate-200 animate-pulse mt-6" />
          <div className="h-3 w-full rounded bg-slate-200 animate-pulse" />
        </aside>

        <section className="lg:col-span-3 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="h-9 w-64 rounded-lg bg-slate-200 animate-pulse" />
            <div className="h-9 w-56 rounded-full bg-slate-200 animate-pulse" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="h-44 w-full rounded-xl bg-slate-200 animate-pulse" />
                <div className="h-4 w-24 rounded bg-slate-200 animate-pulse" />
                <div className="h-5 w-3/4 rounded bg-slate-200 animate-pulse" />
                <div className="flex items-center justify-between pt-2">
                  <div className="h-6 w-28 rounded bg-slate-200 animate-pulse" />
                  <div className="h-9 w-28 rounded-xl bg-slate-200 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
