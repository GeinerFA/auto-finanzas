import "server-only";
import { eq } from "drizzle-orm";
import * as webpush from "web-push";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** web-push exige "mailto:correo" o una URL https. Si viene solo el correo, se le agrega "mailto:". */
export function normalizeVapidSubject(raw: string): string {
  const s = raw.trim();
  if (/^(mailto:|https:\/\/)/i.test(s)) return s;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return `mailto:${s}`;
  throw new Error("VAPID_SUBJECT debe ser mailto:tu-correo@ejemplo.com");
}

let configured = false;
function configure() {
  if (configured) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) throw new Error("Faltan las llaves VAPID");
  webpush.setVapidDetails(normalizeVapidSubject(subject), pub, priv);
  configured = true;
}

/** Envía a todas las suscripciones; borra las que ya no existen (404/410). */
export async function sendToAll(payload: PushPayload): Promise<{ sent: number; removed: number; failed: number }> {
  configure();
  const subs = await db.select().from(pushSubscriptions);
  let sent = 0;
  let removed = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 4, urgency: "normal" },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
          removed++;
        } else {
          failed++;
          console.error("push error", status, err);
        }
      }
    }),
  );

  return { sent, removed, failed };
}
