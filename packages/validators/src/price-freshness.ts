import { baseTitle, normalizeEditionTitle } from "./edition-match";
import { PRICE_CACHE_TTL_MS } from "./steam-compare";

/** How far ahead of this device's clock a server read time may be. */
export const CLOCK_SKEW_TOLERANCE_MS = 2 * 60_000;

/** Missing or invalid upstream read times cannot support a live claim. */
export function priceFreshness(
  reads:
    | {
        offersCheckedAt?: string | number | null;
        steamCheckedAt?: string | number | null;
      }
    | null
    | undefined,
  now: number,
) {
  const fresh = (at: string | number | null | undefined) => {
    if (at == null) return false;
    const age = now - (typeof at === "number" ? at : Date.parse(at));
    // A device clock a little behind the server makes a fresh read look as if
    // it came from the future; that is still a fresh read.
    return age >= -CLOCK_SKEW_TOLERANCE_MS && age < PRICE_CACHE_TTL_MS;
  };
  const live = fresh(reads?.offersCheckedAt);
  const steam = fresh(reads?.steamCheckedAt);
  return { live, steam, comparison: live && steam };
}

/** A legacy edition title must not silently turn into a base-game target. */
export function needsBaseGameTargetConfirmation(
  savedTitle: string,
  verifiedTitle: string | undefined,
) {
  if (!verifiedTitle) return false;
  const saved = normalizeEditionTitle(savedTitle);
  const verified = normalizeEditionTitle(verifiedTitle);
  return (
    saved !== baseTitle(saved) &&
    verified.length > 0 &&
    verified === baseTitle(verified) &&
    baseTitle(saved) === verified
  );
}
