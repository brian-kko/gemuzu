import { baseTitle, normalizeEditionTitle } from "./edition-match";
import { PRICE_CACHE_TTL_MS } from "./steam-compare";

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
    return age >= 0 && age < PRICE_CACHE_TTL_MS;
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
