/** Barra de avance: cambia a ámbar al 80 % y a rojo al 100 %. Solo se mueve cuando cambia el valor. */
export function ProgressBar({ value, max }: { value: number; max: number }) {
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
        className={`h-full rounded-full transition-[transform,background-color] duration-250 ease-(--ease-out-expo) ${color}`}
        style={{ transform: `translateX(${pct - 100}%)` }}
      />
    </div>
  );
}
