export default function StoreProfileLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E]">
      {/* Top Navbar Skeleton */}
      <div className="h-[72px] border-b border-stone-200 dark:border-white/[0.06] px-4 sm:px-8 flex items-center justify-between">
        <div className="w-28 h-7 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
        <div className="flex items-center gap-3">
          <div className="w-24 h-8 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
          <div className="w-9 h-9 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
        </div>
      </div>

      {/* Main Content Structural Skeleton */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-8">
        {/* Back Breadcrumb */}
        <div className="w-36 h-5 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />

        {/* Two-Column Store Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column (Media + Details) */}
          <div className="lg:col-span-7 space-y-6">
            {/* 16:10 Media Box */}
            <div className="w-full aspect-[16/10] rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-stone-200/50 dark:bg-white/[0.04] animate-pulse" />

            {/* Title & Location */}
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="w-24 h-6 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
                <div className="w-28 h-6 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
              </div>
              <div className="w-3/4 h-9 rounded-2xl bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
              <div className="w-1/2 h-4 rounded-lg bg-stone-200/60 dark:bg-white/[0.04] animate-pulse" />
            </div>

            {/* Description Box */}
            <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] p-6 space-y-3">
              <div className="w-32 h-3 rounded bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
              <div className="w-full h-4 rounded bg-stone-200/60 dark:bg-white/[0.04] animate-pulse" />
              <div className="w-5/6 h-4 rounded bg-stone-200/60 dark:bg-white/[0.04] animate-pulse" />
            </div>
          </div>

          {/* Right Sidebar (Booking Concierge Card) */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.02] p-6 sm:p-7 space-y-5">
              <div className="w-40 h-6 rounded-full bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
              <div className="w-full h-12 rounded-2xl bg-stone-200/60 dark:bg-white/[0.04] animate-pulse" />
              <div className="w-full h-12 rounded-full bg-stone-200/80 dark:bg-white/[0.07] animate-pulse" />
              <div className="w-3/4 mx-auto h-3 rounded bg-stone-200/50 dark:bg-white/[0.03] animate-pulse" />
            </div>

            <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] p-6 space-y-3">
              <div className="w-36 h-4 rounded bg-stone-200/70 dark:bg-white/[0.06] animate-pulse" />
              <div className="w-full h-4 rounded bg-stone-200/50 dark:bg-white/[0.04] animate-pulse" />
              <div className="w-2/3 h-4 rounded bg-stone-200/50 dark:bg-white/[0.04] animate-pulse" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
