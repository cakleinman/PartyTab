import { isIdkypEnabled } from "@/lib/idkyp/flag";
import { withSimpleApiHandler } from "@/lib/api/handler";
import { error, ok } from "@/lib/api/response";
import { throwApiError } from "@/lib/api/errors";
import { getUserFromSession } from "@/lib/api/guards";
import { demoRestaurants, fetchNearbyRestaurants } from "@/lib/idkyp/places";
import { isPlacesBudgetError, reservePlacesCall } from "@/lib/idkyp/budget";
import { getIdkypQuotaInfo } from "@/lib/idkyp/usage";

const MAX_RADIUS_MI = 30;
const MIN_RADIUS_MI = 0.1;

export const POST = withSimpleApiHandler(async (request) => {
  if (!isIdkypEnabled()) throwApiError(404, "not_found", "Not found");
  const user = await getUserFromSession();
  if (!user) throwApiError(401, "unauthorized", "Sign in to search places");

  const body = (await request.json().catch(() => null)) as {
    lat?: unknown;
    lng?: unknown;
    radiusMiles?: unknown;
  } | null;

  if (!body) throwApiError(400, "validation_error", "Body required");
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const radiusMiles = Number(body.radiusMiles);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throwApiError(400, "validation_error", "lat must be -90..90");
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throwApiError(400, "validation_error", "lng must be -180..180");
  }
  if (!Number.isFinite(radiusMiles) || radiusMiles < MIN_RADIUS_MI || radiusMiles > MAX_RADIUS_MI) {
    throwApiError(400, "validation_error", `radiusMiles must be ${MIN_RADIUS_MI}..${MAX_RADIUS_MI}`);
  }

  // Free users who've used their monthly decisions can't keep searching
  // (each search can cost real money).
  const quota = await getIdkypQuotaInfo(user.id);
  if (!quota.unlimited && quota.remaining <= 0) {
    throwApiError(429, "limit_exceeded", `Monthly IDKYP limit reached (${quota.limit}/month)`);
  }

  const query = { center: { lat, lng }, radiusMiles };
  try {
    const result = await fetchNearbyRestaurants(query, {
      reserveCall: () => reservePlacesCall(user.id),
    });
    return ok(result);
  } catch (e) {
    if (isPlacesBudgetError(e)) {
      // Spend cap hit: serve demo data rather than calling Google.
      return ok(await demoRestaurants(query));
    }
    console.error("[idkyp/places] upstream error:", e instanceof Error ? e.message : e);
    return error(503, "service_unavailable", "Restaurant search is temporarily unavailable");
  }
});
