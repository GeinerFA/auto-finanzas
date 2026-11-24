"use client";

import { useEffect, useRef } from "react";
import { formatCRC } from "@/lib/money";

/**
 * Monto en colones que "cuenta" hasta su valor: desde 0 al aparecer y
 * desde el valor anterior cuando cambia (ej. después de guardar un gasto).
 */
export function AnimatedCRC({ value, className, duration = 900 }: { value: number; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = from.current;
    from.current = value;
    if (start === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = formatCRC(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      el.textContent = formatCRC(Math.round(start + (value - start) * eased));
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
