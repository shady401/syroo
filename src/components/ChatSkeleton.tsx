export const ChatSkeleton = () => (
  <div
    className="h-[100dvh] w-full bg-black text-white flex overflow-hidden relative"
    aria-busy="true"
    aria-label="Loading Syroo chat"
  >
    <div className="seamless-pattern" />

    {/* Desktop Left Sidebar Skeleton */}
    <aside className="hidden md:flex w-[320px] lg:w-[356px] shrink-0 border-r border-white/10 bg-[#050505] flex-col relative z-10">
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
        <div className="w-24 h-6 rounded-lg bg-white/[0.1] animate-pulse" />
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-white/[0.07] animate-pulse" />
          <div className="w-8 h-8 rounded-lg bg-white/[0.07] animate-pulse" />
        </div>
      </div>

      <div className="p-3 space-y-2.5 border-b border-white/10">
        <div className="h-9 rounded-xl bg-white/[0.06] animate-pulse" />
        <div className="grid grid-cols-3 gap-1.5">
          <div className="h-7 rounded-lg bg-white/[0.1] animate-pulse" />
          <div className="h-7 rounded-lg bg-white/[0.05] animate-pulse" />
          <div className="h-7 rounded-lg bg-white/[0.05] animate-pulse" />
        </div>
      </div>

      <div className="flex-1 p-2 space-y-1.5 overflow-hidden">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl">
            <div className="w-10 h-10 rounded-full bg-white/[0.09] animate-pulse shrink-0" />
            <div className="flex-1 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="w-28 h-3 rounded bg-white/[0.1] animate-pulse" />
                <div className="w-10 h-2.5 rounded bg-white/[0.06] animate-pulse" />
              </div>
              <div className="w-40 h-2.5 rounded bg-white/[0.06] animate-pulse" />
            </div>
          </div>
        ))}
      </div>

      <div className="h-14 px-3 border-t border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-white/[0.1] animate-pulse" />
          <div className="space-y-1.5">
            <div className="w-20 h-3 rounded bg-white/[0.1] animate-pulse" />
            <div className="w-14 h-2.5 rounded bg-white/[0.06] animate-pulse" />
          </div>
        </div>
        <div className="w-8 h-8 rounded-lg bg-white/[0.06] animate-pulse" />
      </div>
    </aside>

    {/* Right Chat Thread Skeleton */}
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10">
      <header className="h-14 flex items-center justify-between gap-2 px-4 bg-black border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/[0.09] border border-white/10 animate-pulse shrink-0" />
          <div className="space-y-1.5 min-w-0">
            <div className="w-28 h-3.5 rounded-md bg-white/[0.12] animate-pulse" />
            <div className="w-20 h-2.5 rounded-md bg-white/[0.07] animate-pulse" />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-white/[0.06] animate-pulse" />
          <div className="w-8 h-8 rounded-lg bg-white/[0.06] animate-pulse" />
          <div className="w-8 h-8 rounded-lg bg-white/[0.06] animate-pulse" />
        </div>
      </header>

      <div className="flex-1 overflow-hidden px-4 py-5 flex flex-col justify-end gap-4">
        <div className="flex justify-center mb-1">
          <div className="w-24 h-4 rounded-full bg-white/[0.06] animate-pulse" />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-end gap-2">
            <div className="w-7 shrink-0" />
            <div className="flex flex-col items-start gap-1 max-w-[76%] sm:max-w-[44%]">
              <div className="w-20 h-2.5 rounded bg-white/[0.07] animate-pulse ml-1" />
              <div className="w-52 sm:w-72 h-10 rounded-2xl rounded-bl-md bg-white/[0.07] border border-white/[0.06] animate-pulse" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div className="w-7 flex items-end pb-0.5 shrink-0">
              <div className="w-6 h-6 rounded-full bg-white/[0.1] animate-pulse" />
            </div>
            <div className="w-40 sm:w-56 h-9 rounded-2xl rounded-tl-md bg-white/[0.07] border border-white/[0.06] animate-pulse" />
          </div>
        </div>

        <div className="flex justify-end">
          <div className="w-48 sm:w-64 h-11 rounded-2xl rounded-br-md bg-white/[0.13] animate-pulse" />
        </div>

        <div className="flex items-end gap-2">
          <div className="w-7 flex items-end pb-0.5 shrink-0">
            <div className="w-6 h-6 rounded-full bg-white/[0.1] animate-pulse" />
          </div>
          <div className="flex flex-col items-start gap-1 max-w-[80%] sm:max-w-[50%]">
            <div className="w-24 h-2.5 rounded bg-white/[0.07] animate-pulse ml-1" />
            <div className="w-60 sm:w-80 h-16 rounded-2xl bg-white/[0.07] border border-white/[0.06] animate-pulse" />
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="w-56 sm:w-72 h-10 rounded-2xl rounded-br-md bg-white/[0.13] animate-pulse" />
          <div className="w-32 sm:w-44 h-9 rounded-2xl rounded-tr-md bg-white/[0.13] animate-pulse" />
        </div>
      </div>

      <div className="px-3 sm:px-4 py-3 bg-black border-t border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 h-11 px-3 rounded-full bg-[#0d0d0d] border border-white/10 max-w-2xl mx-auto">
          <div className="w-7 h-7 rounded-full bg-white/[0.07] animate-pulse shrink-0" />
          <div className="flex-1 flex items-center">
            <div className="w-32 sm:w-44 h-3 rounded-md bg-white/[0.06] animate-pulse" />
          </div>
          <div className="w-7 h-7 rounded-full bg-white/[0.07] animate-pulse shrink-0" />
          <div className="w-7 h-7 rounded-full bg-white/[0.12] animate-pulse shrink-0" />
        </div>
      </div>
    </div>
  </div>
);

