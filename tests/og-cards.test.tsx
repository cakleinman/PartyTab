import { readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  HomeCard,
  PageCard,
  pageCardFromMetadata,
  renderOgImage,
  TabCard,
  TabNotFoundCard,
  titleFontSize,
} from "@/lib/og/cards";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

async function renderToPng(element: React.ReactElement): Promise<Uint8Array> {
  const res = await renderOgImage(element);
  return new Uint8Array(await res.arrayBuffer());
}

function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// The homepage card was broken in production for three months because nothing
// rendered it before deploy. Satori throws on invalid layouts, so rendering each
// card here is the regression test.
describe("share cards render", () => {
  const cases: [string, React.ReactElement][] = [
    ["home", <HomeCard key="home" />],
    [
      "page",
      <PageCard
        key="page"
        eyebrow="Blog"
        title="How to Split Rent Fairly When Rooms Aren't Equal"
        description="5 fair methods for splitting rent with unequal bedrooms."
      />,
    ],
    [
      "page with very long text",
      <PageCard
        key="long"
        eyebrow="Compare"
        title={"A very long headline that keeps going ".repeat(6)}
        description={"A long description that should be clamped. ".repeat(10)}
      />,
    ],
    [
      "page without description",
      <PageCard key="nodesc" eyebrow="Terms" title="Terms of Service" />,
    ],
    [
      "tab",
      <TabCard key="tab" name="Ski Weekend" people={4} total="$1,436.00" status="1 of 3 paid" />,
    ],
    [
      "tab with long name",
      <TabCard
        key="tablong"
        name="Bachelor party in Scottsdale plus the extra golf day nobody planned"
        people={12}
        total="~$12,480.55"
        status="All even"
      />,
    ],
    ["tab not found", <TabNotFoundCard key="404" />],
  ];

  it.each(cases)(
    "%s renders a 1200x630 PNG",
    async (_name, element) => {
      const png = await renderToPng(element);
      expect(Array.from(png.slice(0, 8))).toEqual(PNG_SIGNATURE);
      expect(pngSize(png)).toEqual({ width: 1200, height: 630 });
      expect(png.byteLength).toBeGreaterThan(10_000);
    },
    30_000,
  );
});

describe("pageCardFromMetadata", () => {
  it("prefers the Open Graph title and description", () => {
    expect(
      pageCardFromMetadata(
        {
          title: "Split Rent Fairly | PartyTab",
          description: "Long meta description",
          openGraph: { title: "How to Split Rent Fairly", description: "Short OG description" },
        },
        "Blog",
      ),
    ).toEqual({
      eyebrow: "Blog",
      title: "How to Split Rent Fairly",
      description: "Short OG description",
    });
  });

  it("falls back to the page title without the site suffix", () => {
    expect(
      pageCardFromMetadata({ title: "Terms of Service | PartyTab", description: "d" }, "Terms"),
    ).toEqual({ eyebrow: "Terms", title: "Terms of Service", description: "d" });
    expect(pageCardFromMetadata({ title: { absolute: "About - PartyTab" } }, "About").title).toBe(
      "About",
    );
  });
});

describe("titleFontSize", () => {
  it("shrinks as titles get longer", () => {
    const sizes = [10, 40, 60, 100].map((n) => titleFontSize("x".repeat(n)));
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });
});

// Every marketing page should get its own titled card, not fall back to the
// homepage card.
describe("marketing pages have a share card", () => {
  const roots = ["app/blog", "app/use-cases", "app/compare"];
  const pageDirs: string[] = [];
  const walk = (dir: string) => {
    if (existsSync(join(dir, "page.tsx"))) pageDirs.push(dir);
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory() && !entry.startsWith("[")) walk(full);
    }
  };
  roots.forEach(walk);

  it.each(pageDirs)("%s/opengraph-image.tsx exists", (dir) => {
    expect(existsSync(join(dir, "opengraph-image.tsx"))).toBe(true);
  });
});
