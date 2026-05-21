import { drain } from "@/lib/event-bus";

/**
 * Polling endpoint. The browser GETs this every ~500ms.
 * Returns any tool events that accumulated since the last poll, then clears them.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const events = drain();
  return Response.json({ events });
}
