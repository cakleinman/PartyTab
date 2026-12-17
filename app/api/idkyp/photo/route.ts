import { NextResponse } from "next/server";
import { getUserFromSession } from "@/lib/api/guards";
import { isValidPhotoName, resolvePhotoUri } from "@/lib/idkyp/places";
import { reservePlacesCall } from "@/lib/idkyp/budget";
import { PHOTO_BY_CUISINE } from "@/lib/idkyp/geo";
import { isIdkypEnabled } from "@/lib/idkyp/flag";

/**
 * Lazy Places photo proxy. Restaurant cards point their <img>/background at
 * this URL, so a Google Photo request (billable) happens only when a photo is
 * actually displayed, and only within the spend cap. Any failure — not signed
 * in, invalid name, budget exhausted, upstream error — redirects to the free
 * cuisine placeholder, never an error image.
 */
export async function GET(request: Request) {
  if (!isIdkypEnabled()) return new NextResponse(null, { status: 404 });
  const url = new URL(request.url);
  const name = url.searchParams.get("name") ?? "";
  const cuisine = url.searchParams.get("c") ?? "";
  const placeholder = PHOTO_BY_CUISINE[cuisine] ?? PHOTO_BY_CUISINE.Restaurant;

  let target = placeholder;
  try {
    const user = await getUserFromSession();
    if (user && isValidPhotoName(name)) {
      const uri = await resolvePhotoUri(name, { reserveCall: () => reservePlacesCall(user.id) });
      if (uri) target = uri;
    }
  } catch (e) {
    console.warn("[idkyp/photo] falling back to placeholder:", e instanceof Error ? e.message : e);
  }

  const res = NextResponse.redirect(target, 302);
  // Let the browser reuse the redirect so re-renders don't hit us (or Google) again.
  res.headers.set(
    "Cache-Control",
    target === placeholder ? "private, max-age=300" : "private, max-age=3600",
  );
  return res;
}
