/**
 * Garde anti double-clic : verrou synchrone (ref) avant le re-render React.
 * Usage :
 *   if (!beginSubmit(lock)) return;
 *   try { ... } finally { endSubmit(lock, setBusy); }
 */
import type { MutableRefObject } from "react";

export function beginSubmit(lock: MutableRefObject<boolean>): boolean {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

export function endSubmit(
  lock: MutableRefObject<boolean>,
  setBusy?: (v: boolean) => void
) {
  lock.current = false;
  setBusy?.(false);
}
