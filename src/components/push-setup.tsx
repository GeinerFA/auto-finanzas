"use client";

import { useEffect, useState } from "react";
import { Icon, Spinner } from "./icons";

type Status = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function PushSetup({ vapidPublicKey }: { vapidPublicKey: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator)) return setStatus("unsupported");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      if (!("PushManager" in window) || !("Notification" in window)) {
        return setStatus(isIOS() && !isStandalone() ? "ios-install" : "unsupported");
      }
      if (Notification.permission === "denied") return setStatus("denied");
      const sub = await reg.pushManager.getSubscription();
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  // El permiso debe pedirse desde un toque (requisito de iOS).
  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setStatus(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("No se pudo guardar la suscripción");
      setStatus("on");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error activando notificaciones");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const res = await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        if (!res.ok) throw new Error("DELETE falló");
        await sub.unsubscribe();
      }
      setStatus("off");
    } catch {
      setError("No se pudieron desactivar las notificaciones. Revisá tu conexión y probá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") return null;

  return (
    <section className="card space-y-2 text-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <Icon name="bell" className={`size-4 ${status === "on" ? "text-good" : "text-brand"}`} />
        Recordatorio de las 8:00 p.m.
      </h2>
      {status === "on" && (
        <div className="flex animate-fade-up items-center justify-between">
          <p className="text-good">Activado en este dispositivo.</p>
          <button onClick={disable} disabled={busy} className="text-muted underline">
            Desactivar
          </button>
        </div>
      )}
      {status === "off" && (
        <button onClick={enable} disabled={busy || !vapidPublicKey} className="btn-primary w-full">
          {busy ? (
            <>
              <Spinner /> Activando…
            </>
          ) : (
            "Activar notificaciones"
          )}
        </button>
      )}
      {status === "ios-install" && (
        <p className="text-muted">
          En iPhone las notificaciones solo funcionan con la app instalada: tocá <strong>Compartir</strong> →{" "}
          <strong>Agregar a pantalla de inicio</strong>, abrila desde ahí y volvé a esta pantalla.
        </p>
      )}
      {status === "denied" && (
        <p className="text-muted">Bloqueaste las notificaciones. Habilitalas en la configuración del navegador o del sistema.</p>
      )}
      {status === "unsupported" && (
        <p className="text-muted">
          Este navegador no soporta notificaciones push. En la Mac usá Chrome o Edge (Safari en Monterey no las soporta).
        </p>
      )}
      {error && <p role="alert" className="text-bad">{error}</p>}
    </section>
  );
}
