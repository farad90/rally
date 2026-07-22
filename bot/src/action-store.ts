/**
 * Telegram callback_data is capped at 64 bytes, too short to carry two
 * UUIDs (e.g. stageId + entryId for the leave toggle). Rather than
 * inventing a compact id encoding, this is a short-lived in-process
 * correlation map — fine for a single long-running bot process, not a
 * durable store (a restart drops pending actions, which just means the
 * button silently goes stale — acceptable for a same-session UI action).
 */
const store = new Map<string, unknown>();
let counter = 0;
const TTL_MS = 10 * 60_000;

export function storeAction<T>(data: T): string {
  const id = `a${counter++}`;
  store.set(id, data);
  const timer = setTimeout(() => store.delete(id), TTL_MS);
  timer.unref?.();
  return id;
}

export function getAction<T>(id: string): T | undefined {
  return store.get(id) as T | undefined;
}
