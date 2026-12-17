/**
 * IDKYP is parked: off unless NEXT_PUBLIC_IDKYP_ENABLED === "true".
 * NEXT_PUBLIC_ so the client Header can read it too (inlined at build time,
 * so changing it in Vercel requires a redeploy). When off, the page 404s,
 * the nav icon is hidden, and every /api/idkyp/* route 404s before any
 * Google or DB work.
 */
export function isIdkypEnabled(): boolean {
  return process.env.NEXT_PUBLIC_IDKYP_ENABLED === "true";
}
