import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/upstash/client", () => ({ getRedis: () => null }));

import {
  adaptPlace,
  fetchNearbyRestaurants,
  isValidPhotoName,
  resolvePhotoUri,
  snapQuery,
} from "../lib/idkyp/places";

function placesPage(n: number, nextPageToken?: string) {
  return {
    places: Array.from({ length: n }, (_, i) => ({
      id: `pl_${nextPageToken ?? "last"}_${i}`,
      displayName: { text: `R${i}` },
      location: { latitude: 40.71 + i * 0.001, longitude: -74.0 },
      types: ["restaurant"],
      photos: [
        { name: `places/pl${i}/photos/a` },
        { name: `places/pl${i}/photos/b` },
        { name: `places/pl${i}/photos/c` },
        { name: `places/pl${i}/photos/d` },
      ],
    })),
    nextPageToken,
  };
}

describe("IDKYP Places cost controls", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    process.env.GOOGLE_PLACES_API_KEY = "test-key";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.IDKYP_PLACES_MAX_PAGES;
  });

  it("makes exactly ONE Google call per uncached search (no details, no photo lookups)", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(placesPage(20, "tok"))));
    const reserveCall = vi.fn().mockResolvedValue(undefined);
    const result = await fetchNearbyRestaurants(
      { center: { lat: 10.1234, lng: 20.1234 }, radiusMiles: 3 },
      { reserveCall },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserveCall).toHaveBeenCalledTimes(1);
    expect(result.restaurants).toHaveLength(20);
    // Photos are lazy proxy URLs, capped at 3 per place
    expect(result.restaurants[0].photos).toHaveLength(3);
    expect(result.restaurants[0].photo.startsWith("/api/idkyp/photo?")).toBe(true);
  });

  it("serves nearby pin moves and radius nudges from cache (no new Google call)", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(placesPage(5))));
    const reserveCall = vi.fn().mockResolvedValue(undefined);
    await fetchNearbyRestaurants({ center: { lat: 30.501, lng: 40.501 }, radiusMiles: 2.5 }, { reserveCall });
    const second = await fetchNearbyRestaurants(
      { center: { lat: 30.503, lng: 40.498 }, radiusMiles: 2.8 },
      { reserveCall },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.mode).toBe("live");
  });

  it("does not call Google when the spend cap refuses", async () => {
    const reserveCall = vi.fn().mockRejectedValue(new Error("budget"));
    await expect(
      fetchNearbyRestaurants({ center: { lat: 50.5, lng: 60.5 }, radiusMiles: 1 }, { reserveCall }),
    ).rejects.toThrow("budget");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only paginates when IDKYP_PLACES_MAX_PAGES allows it", async () => {
    process.env.IDKYP_PLACES_MAX_PAGES = "3";
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(placesPage(20, "p2"))))
      .mockResolvedValueOnce(new Response(JSON.stringify(placesPage(20, "p3"))))
      .mockResolvedValueOnce(new Response(JSON.stringify(placesPage(5))));
    const reserveCall = vi.fn().mockResolvedValue(undefined);
    await fetchNearbyRestaurants({ center: { lat: 1.5, lng: 2.5 }, radiusMiles: 5 }, { reserveCall });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(reserveCall).toHaveBeenCalledTimes(3);
  });

  it("caches resolved photo URIs so repeat views are free", async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ photoUri: "https://lh3.example/x" })),
    );
    const reserveCall = vi.fn().mockResolvedValue(undefined);
    const name = "places/abc/photos/def";
    expect(await resolvePhotoUri(name, { reserveCall })).toBe("https://lh3.example/x");
    expect(await resolvePhotoUri(name, { reserveCall })).toBe("https://lh3.example/x");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserveCall).toHaveBeenCalledTimes(1);
  });

  it("rejects photo names that aren't Places photo resources", async () => {
    expect(isValidPhotoName("places/abc/photos/def")).toBe(true);
    expect(isValidPhotoName("../../v1/places:searchText")).toBe(false);
    expect(isValidPhotoName("places/abc/photos/def?key=x")).toBe(false);
    const reserveCall = vi.fn();
    expect(await resolvePhotoUri("places/a/../b", { reserveCall })).toBeNull();
    expect(reserveCall).not.toHaveBeenCalled();
  });
});

describe("snapQuery", () => {
  it("snaps center to 2 decimals and radius up to a bucket", () => {
    expect(snapQuery({ center: { lat: 40.71283, lng: -74.00597 }, radiusMiles: 2.3 })).toEqual({
      center: { lat: 40.71, lng: -74.01 },
      radiusMiles: 3,
    });
    expect(snapQuery({ center: { lat: 0, lng: 0 }, radiusMiles: 0.1 }).radiusMiles).toBe(1);
    expect(snapQuery({ center: { lat: 0, lng: 0 }, radiusMiles: 30 }).radiusMiles).toBe(30);
  });
});

describe("adaptPlace photos", () => {
  it("uses the cuisine placeholder when a place has no photos", () => {
    const r = adaptPlace(
      { id: "x", displayName: { text: "X" }, location: { latitude: 0, longitude: 0 }, types: [] },
      { lat: 0, lng: 0 },
      1,
    );
    expect(r.photo).toContain("unsplash.com");
    expect(r.photos).toEqual([r.photo]);
  });
});
