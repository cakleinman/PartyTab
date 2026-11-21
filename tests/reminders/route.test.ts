import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/reminders/runner", () => ({
  runReminders: vi.fn().mockResolvedValue({ processed: 0 }),
}));

import { GET, POST } from "@/app/api/reminders/run/route";
import { runReminders } from "@/lib/reminders/runner";

function req(method: string, auth?: string) {
  return new NextRequest("https://partytab.app/api/reminders/run", {
    method,
    headers: auth ? { authorization: auth } : {},
  });
}

describe("/api/reminders/run", () => {
  const original = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = "test-secret";
    vi.mocked(runReminders).mockClear();
  });

  afterEach(() => {
    process.env.CRON_SECRET = original;
  });

  // Vercel Cron calls vercel.json cron paths with GET — without this handler the job 405s daily.
  it("runs reminders on GET with the cron secret", async () => {
    const res = await GET(req("GET", "Bearer test-secret"));
    expect(res.status).toBe(200);
    expect(runReminders).toHaveBeenCalledOnce();
  });

  it("still accepts POST for manual triggers", async () => {
    const res = await POST(req("POST", "Bearer test-secret"));
    expect(res.status).toBe(200);
  });

  it("rejects a missing or wrong secret", async () => {
    expect((await GET(req("GET"))).status).toBe(401);
    expect((await GET(req("GET", "Bearer nope"))).status).toBe(401);
    expect(runReminders).not.toHaveBeenCalled();
  });

  it("fails closed when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("GET", "Bearer test-secret"))).status).toBe(500);
    expect(runReminders).not.toHaveBeenCalled();
  });
});
