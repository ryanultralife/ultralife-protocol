/**
 * Short git SHA for footer and LLM discovery docs.
 *
 * Vercel provides VERCEL_GIT_COMMIT_SHA at build time. next.config.mjs
 * copies the first 7 characters into NEXT_PUBLIC_GIT_COMMIT so the same
 * value is available in client and server bundles and cannot go stale
 * between deploys. Local/dev builds fall back to "dev".
 */
export const GIT_COMMIT_SHORT = (
  process.env.NEXT_PUBLIC_GIT_COMMIT ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  ''
).slice(0, 7) || 'dev';
