import { useSyncExternalStore } from "react";

/**
 * Completed saves per game, shared by the Wishlist price watch and the
 * game's card. Each shows its save result only until either editor completes
 * another save, so the two never contradict each other or revive an old
 * error after the target changes and changes back.
 */
interface GameEdits {
  count: number;
  /** Targets successful saves committed, by save number (undefined: cleared). */
  committed: { edit: number; cents: number | undefined }[];
}
const edits = new Map<number, GameEdits>();
const listeners = new Set<() => void>();

/**
 * Records a completed save (success or failure) and returns its number. A
 * successful save passes the target it committed, in cents.
 */
export function recordEdit(
  steamAppId: number,
  committed?: { cents: number | undefined },
) {
  const previous = edits.get(steamAppId);
  const count = (previous?.count ?? 0) + 1;
  edits.set(steamAppId, {
    count,
    committed: committed
      ? [
          ...(previous?.committed ?? []),
          { edit: count, cents: committed.cents },
        ]
      : (previous?.committed ?? []),
  });
  for (const listener of listeners) listener();
  return count;
}

/** Whether a save completed after save `since` committed exactly `cents`. */
export function committedSince(
  steamAppId: number,
  since: number,
  cents: number,
) {
  return (
    edits
      .get(steamAppId)
      ?.committed.some((save) => save.edit > since && save.cents === cents) ??
    false
  );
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
    () => (steamAppId === undefined ? 0 : (edits.get(steamAppId)?.count ?? 0)),
    () => 0,
  );
}
