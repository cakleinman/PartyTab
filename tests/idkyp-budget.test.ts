import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const counts = new Map<string, number>();
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    idkypPlacesBudget: {
      upsert: vi.fn(async ({ where }: { where: { period: string } }) => {
        const next = (counts.get(where.period) ?? 0) + 1;
        counts.set(where.period, next);
        return { calls: next };
      }),
    },
  },
}));

import {
  PlacesBudgetExceededError,
  budgetPeriodKeys,
  reservePlacesCall,
} from "../lib/idkyp/budget";

const ENV_KEYS = [
  "IDKYP_PLACES_DAILY_CALL_LIMIT",
  "IDKYP_PLACES_MONTHLY_CALL_LIMIT",
  "IDKYP_PLACES_USER_DAILY_CALL_LIMIT",
];

describe("reservePlacesCall", () => {
  beforeEach(() => counts.clear());
  afterEach(() => ENV_KEYS.forEach((k) => delete process.env[k]));

  it("keys periods by UTC day, month, and user-day", () => {
    const keys = budgetPeriodKeys("u1", new Date("2026-12-17T23:30:00Z"));
    expect(keys).toEqual({
      day: "day:2026-12-17",
      month: "month:2026-12",
      user: "user:u1:2026-12-17",
    });
  });

  it("refuses once the per-user daily limit is exceeded", async () => {
    process.env.IDKYP_PLACES_USER_DAILY_CALL_LIMIT = "2";
    await reservePlacesCall("u1");
    await reservePlacesCall("u1");
    await expect(reservePlacesCall("u1")).rejects.toBeInstanceOf(PlacesBudgetExceededError);
    // A different user is unaffected
    await expect(reservePlacesCall("u2")).resolves.toBeUndefined();
  });

  it("refuses once the global daily limit is exceeded across users", async () => {
    process.env.IDKYP_PLACES_DAILY_CALL_LIMIT = "2";
    await reservePlacesCall("a");
    await reservePlacesCall("b");
    await expect(reservePlacesCall("c")).rejects.toMatchObject({ scope: "day" });
  });

  it("refuses once the monthly limit is exceeded", async () => {
    process.env.IDKYP_PLACES_MONTHLY_CALL_LIMIT = "1";
    await reservePlacesCall("a");
    await expect(reservePlacesCall("b")).rejects.toMatchObject({ scope: "month" });
  });

  it("treats a limit of 0 as a kill switch without touching the DB", async () => {
    process.env.IDKYP_PLACES_DAILY_CALL_LIMIT = "0";
    await expect(reservePlacesCall("a")).rejects.toBeInstanceOf(PlacesBudgetExceededError);
    expect(counts.size).toBe(0);
  });
});
