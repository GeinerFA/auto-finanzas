"use client";

import { useId, useRef } from "react";
import { SubmitButton } from "./submit-button";

/** Botón que pide confirmación en una ventana antes de enviar una acción que borra o quita algo. */
export function ConfirmButton({
  action,
  fields,
  title,
  message,
  confirmLabel,
  children,
  className,
  ariaLabel,
  tooltip,
  disabled,
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** Datos que viajan como inputs ocultos. */
  fields: Record<string, string | number>;
  title: string;
  message: string;
  confirmLabel: string;
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  tooltip?: string;
  disabled?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  // Se cierra al terminar para que un error de la página no quede tapado por la ventana.
  async function submit(formData: FormData) {
    await action(formData);
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        title={tooltip}
        className={className}
      >
        {children}
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
      >
        <form action={submit} className="space-y-4 p-5">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div className="space-y-1">
            <h2 id={`${id}-title`} className="text-lg font-semibold">
              {title}
            </h2>
            <p id={`${id}-message`} className="text-sm text-muted">
              {message}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost flex-1">
              Cancelar
            </button>
            <SubmitButton className="btn flex-1 border border-bad/30 text-bad hover:bg-bad/10">{confirmLabel}</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
