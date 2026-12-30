"use client";

import { useEffect, useState } from "react";

const VISIBLE_MS = 2000;

/** Aviso flotante de éxito. Cada `savedAt` nuevo lo mantiene visible y vuelve a dibujar el check. */
export function SuccessToast({ message, savedAt }: { message: string; savedAt: number }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setOpen(true);
    const timer = setTimeout(() => setOpen(false), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [savedAt]);

  return (
    <div
      role="status"
      data-open={open}
      className="toast pointer-events-none fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 z-50 flex items-center gap-2 rounded-full border border-good/30 bg-card px-4 py-2.5 text-sm font-medium shadow-xl shadow-black/10"
    >
      <span className="flex size-6 items-center justify-center rounded-full bg-good text-white">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path key={savedAt} d="M5 12.5 10 17.5 19 7" strokeDasharray="24" className="animate-draw" />
        </svg>
      </span>
      {message}
    </div>
  );
}
