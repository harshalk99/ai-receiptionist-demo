/**
 * Simple in-memory event queue for tool call visualization.
 * API routes call `emit()` when ElevenLabs webhooks hit them.
 * The /api/events endpoint returns and drains pending events.
 *
 * Uses globalThis so all Next.js server modules share the same queue.
 */

export type ToolEventPayload = {
  type: "tool_start" | "tool_done" | "tool_error";
  tool: string;
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
  date?: string;
};

const GLOBAL_KEY = "__bright_smile_event_queue__";

function getQueue(): ToolEventPayload[] {
  if (!(globalThis as Record<string, unknown>)[GLOBAL_KEY]) {
    (globalThis as Record<string, unknown>)[GLOBAL_KEY] = [] as ToolEventPayload[];
  }
  return (globalThis as Record<string, unknown>)[GLOBAL_KEY] as ToolEventPayload[];
}

/** Push a new event onto the queue. Called from API routes. */
export function emit(event: ToolEventPayload) {
  const queue = getQueue();
  queue.push(event);
  // Cap at 100 events to prevent memory leaks if nobody polls
  if (queue.length > 100) queue.splice(0, queue.length - 100);
}

/** Drain and return all pending events. Called from /api/events GET handler. */
export function drain(): ToolEventPayload[] {
  const queue = getQueue();
  const events = [...queue];
  queue.length = 0; // clear
  return events;
}
