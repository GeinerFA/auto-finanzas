"use client";

import { useLinkStatus } from "next/link";

/** Marca el enlace tocado mientras carga su destino. Va dentro de un `<Link>` con `relative`. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending}
      className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-brand/20 transition-opacity duration-150 ${
        pending ? "opacity-100" : "opacity-0"
      }`}
    />
  );
}
