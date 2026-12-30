/** Silueta de una página (encabezado + tarjetas) mientras llegan los datos. */
export function PageSkeleton() {
  return (
    // Aparece con un pequeño retraso para que no parpadee cuando la página responde rápido.
    <div role="status" className="animate-skeleton space-y-4">
      <span className="sr-only">Cargando…</span>
      <div className="flex h-11 items-center">
        <div className="h-6 w-40 rounded-lg bg-line" />
      </div>
      {["h-32", "h-20", "h-56"].map((height) => (
        <div key={height} className={`card space-y-3 ${height}`}>
          <div className="h-3 w-24 rounded-full bg-line" />
          <div className="h-6 w-36 rounded-lg bg-line" />
        </div>
      ))}
    </div>
  );
}
