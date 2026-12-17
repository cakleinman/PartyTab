import { prisma } from "@/lib/db/prisma";

/**
 * Hard spend cap for Google Places.
 *
 * Every billable Google call (Text Search page, Photo media lookup) must first
 * reserve a slot with `reservePlacesCall()`. Counters live in Postgres so the
 * cap holds across all serverless instances (an in-memory counter would reset
 * per Vercel instance and cap nothing). The increment is atomic; if the new
 * count exceeds any limit we refuse and the caller degrades gracefully (demo
 * data / placeholder photo) instead of calling Google.
 *
 * Defaults are deliberately tight. Raise them with env vars if needed.
 */

export class PlacesBudgetExceededError extends Error {
  constructor(public readonly scope: "day" | "month" | "user") {
    super(`IDKYP Places budget exceeded (${scope})`);
    this.name = "PlacesBudgetExceededError";
  }
}

export const DEFAULT_DAILY_LIMIT = 100;
export const DEFAULT_MONTHLY_LIMIT = 1000;
export const DEFAULT_PER_USER_DAILY_LIMIT = 40;

function envLimit(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const v = Number(raw);
  // 0 is allowed and means "never call Google" (kill switch).
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

export function getPlacesBudgetLimits() {
  return {
    day: envLimit("IDKYP_PLACES_DAILY_CALL_LIMIT", DEFAULT_DAILY_LIMIT),
    month: envLimit("IDKYP_PLACES_MONTHLY_CALL_LIMIT", DEFAULT_MONTHLY_LIMIT),
    user: envLimit("IDKYP_PLACES_USER_DAILY_CALL_LIMIT", DEFAULT_PER_USER_DAILY_LIMIT),
  };
}

export function budgetPeriodKeys(userId: string, now: Date = new Date()) {
  const iso = now.toISOString(); // UTC
  const day = iso.slice(0, 10);
  const month = iso.slice(0, 7);
  return {
    day: `day:${day}`,
    month: `month:${month}`,
    user: `user:${userId}:${day}`,
  };
}

async function increment(period: string): Promise<number> {
  const row = await prisma.idkypPlacesBudget.upsert({
    where: { period },
    create: { period, calls: 1 },
    update: { calls: { increment: 1 } },
    select: { calls: true },
  });
  return row.calls;
}

/**
 * Reserve one billable Google Places call for `userId`.
 * Throws PlacesBudgetExceededError when any cap would be exceeded.
 * Fails closed: if the counter can't be written, the call is refused.
 */
export async function reservePlacesCall(userId: string, now: Date = new Date()): Promise<void> {
  const limits = getPlacesBudgetLimits();
  const keys = budgetPeriodKeys(userId, now);

  // Per-user first so one user hammering the feature can't burn the global budget.
  const order = ["user", "day", "month"] as const;
  for (const scope of order) {
    if (limits[scope] === 0) throw new PlacesBudgetExceededError(scope);
  }
  for (const scope of order) {
    const count = await increment(keys[scope]);
    if (count > limits[scope]) {
      console.warn(`[idkyp] Places budget exceeded: ${scope} (${count}/${limits[scope]})`);
      throw new PlacesBudgetExceededError(scope);
    }
  }
}

export function isPlacesBudgetError(e: unknown): e is PlacesBudgetExceededError {
  return e instanceof PlacesBudgetExceededError;
}
