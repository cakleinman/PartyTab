-- CreateTable
CREATE TABLE "idkyp_places_budget" (
    "period" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idkyp_places_budget_pkey" PRIMARY KEY ("period")
);

-- ============================================================================
-- ROW LEVEL SECURITY (deny-all on anon + authenticated)
-- ============================================================================

ALTER TABLE "idkyp_places_budget" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "idkyp_places_budget" FORCE ROW LEVEL SECURITY;

CREATE POLICY "deny_anon_idkyp_places_budget" ON "idkyp_places_budget"
  FOR ALL TO anon USING (false);

CREATE POLICY "deny_authenticated_idkyp_places_budget" ON "idkyp_places_budget"
  FOR ALL TO authenticated USING (false);
