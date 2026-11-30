/**
 * Module 8 — I17 : webhooks sortants signés (HMAC-SHA256).
 * Émission best-effort : un webhook en échec ne bloque jamais l'action
 * métier ; chaque tentative est journalisée (WebhookDelivery).
 */
import { createHmac } from "node:crypto";
import { db } from "@/shared/database/client";

export type WebhookEvent =
  | "note.created"
  | "note.updated"
  | "note.deleted"
  | "task.created"
  | "task.completed";

export function signWebhookPayload(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

export async function emitWebhookEvent(
  userId: string,
  event: WebhookEvent,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    const hooks = await db.webhook.findMany({ where: { userId, enabled: true } });
    const body = JSON.stringify({ event, at: new Date().toISOString(), data: payload });
    for (const hook of hooks) {
      let events: string[] = [];
      try {
        events = JSON.parse(hook.events) as string[];
      } catch {
        events = [];
      }
      if (!events.includes(event)) continue;
      let status = "failed";
      let httpStatus: number | null = null;
      try {
        const response = await fetch(hook.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-gaia-event": event,
            "x-gaia-signature": `sha256=${signWebhookPayload(hook.secret, body)}`,
          },
          body,
          signal: AbortSignal.timeout(10_000),
        });
        httpStatus = response.status;
        status = response.ok ? "delivered" : "failed";
      } catch {
        status = "failed";
      }
      await db.webhookDelivery
        .create({ data: { webhookId: hook.id, event, status, httpStatus } })
        .catch(() => undefined);
    }
  } catch {
    // Best-effort : les webhooks ne font jamais échouer l'opération.
  }
}
