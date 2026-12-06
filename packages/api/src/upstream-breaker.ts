/**
 * CheapShark rate-limit breaker.
 *
 * One 429 pauses every CheapShark request (deals, game lookups, store list)
 * for a cool-down, so a rate limit isn't prolonged by each page load asking
 * again. Callers fall back to Steam meanwhile. When the cool-down ends,
 * exactly one request probes CheapShark; only that probe can close the
 * breaker, so a late answer to a request sent before the 429 can't.
 *
 * Process-local: with several instances sharing egress, each keeps its own.
 */

export const CHEAPSHARK_HOST = "www.cheapshark.com";

const minute = 60_000;
/** Cool-downs without a Retry-After: 15, then 30, then 60 minutes. */
const COOL_DOWNS = [15 * minute, 30 * minute, 60 * minute] as const;
const MAX_JITTER_MS = minute;

interface BreakerState {
  /** Epoch ms until which no request may start; 0 when closed. */
  openUntil: number;
  /** Consecutive 429s (and failed probes) since the breaker last closed. */
  failures: number;
  /** A probe has been admitted and hasn't answered yet. */
  probing: boolean;
}

const state: BreakerState = { openUntil: 0, failures: 0, probing: false };

export const isCheapShark = (url: string) => {
  try {
    return new URL(url).host === CHEAPSHARK_HOST;
  } catch {
    return false;
  }
};

/**
 * Whether a CheapShark request may start now. Returns "probe" when this
 * request is the single one admitted after a cool-down.
 */
export function admitCheapShark(now = Date.now()): "open" | "probe" | false {
  if (state.openUntil === 0) return "open";
  if (now < state.openUntil || state.probing) return false;
  state.probing = true;
  return "probe";
}

/** Seconds or an HTTP date, per RFC 9110; undefined when absent or invalid. */
export function parseRetryAfter(value: string | null, now = Date.now()) {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const at = Date.parse(trimmed);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/** Record a CheapShark answer (or a failed request, status 0). */
export function settleCheapShark(
  admitted: "open" | "probe",
  status: number,
  retryAfter: string | null = null,
  now = Date.now(),
  random = Math.random,
) {
  const probe = admitted === "probe";
  if (probe) state.probing = false;
  const limited = status === 429;
  // A failed probe keeps the breaker open; other failures don't open it.
  if (limited || (probe && !(status >= 200 && status < 300))) {
    state.failures += 1;
    const step = COOL_DOWNS[Math.min(state.failures, COOL_DOWNS.length) - 1];
    const wait =
      parseRetryAfter(retryAfter, now) ??
      (step ?? COOL_DOWNS[0]) + random() * MAX_JITTER_MS;
    state.openUntil = now + wait;
    console.warn(
      `[cheapshark] ${probe ? "probe failed" : "rate limited"} (${status}); pausing requests for ${Math.round(wait / 1000)}s`,
    );
    return;
  }
  if (probe) {
    state.openUntil = 0;
    state.failures = 0;
    console.info("[cheapshark] probe succeeded; requests resume");
  }
}

/**
 * When CheapShark will next be asked (epoch ms) while requests are paused,
 * else null. Clients show it as the next check instead of a futile retry.
 */
export function cheapSharkRetryAt(now = Date.now()) {
  return state.openUntil > now ? state.openUntil : null;
}

/** Tests only: close the breaker. */
export function resetCheapSharkBreaker() {
  state.openUntil = 0;
  state.failures = 0;
  state.probing = false;
}

/** Tests and logs: a copy of the breaker state. */
export const cheapSharkBreakerState = (): Readonly<BreakerState> => ({
  ...state,
});

/**
 * Identify Gemuzu to upstream APIs, with the contact CheapShark asks for.
 * The contact is server-only configuration and never reaches the client.
 */
export function upstreamUserAgent() {
  // An empty value falls back to the repo URL too.
  const contact = process.env.CHEAPSHARK_CONTACT?.trim() ?? "";
  const reach = contact.length > 0 ? contact : undefined;
  return `GemuzuApp/1.0 (${reach ?? "+https://github.com/brian-kko/gemuzu"})`;
}
