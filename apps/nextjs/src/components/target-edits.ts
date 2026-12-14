import { useSyncExternalStore } from "react";

/**
 * Completed saves per game, shared by the Wishlist price watch and the
 * game's card. Each shows its save result only until either editor completes
 * another save, so the two never contradict each other or revive an old
 * error after the target changes and changes back.
 */
const edits = new Map<number, number>();
const listeners = new Set<() => void>();

/** Records a completed save (success or failure) and returns its number. */
export function recordEdit(steamAppId: number) {
  const next = (edits.get(steamAppId) ?? 0) + 1;
  edits.set(steamAppId, next);
  for (const listener of listeners) listener();
  return next;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The latest completed save for a game; a result is current while equal. */
export function useLatestEdit(steamAppId: number | undefined) {
  return useSyncExternalStore(
    subscribe,
    () => (steamAppId === undefined ? 0 : (edits.get(steamAppId) ?? 0)),
    () => 0,
  );
}
