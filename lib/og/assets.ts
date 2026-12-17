import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { OG_FONT_BODY, OG_FONT_DISPLAY } from "@/lib/og/theme";

type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 600 | 700;
  style: "normal";
};

export type OgAssets = { fonts: OgFont[]; pizzaSrc: string };

// Static WOFF files (satori can't read WOFF2 or variable fonts). Same families
// the site loads via next/font: Space Grotesk (display) and Work Sans (body).
const FONT_FILES = [
  { name: OG_FONT_DISPLAY, file: "space-grotesk-latin-500-normal.woff", weight: 500 },
  { name: OG_FONT_DISPLAY, file: "space-grotesk-latin-700-normal.woff", weight: 700 },
  { name: OG_FONT_BODY, file: "work-sans-latin-400-normal.woff", weight: 400 },
  { name: OG_FONT_BODY, file: "work-sans-latin-600-normal.woff", weight: 600 },
] as const;

const ASSET_DIR = join(process.cwd(), "assets/og");

let pending: Promise<OgAssets> | null = null;
let loaded: OgAssets | null = null;

export function loadOgAssets(): Promise<OgAssets> {
  pending ??= (async () => {
    const [fonts, pizza] = await Promise.all([
      Promise.all(
        FONT_FILES.map(async ({ name, file, weight }) => {
          const buf = await readFile(join(ASSET_DIR, "fonts", file));
          const data = buf.buffer.slice(
            buf.byteOffset,
            buf.byteOffset + buf.byteLength,
          ) as ArrayBuffer;
          return { name, data, weight, style: "normal" as const };
        }),
      ),
      // The pepperoni pizza from public/icon-512.png with its background removed.
      readFile(join(ASSET_DIR, "pizza.png")),
    ]);
    loaded = { fonts, pizzaSrc: `data:image/png;base64,${pizza.toString("base64")}` };
    return loaded;
  })().catch((err) => {
    pending = null;
    throw err;
  });
  return pending;
}

/** Synchronous access for card components; renderOgImage() loads assets first. */
export function ogAssets(): OgAssets {
  if (!loaded) throw new Error("OG assets not loaded: render cards through renderOgImage()");
  return loaded;
}
