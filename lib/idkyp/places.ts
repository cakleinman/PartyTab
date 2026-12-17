import type { LatLng, OpeningPeriod, Restaurant } from "./types";
import {
  distanceMiles,
  estDriveMinutes,
  inferCuisine,
  PHOTO_BY_CUISINE,
  TAGS_BY_CUISINE,
} from "./geo";
import { getRedis } from "@/lib/upstash/client";

export type PlacesQuery = {
  center: LatLng;
  radiusMiles: number;
};

export type PlacesResult = {
  restaurants: Restaurant[];
  mode: "live" | "demo";
};

export type PlacesFetchOptions = {
  /**
   * Called before EVERY billable Google request. Must throw to refuse the
   * call (see lib/idkyp/budget.ts). Required in live mode so no code path can
   * reach Google without passing through the spend cap.
   */
  reserveCall: () => Promise<void>;
};

const MILE_IN_METERS = 1609.344;
const MAX_RESULTS_PER_PAGE = 20;
// Text Search bills per page. 20 results is plenty for a pick-3 game; allow up
// to 3 pages (60 results) only if explicitly configured.
const DEFAULT_MAX_PAGES = 1;
const PHOTO_MAX_HEIGHT_PX = 800;
const MAX_PHOTOS_PER_PLACE = 3;

// Cache grid: snap the search center to ~1.1 km cells (2 decimal places) and
// round the radius UP to a bucket, so dragging the pin around a neighborhood
// or nudging the slider reuses one Google search instead of firing a new one.
const CENTER_DECIMALS = 2;
const RADIUS_BUCKETS_MI = [1, 2, 3, 5, 10, 15, 20, 30];

function maxPages(): number {
  const v = Number(process.env.IDKYP_PLACES_MAX_PAGES);
  return Number.isInteger(v) && v >= 1 && v <= 3 ? v : DEFAULT_MAX_PAGES;
}

export function snapQuery(query: PlacesQuery): PlacesQuery {
  const f = 10 ** CENTER_DECIMALS;
  const radius =
    RADIUS_BUCKETS_MI.find((b) => b >= query.radiusMiles) ??
    RADIUS_BUCKETS_MI[RADIUS_BUCKETS_MI.length - 1];
  return {
    center: {
      lat: Math.round(query.center.lat * f) / f,
      lng: Math.round(query.center.lng * f) / f,
    },
    radiusMiles: radius,
  };
}

// The New Places API emits transient 429 RESOURCE_EXHAUSTED / 5xx UNAVAILABLE
// and recommends exponential backoff. Without it, a single hiccup turns the
// whole search into a user-facing "HTTP 503" (see app/api/idkyp/places/route.ts).
// Failed requests are not billed, so retries don't add cost.
const TRANSIENT_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const PLACES_MAX_ATTEMPTS = 3; // 1 initial + 2 retries
const PLACES_BASE_BACKOFF_MS = 400;
const PLACES_MAX_BACKOFF_MS = 4000;

export function isTransientPlacesStatus(status: number): boolean {
  return TRANSIENT_HTTP_STATUSES.has(status);
}

/**
 * Parse a `Retry-After` header (delta-seconds or HTTP-date) into milliseconds,
 * clamped to [0, PLACES_MAX_BACKOFF_MS]. Returns null when absent/unparseable
 * so the caller falls back to computed backoff.
 */
export function parseRetryAfterMs(header: string | null, nowMs: number): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.min(Number(trimmed) * 1000, PLACES_MAX_BACKOFF_MS);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.min(dateMs - nowMs, PLACES_MAX_BACKOFF_MS));
  }
  return null;
}

