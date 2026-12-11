// Upload progress text (pure, unit-tested): percent, "28.6 of 46.2 MB" and "about 20s left".

export const STALL_MS = 20_000;

export const mb = (bytes: number) => `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MB`;

export function percent(loaded: number, total: number) {
  if (!(total > 0)) return 0;
  return Math.max(0, Math.min(100, Math.floor((loaded / total) * 100)));
}

/** Time left from the average speed so far. Null until there's enough to estimate. */
export function timeLeft(loaded: number, total: number, elapsedMs: number): string | null {
  if (!(loaded > 0) || !(total > loaded) || elapsedMs < 1500) return null;
  const secs = Math.ceil(((total - loaded) / loaded) * (elapsedMs / 1000));
  if (secs < 5) return "a few seconds left";
  if (secs < 60) return `about ${Math.ceil(secs / 5) * 5}s left`;
  const min = Math.round(secs / 60);
  return `about ${min} min left`;
}

export function progressLine(loaded: number, total: number, elapsedMs: number) {
  const left = timeLeft(loaded, total, elapsedMs);
  return `${mb(loaded).replace(" MB", "")} of ${mb(total)}${left ? ` · ${left}` : ""}`;
}
