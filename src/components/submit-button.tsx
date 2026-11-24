"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "./icons";

/** Botón de envío para formularios con Server Actions: muestra un spinner mientras se procesa. */
export function SubmitButton({
  children,
  className = "btn-primary w-full",
  pendingText,
  name,
  value,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  name?: string;
  value?: string | number;
  ariaLabel?: string;
}) {
  const { pending, data } = useFormStatus();
  // Si el formulario tiene varios botones (name/value), solo el tocado muestra el spinner.
  const mine = pending && (name === undefined || data?.get(name) === String(value));
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-label={ariaLabel}
      aria-busy={mine}
      className={className}
    >
      {mine ? (
        <>
          <Spinner />
          {pendingText ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}
