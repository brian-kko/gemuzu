import { createEnv } from "@t3-oss/env-core";
import { z } from "zod/v4";

const optionalCredential = z
  .string()
  .optional()
  .transform((value) => value || undefined);

export function authEnv() {
  return createEnv({
    server: {
      AUTH_DISCORD_ID: z.string().min(1),
      AUTH_DISCORD_SECRET: z.string().min(1),
      // Optional: Google sign-in appears only when both are set. Empty means
      // unset (.env.example's AUTH_GOOGLE_ID='', the e2e server).
      AUTH_GOOGLE_ID: optionalCredential,
      AUTH_GOOGLE_SECRET: optionalCredential,
      AUTH_SECRET:
        process.env.NODE_ENV === "production"
          ? z.string().min(1)
          : z.string().min(1).optional(),
      NODE_ENV: z.enum(["development", "production"]).optional(),
    },
    runtimeEnv: process.env,
    skipValidation:
      !!process.env.CI || process.env.npm_lifecycle_event === "lint",
  });
}