export const SettingsSkeleton = () => (
  <div
    className="min-h-screen bg-black text-white"
    aria-busy="true"
    aria-label="Loading settings"
  >
    <header className="fixed top-0 inset-x-0 z-20 h-14 border-b border-white/10 bg-black/95 px-4 sm:px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="w-24 h-7 rounded-lg bg-white/[0.07] animate-pulse" />
        <div className="w-16 h-4 rounded-md bg-white/[0.09] animate-pulse" />
      </div>
      <div className="w-20 h-7 rounded-lg bg-white/[0.07] animate-pulse" />
    </header>

    <div className="pt-14">
      <main className="w-full max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-8">
        <div className="pb-8 border-b border-white/10 space-y-2.5">
          <div className="w-48 h-7 rounded-lg bg-white/[0.1] animate-pulse" />
          <div className="w-72 max-w-full h-4 rounded-md bg-white/[0.06] animate-pulse" />
        </div>

        <div className="p-4 rounded-2xl border border-white/10 bg-[#0a0a0a] flex items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-white/[0.09] animate-pulse shrink-0" />
          <div className="flex-1 space-y-2.5">
            <div className="w-36 h-4 rounded-md bg-white/[0.1] animate-pulse" />
            <div className="w-28 h-3 rounded-md bg-white/[0.06] animate-pulse" />
            <div className="w-28 h-8 rounded-lg bg-white/[0.08] animate-pulse mt-2" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="w-24 h-3 rounded bg-white/[0.07] animate-pulse" />
            <div className="h-11 rounded-xl bg-[#0a0a0a] border border-white/10 animate-pulse" />
          </div>
          <div className="space-y-2">
            <div className="w-20 h-3 rounded bg-white/[0.07] animate-pulse" />
            <div className="h-11 rounded-xl bg-[#0a0a0a] border border-white/10 animate-pulse" />
          </div>
        </div>
      </main>
    </div>
  </div>
);

export const AdminSkeleton = () => (
  <div
    className="min-h-screen bg-black text-white"
    aria-busy="true"
    aria-label="Loading admin console"
  >
    <header className="fixed top-0 inset-x-0 z-20 h-14 border-b border-white/10 bg-black/95 px-4 sm:px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="w-24 h-7 rounded-lg bg-white/[0.07] animate-pulse" />
        <div className="w-28 h-4 rounded-md bg-white/[0.1] animate-pulse" />
      </div>
      <div className="w-20 h-7 rounded-lg bg-white/[0.07] animate-pulse" />
    </header>

    <div className="pt-14 flex">
      <aside className="hidden md:flex w-64 shrink-0 border-r border-white/10 p-5 flex-col gap-2">
        <div className="h-9 rounded-lg bg-white/[0.09] animate-pulse" />
        <div className="h-9 rounded-lg bg-white/[0.05] animate-pulse" />
        <div className="h-9 rounded-lg bg-white/[0.05] animate-pulse" />
      </aside>
      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl bg-[#0a0a0a] border border-white/10 animate-pulse" />
          ))}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl bg-[#0a0a0a] border border-white/10 animate-pulse" />
          ))}
        </div>
      </main>
    </div>
  </div>
);

export const AuthSkeleton = () => (
  <div
    className="min-h-screen w-full bg-black text-white flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden"
    aria-busy="true"
    aria-label="Loading Syroo authentication"
  >
    <div className="seamless-pattern" />

    <div className="w-full max-w-[400px] relative z-10">
      {/* Brand header skeleton */}
      <div className="flex flex-col items-center text-center mb-8 space-y-3.5">
        <div className="h-12 w-36 rounded-xl bg-white/[0.09] animate-pulse" />
        <div className="h-3.5 w-60 rounded-md bg-white/[0.06] animate-pulse" />
      </div>

      {/* Sign In / Create Account card skeleton */}
      <div className="bg-[#0a0a0a] border border-white/15 rounded-2xl p-6 sm:p-7 space-y-5">
        {/* Segmented mode switcher skeleton */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/10">
          <div className="h-8 rounded-lg bg-white/[0.14] animate-pulse" />
          <div className="h-8 rounded-lg bg-white/[0.04] animate-pulse" />
        </div>

        {/* Field 1: Username or Email */}
        <div className="space-y-2">
          <div className="w-28 h-3 rounded bg-white/[0.08] animate-pulse" />
          <div className="w-full h-11 rounded-xl bg-black border border-white/15 animate-pulse" />
        </div>

        {/* Field 2: Password */}
        <div className="space-y-2">
          <div className="w-20 h-3 rounded bg-white/[0.08] animate-pulse" />
          <div className="w-full h-11 rounded-xl bg-black border border-white/15 animate-pulse" />
        </div>

        {/* Submit button skeleton */}
        <div className="w-full h-10 rounded-xl bg-white/[0.16] animate-pulse mt-2" />
      </div>
    </div>
  </div>
);
