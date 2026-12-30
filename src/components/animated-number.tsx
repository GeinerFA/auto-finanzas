"use client";

import { useLayoutEffect, useRef } from "react";
import { formatCRC } from "@/lib/money";

/**
 * Monto en colones. Al entrar se muestra directo; si cambia (ej. después de guardar un gasto),
 * cuenta desde lo que se veía hasta el valor nuevo.
 */
export function AnimatedCRC({ value, className, duration = 250 }: { value: number; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const start = shown.current;
    if (!el || start === value) return;
    const show = (v: number) => {
      shown.current = v;
      el.textContent = formatCRC(v);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return show(value);

    show(start);
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duration));
      const eased = 1 - Math.pow(1 - p, 4);
      show(p < 1 ? Math.round(start + (value - start) * eased) : value);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return (
    <span ref={ref} className={className}>
      {formatCRC(value)}
    </span>
  );
}
