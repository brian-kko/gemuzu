import { z } from "zod/v4";

const checkedAt = z.number().int().nonnegative();
export const SteamQuoteSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    price: z.number().nonnegative(),
    checkedAt,
  }),
  z.object({ status: z.literal("no-price"), checkedAt }),
  z.object({ status: z.literal("unavailable"), checkedAt }),
]);
export type SteamQuote = z.infer<typeof SteamQuoteSchema>;

const dealMatch = z.object({
  steamAppId: z.number().int().positive().max(2147483647),
  quote: SteamQuoteSchema.optional(),
});
export const SteamDealMatchSchema = z.discriminatedUnion("matchedBy", [
  dealMatch.extend({ matchedBy: z.literal("title") }),
  dealMatch.extend({
    matchedBy: z.literal("edition-package"),
    packageId: z.number().int().positive(),
    baseTitle: z.string().min(1),
  }),
]);
export type SteamDealMatch = z.infer<typeof SteamDealMatchSchema>;

export const SteamLookupStatusSchema = z.enum([
  "matched",
  "pending",
  "failed",
  "none",
]);
export type SteamLookupStatus = z.infer<typeof SteamLookupStatusSchema>;

export const SteamEditionLookupSchema = z.object({
  steamLookupStatus: SteamLookupStatusSchema,
  steamMatch: SteamDealMatchSchema.optional(),
});
export type SteamEditionLookup = z.infer<typeof SteamEditionLookupSchema>;

export const SteamMatchSchema = z.object({
  steamAppId: z.number().int().positive().max(2147483647),
  packageId: z.number().int().positive().optional(),
  price: z.number().nonnegative(),
  matchedBy: z.enum(["title", "edition-package"]),
  /** When the server last read this price from Steam (epoch ms). */
  checkedAt: z.number().int().nonnegative().optional(),
});

/**
 * A Steam edition price older than this is shown as "checked … ago" and never
 * as a saving. Missing `checkedAt` counts as stale.
 */
export const STEAM_MATCH_MAX_AGE_MS = 15 * 60_000;

export const isSteamMatchFresh = (
  match: { checkedAt?: number } | undefined,
  now: number,
) =>
  match?.checkedAt != null && now - match.checkedAt <= STEAM_MATCH_MAX_AGE_MS;
export type SteamMatch = z.infer<typeof SteamMatchSchema>;

export function normalizeEditionTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/[™®'’]/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .split(" ")
    .filter((word) => word && word !== "the")
    .join(" ");
}

export function baseTitle(normalized: string) {
  return normalized.replace(
    /(?:^| )(?:(?:digital deluxe|game of (?:the )?year|deluxe|gold|ultimate|definitive|complete|goty|premium|legendary|standard)(?: edition)?|edition)$/u,
    "",
  );
}

export function normalizeSteamPackageTitle(optionText: string) {
  return normalizeEditionTitle(
    optionText.replace(/\s+-\s+\$[\d,]+(?:\.\d{2})?(?:\s+USD)?\s*$/iu, ""),
  );
}

/**
 * Stores spell one edition several ways ("Deluxe", "Deluxe Edition",
 * "Digital Deluxe Edition"). Takes a normalized title.
 */
export function editionAliasKey(normalized: string) {
  return normalized
    .replace(/\bdigital deluxe\b/gu, "deluxe")
    .replace(/\bedition\b/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function isExactEditionMatch(offerTitle: string, steamTitle: string) {
  const title = normalizeEditionTitle(offerTitle);
  return title.length > 0 && title === normalizeEditionTitle(steamTitle);
}
