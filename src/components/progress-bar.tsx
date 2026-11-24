/** Barra de avance: se llena al aparecer y cambia a ámbar al 80 % y a rojo al 100 %. */
export function ProgressBar({ value, max, delay = 0 }: { value: number; max: number; delay?: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = value >= max ? "bg-bad" : value >= max * 0.8 ? "bg-warn" : "bg-brand";
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full origin-left animate-bar rounded-full transition-[width,background-color] duration-700 ease-(--ease-out-expo) ${color}`}
        style={{ width: `${pct}%`, animationDelay: `${delay}ms` }}
      />
    </div>
  );
}