/** Exponential backoff with full jitter, capped. Pure given `rand` (0..1). */
export function backoffDelayMs(attempt: number, rand: number = Math.random()): number {
  const exp = Math.min(PLACES_BASE_BACKOFF_MS * 2 ** attempt, PLACES_MAX_BACKOFF_MS);
  return Math.round(exp * (0.5 + rand * 0.5)); // jitter across 50–100% of the window
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * fetch() wrapper that retries transient upstream failures (network errors and
 * 429/5xx) with exponential backoff, honoring `Retry-After` when present.
 * Non-transient responses (e.g. 400/403) and the final attempt return as-is so
 * the caller's existing error handling reports the real status.
 */
async function fetchPlacesWithRetry(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < PLACES_MAX_ATTEMPTS; attempt++) {
    const isLast = attempt === PLACES_MAX_ATTEMPTS - 1;
    try {
      const res = await fetch(url, init);
      if (res.ok || !isTransientPlacesStatus(res.status) || isLast) return res;
      const wait =
        parseRetryAfterMs(res.headers.get("retry-after"), Date.now()) ?? backoffDelayMs(attempt);
      console.warn(
        `[idkyp] Places ${res.status}, retrying in ${wait}ms (attempt ${attempt + 1}/${PLACES_MAX_ATTEMPTS})`,
      );
      await sleep(wait);
    } catch (e) {
      // Network/DNS/abort error — retry unless this was the last attempt.
      lastError = e;
      if (isLast) throw e;
      const wait = backoffDelayMs(attempt);
      console.warn(
        `[idkyp] Places fetch error, retrying in ${wait}ms (attempt ${attempt + 1}/${PLACES_MAX_ATTEMPTS}): ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
      await sleep(wait);
    }
  }
  // Unreachable: the loop either returns or throws on the last attempt.
  throw lastError instanceof Error ? lastError : new Error("Places request failed");
}

const PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.types",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.regularOpeningHours.periods",
  "places.currentOpeningHours.openNow",
  "places.photos.name",
  "places.websiteUri",
].join(",");

export function isPlacesConfigured(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}

export async function demoRestaurants(query: PlacesQuery): Promise<PlacesResult> {
  const { RESTAURANTS } = await import("./data");
  return { restaurants: filterToRadius(RESTAURANTS, query), mode: "demo" };
}

/**
 * Cost model (per cache miss): `maxPages()` Text Search requests (default 1).
 * Nothing else. Photos are NOT resolved here; each photo is a lazy proxy URL
 * (`/api/idkyp/photo`) that costs one Photo request only if a browser
 * actually displays it. There is no per-place Details call.
 */
export async function fetchNearbyRestaurants(
  query: PlacesQuery,
  options: PlacesFetchOptions,
): Promise<PlacesResult> {
  if (!isPlacesConfigured()) return demoRestaurants(query);

  const snapped = snapQuery(query);
  const cached = await readCache(snapped);
  if (cached) return { restaurants: relocate(cached, query.center), mode: "live" };

  // Places API New: Nearby Search caps at 20 results with no pagination.
  // Text Search supports pagination via pageToken, so we use Text Search with
  // a textQuery + locationBias circle.
  const radiusMeters = Math.min(snapped.radiusMiles * MILE_IN_METERS, 50_000);
  const allPlaces: PlaceResponse[] = [];
  const seenIds = new Set<string>();
  let pageToken: string | undefined;
  const pages = maxPages();
  for (let page = 0; page < pages; page++) {
    const requestBody: Record<string, unknown> = {
      textQuery: "restaurants",
      includedType: "restaurant",
      maxResultCount: MAX_RESULTS_PER_PAGE,
      locationBias: {
        circle: {
          center: { latitude: snapped.center.lat, longitude: snapped.center.lng },
          radius: radiusMeters,
        },
      },
    };
    if (pageToken) requestBody.pageToken = pageToken;

    // Spend cap. On page 0 a refusal propagates (caller falls back to demo);
    // on later pages we just keep what we already have.
    try {
      await options.reserveCall();
    } catch (e) {
      if (page === 0) throw e;
      break;
    }

    const res = await fetchPlacesWithRetry("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY!,
        "X-Goog-FieldMask": `${PLACES_FIELD_MASK},nextPageToken`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (page === 0) {
        throw new Error(`Places API ${res.status}: ${body.slice(0, 200)}`);
      }
      // Pagination failure on page 2/3 — keep what we have
      break;
    }

    const data = (await res.json()) as {
      places?: PlaceResponse[];
      nextPageToken?: string;
    };
    for (const p of data.places ?? []) {
      if (!seenIds.has(p.id)) {
        seenIds.add(p.id);
        allPlaces.push(p);
      }
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  const restaurants = allPlaces.map((p, i) => adaptPlace(p, snapped.center, i + 1));
  await writeCache(snapped, restaurants);
  return { restaurants: relocate(restaurants, query.center), mode: "live" };
}

/** Recompute distance/drive time from the user's actual pin (cache is keyed by grid cell). */
function relocate(list: Restaurant[], center: LatLng): Restaurant[] {
  return list.map((r) => {
    const dist = distanceMiles(center, { lat: r.lat, lng: r.lng });
    return { ...r, distance: Math.round(dist * 10) / 10, drive: estDriveMinutes(dist) };
  });
}

function filterToRadius(list: Restaurant[], query: PlacesQuery): Restaurant[] {
  return list
    .map((r, i) => {
      const dist = distanceMiles(query.center, { lat: r.lat, lng: r.lng });
      return {
        ...r,
        id: i + 1,
        distance: Math.round(dist * 10) / 10,
        drive: estDriveMinutes(dist),
      };
    })
    .filter((r) => r.distance <= query.radiusMiles);
}

// ----- Lazy photo proxy -----

const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]{1,256}\/photos\/[A-Za-z0-9_-]{1,1024}$/;

export function isValidPhotoName(name: string): boolean {
  return PHOTO_NAME_RE.test(name);
}

/** Same-origin URL that resolves a Places photo only when the browser loads it. */
export function photoProxyUrl(photoName: string, cuisine: string): string {
  const qs = new URLSearchParams({ name: photoName, c: cuisine });
  return `/api/idkyp/photo?${qs.toString()}`;
}

const PHOTO_URI_TTL_SECONDS = 6 * 60 * 60;
const photoMemoryCache = new Map<string, { uri: string; expiresAt: number }>();

/**
 * Resolve a Places Photo resource name to a Google CDN URL via
 * `skipHttpRedirect=true` (returns JSON with `photoUri` instead of a 302), so
 * the browser loads the image from Google's CDN without seeing our key.
 * Cached so repeat views of the same photo are free.
 */
export async function resolvePhotoUri(
  photoName: string,
  options: PlacesFetchOptions,
): Promise<string | null> {
  if (!isPlacesConfigured() || !isValidPhotoName(photoName)) return null;

  const key = `idkyp:photo:${photoName}`;
  const redis = getRedis();
  if (redis) {
    const hit = await redis.get<string>(key);
    if (hit) return hit;
  } else {
    const mem = photoMemoryCache.get(key);
    if (mem && mem.expiresAt > Date.now()) return mem.uri;
  }

  await options.reserveCall();

  const url = new URL(`https://places.googleapis.com/v1/${photoName}/media`);
  url.searchParams.set("maxHeightPx", String(PHOTO_MAX_HEIGHT_PX));
  url.searchParams.set("skipHttpRedirect", "true");
  const res = await fetch(url.toString(), {
    headers: { "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY! },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { photoUri?: string };
  const uri = data.photoUri ?? null;
  if (!uri) return null;

  if (redis) {
    await redis.set(key, uri, { ex: PHOTO_URI_TTL_SECONDS });
  } else {
    photoMemoryCache.set(key, { uri, expiresAt: Date.now() + PHOTO_URI_TTL_SECONDS * 1000 });
  }
  return uri;
}

// ----- Places API response adapter -----

type PlaceResponse = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  priceLevel?:
    | "PRICE_LEVEL_FREE"
    | "PRICE_LEVEL_INEXPENSIVE"
    | "PRICE_LEVEL_MODERATE"
    | "PRICE_LEVEL_EXPENSIVE"
    | "PRICE_LEVEL_VERY_EXPENSIVE"
    | "PRICE_LEVEL_UNSPECIFIED";
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
    periods?: {
      open?: { day?: number; hour?: number; minute?: number };
      close?: { day?: number; hour?: number; minute?: number };
    }[];
  };
  currentOpeningHours?: { openNow?: boolean };
  photos?: { name: string }[];
  websiteUri?: string;
};

type RawPeriod = NonNullable<NonNullable<PlaceResponse["regularOpeningHours"]>["periods"]>[number];

function adaptPeriods(raw: RawPeriod[] | undefined): OpeningPeriod[] | null {
  if (!raw || raw.length === 0) return null;
  const out: OpeningPeriod[] = [];
  for (const p of raw) {
    if (
      !p.open ||
      typeof p.open.day !== "number" ||
      typeof p.open.hour !== "number"
    ) {
      continue;
    }
    const open = {
      day: p.open.day,
      hour: p.open.hour,
      minute: typeof p.open.minute === "number" ? p.open.minute : 0,
    };
    if (
      !p.close ||
      typeof p.close.day !== "number" ||
      typeof p.close.hour !== "number"
    ) {
      out.push({ open });
      continue;
    }
    out.push({
      open,
      close: {
        day: p.close.day,
        hour: p.close.hour,
        minute: typeof p.close.minute === "number" ? p.close.minute : 0,
      },
    });
  }
  return out.length === 0 ? null : out;
}

const PRICE_LEVEL_MAP: Record<string, number> = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
  PRICE_LEVEL_UNSPECIFIED: 2,
};

export function adaptPlace(p: PlaceResponse, center: LatLng, id: number): Restaurant {
  const lat = p.location?.latitude ?? center.lat;
  const lng = p.location?.longitude ?? center.lng;
  const dist = distanceMiles(center, { lat, lng });
  const cuisine = inferCuisine(p.types ?? []);
  const placeholder = PHOTO_BY_CUISINE[cuisine] ?? PHOTO_BY_CUISINE.Restaurant;
  const photoUrls = (p.photos ?? [])
    .map((ph) => ph.name)
    .filter(isValidPhotoName)
    .slice(0, MAX_PHOTOS_PER_PLACE)
    .map((name) => photoProxyUrl(name, cuisine));
  return {
    id,
    placeId: p.id,
    name: p.displayName?.text ?? "Unknown",
    address: p.formattedAddress ?? "",
    cuisine,
    rating: p.rating ?? 0,
    reviews: p.userRatingCount ?? 0,
    price: p.priceLevel ? (PRICE_LEVEL_MAP[p.priceLevel] ?? 2) : 2,
    distance: Math.round(dist * 10) / 10,
    drive: estDriveMinutes(dist),
    tags: TAGS_BY_CUISINE[cuisine] ?? [],
    lat,
    lng,
    photo: photoUrls[0] ?? placeholder,
    photos: photoUrls.length > 0 ? photoUrls : [placeholder],
    hours: p.regularOpeningHours?.weekdayDescriptions ?? null,
    periods: adaptPeriods(p.regularOpeningHours?.periods),
    openNow: typeof p.currentOpeningHours?.openNow === "boolean" ? p.currentOpeningHours.openNow : null,
    realReviews: null,
    website: Boolean(p.websiteUri),
    websiteUrl: p.websiteUri ?? null,
  };
}

// ----- Cache (Upstash with in-memory fallback) -----

const memoryCache = new Map<string, { restaurants: Restaurant[]; expiresAt: number }>();

function cacheKey(query: PlacesQuery): string {
  const lat = query.center.lat.toFixed(CENTER_DECIMALS);
  const lng = query.center.lng.toFixed(CENTER_DECIMALS);
  const radius = (Math.round(query.radiusMiles * 2) / 2).toFixed(1);
  return `idkyp:places:v2:${lat}:${lng}:${radius}`;
}

function cacheTtlSeconds(): number {
  const v = Number(process.env.IDKYP_PLACES_CACHE_TTL_SECONDS);
  // 6 hours default. Rows hold lazy photo proxy URLs (not short-lived signed
  // CDN URLs), so they stay valid for the whole TTL.
  return Number.isFinite(v) && v > 0 ? v : 6 * 60 * 60;
}

async function readCache(query: PlacesQuery): Promise<Restaurant[] | null> {
  const key = cacheKey(query);
  const redis = getRedis();
  if (redis) {
    const hit = await redis.get<Restaurant[]>(key).catch(() => null);
    return hit ?? null;
  }
  const mem = memoryCache.get(key);
  if (!mem) return null;
  if (mem.expiresAt < Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return mem.restaurants;
}

async function writeCache(query: PlacesQuery, restaurants: Restaurant[]): Promise<void> {
  const key = cacheKey(query);
  const ttl = cacheTtlSeconds();
  const redis = getRedis();
  if (redis) {
    await redis.set(key, restaurants, { ex: ttl });
    return;
  }
  memoryCache.set(key, { restaurants, expiresAt: Date.now() + ttl * 1000 });
}
