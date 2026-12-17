/**
 * Generated share cards (Open Graph / Twitter images), rendered with next/og.
 *
 * Satori rules to keep in mind when editing (breaking them fails the render):
 *  - any element with more than one child needs an explicit `display: "flex"`
 *    (or "none"); text plus an `{expression}` counts as two children, so build
 *    strings with template literals instead;
 *  - only static WOFF/TTF fonts, loaded in lib/og/assets.ts;
 *  - no emoji (no emoji font is loaded).
 * tests/og-cards.test.ts renders every card so a broken one fails CI, and the
 * static cards are prerendered by `next build`.
 */
import type { ReactElement } from "react";
import type { Metadata } from "next";
import { ImageResponse } from "next/og";

import { loadOgAssets, ogAssets } from "@/lib/og/assets";
import { OG_COLORS as C, OG_FONT_BODY, OG_FONT_DISPLAY, OG_SIZE, SITE_HOST } from "@/lib/og/theme";

export async function renderOgImage(element: ReactElement): Promise<ImageResponse> {
  const { fonts } = await loadOgAssets();
  return new ImageResponse(element, { ...OG_SIZE, fonts });
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** The pepperoni pizza mark (public/icon-512.png). */
function Logo({ size, rotate = 0 }: { size: number; rotate?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- satori renders <img>, not next/image
    <img
      src={ogAssets().pizzaSrc}
      width={size}
      height={size}
      alt=""
      style={{ width: size, height: size, transform: `rotate(${rotate}deg)` }}
    />
  );
}

function Wordmark({ size = 34 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.4) }}>
      <Logo size={Math.round(size * 1.35)} />
      <div
        style={{
          display: "flex",
          fontFamily: OG_FONT_DISPLAY,
          fontWeight: 700,
          fontSize: size,
          color: C.ink900,
          letterSpacing: "-0.02em",
        }}
      >
        PartyTab
      </div>
    </div>
  );
}

function Pill({ text, tone = "teal" }: { text: string; tone?: "teal" | "solid" }) {
  return (
    <div
      style={{
        display: "flex",
        padding: "8px 18px",
        borderRadius: 999,
        fontFamily: OG_FONT_BODY,
        fontWeight: 600,
        fontSize: 20,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        background: tone === "solid" ? C.teal600 : C.teal100,
        color: tone === "solid" ? C.white : C.teal800,
      }}
    >
      {text}
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: C.sand50,
        fontFamily: OG_FONT_BODY,
        color: C.ink900,
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  );
}

/** Title size that keeps long headlines inside three lines. */
export function titleFontSize(title: string): number {
  const n = title.length;
  if (n <= 28) return 84;
  if (n <= 48) return 72;
  if (n <= 70) return 62;
  return 54;
}

// ---------------------------------------------------------------------------
// Home card: headline + a mock of a settled tab
// ---------------------------------------------------------------------------

const MOCK_PEOPLE = [
  { initials: "SK", bg: C.teal600 },
  { initials: "AJ", bg: "#d4a853" },
  { initials: "MR", bg: C.orange600 },
  { initials: "JL", bg: C.ink700 },
];

const MOCK_EXPENSES = [
  { label: "Cabin rental", who: "Sam paid", amount: "$1,080.00" },
  { label: "Lift tickets", who: "Alex paid", amount: "$356.00" },
  { label: "Groceries", who: "Maya paid", amount: "$142.80" },
];

const MOCK_TRANSFERS = [
  { from: "Jordan", to: "Sam", amount: "$394.70" },
  { from: "Maya", to: "Sam", amount: "$251.90" },
];

function MockTab() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 440,
        padding: "30px 32px",
        borderRadius: 32,
        background: C.white,
        border: `2px solid ${C.sand200}`,
        boxShadow: "0 30px 60px rgba(27, 26, 24, 0.14)",
        transform: "rotate(2deg)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: OG_FONT_DISPLAY,
              fontWeight: 700,
              fontSize: 32,
              letterSpacing: "-0.02em",
            }}
          >
            Ski Weekend
          </div>
          <div style={{ display: "flex", fontSize: 18, color: C.ink500, marginTop: 2 }}>
            4 people · $1,578.80
          </div>
        </div>
        <div style={{ display: "flex" }}>
          {MOCK_PEOPLE.map((p, i) => (
            <div
              key={p.initials}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 40,
                height: 40,
                marginLeft: i === 0 ? 0 : -10,
                borderRadius: 999,
                border: `3px solid ${C.white}`,
                background: p.bg,
                color: C.white,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {p.initials}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
        {MOCK_EXPENSES.map((e) => (
          <div
            key={e.label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "11px 0",
              borderTop: `1px solid ${C.sand100}`,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 20, fontWeight: 600 }}>{e.label}</div>
              <div style={{ display: "flex", fontSize: 15, color: C.ink500 }}>{e.who}</div>
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: OG_FONT_DISPLAY,
                fontWeight: 500,
                fontSize: 21,
              }}
            >
              {e.amount}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 12,
          padding: "16px 18px",
          borderRadius: 20,
          background: C.teal50,
          border: `1px solid ${C.teal100}`,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 14,
            fontWeight: 600,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: C.teal700,
            marginBottom: 6,
          }}
        >
          Settle up · 2 payments
        </div>
        {MOCK_TRANSFERS.map((t) => (
          <div
            key={t.from}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "5px 0",
            }}
          >
            <div style={{ display: "flex", fontSize: 19, color: C.ink700 }}>
              {`${t.from}  →  ${t.to}`}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  fontFamily: OG_FONT_DISPLAY,
                  fontWeight: 700,
                  fontSize: 20,
                  color: C.teal700,
                }}
              >
                {t.amount}
              </div>
              <div
                style={{
                  display: "flex",
                  padding: "3px 10px",
                  borderRadius: 999,
                  background: C.teal600,
                  color: C.white,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Venmo
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomeCard() {
  return (
    <Frame>
      {/* Soft brand shape behind the mock */}
      <div
        style={{
          position: "absolute",
          right: -140,
          top: -120,
          width: 720,
          height: 720,
          borderRadius: 999,
          background: C.teal100,
          opacity: 0.55,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 650,
          padding: "60px 0 58px 72px",
        }}
      >
        <Wordmark />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: OG_FONT_DISPLAY,
              fontWeight: 700,
              fontSize: 72,
              lineHeight: 1.04,
              letterSpacing: "-0.035em",
            }}
          >
            <div style={{ display: "flex" }}>Split group</div>
            <div style={{ display: "flex" }}>expenses.</div>
            <div style={{ display: "flex", color: C.teal600 }}>No app</div>
            <div style={{ display: "flex", color: C.teal600 }}>required.</div>
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 22,
              fontSize: 25,
              lineHeight: 1.4,
              color: C.ink700,
              maxWidth: 520,
            }}
          >
            Track who paid what, then settle up in as few payments as possible.
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Pill text="Free" tone="solid" />
          <div style={{ display: "flex", fontSize: 22, color: C.ink500 }}>
            {`Works in any browser · ${SITE_HOST}`}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingRight: 40,
        }}
      >
        <MockTab />
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Page card: blog posts, use cases, comparisons and other marketing pages
// ---------------------------------------------------------------------------

export type PageCardProps = { eyebrow: string; title: string; description?: string };

function Clamp({
  children,
  lines,
  style,
}: {
  children: string;
  lines: number;
  style: React.CSSProperties;
}) {
  return (
    <div style={{ display: "block", lineClamp: lines, overflow: "hidden", ...style }}>
      {children}
    </div>
  );
}

export function PageCard({ eyebrow, title, description }: PageCardProps) {
  return (
    <Frame>
      {/* Oversized mark bleeding off the bottom-right corner */}
      <div style={{ display: "flex", position: "absolute", right: -190, bottom: -170 }}>
        <Logo size={440} rotate={-12} />
      </div>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 14,
          background: C.teal600,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          padding: "60px 80px 56px 86px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark size={30} />
          <Pill text={eyebrow} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 880 }}>
          <Clamp
            lines={3}
            style={{
              fontFamily: OG_FONT_DISPLAY,
              fontWeight: 700,
              fontSize: titleFontSize(title),
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: C.ink900,
            }}
          >
            {title}
          </Clamp>
          {description ? (
            <Clamp
              lines={2}
              style={{
                marginTop: 22,
                fontSize: 28,
                lineHeight: 1.4,
                color: C.ink500,
                maxWidth: 800,
              }}
            >
              {description}
            </Clamp>
          ) : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24 }}>
          <div style={{ display: "flex", fontWeight: 600, color: C.teal700 }}>{SITE_HOST}</div>
          <div style={{ display: "flex", color: C.ink500 }}>
            · Split group expenses. No app required.
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** Pulls the card text out of a page's `metadata` export. */
export function pageCardFromMetadata(metadata: Metadata, eyebrow: string): PageCardProps {
  const og = metadata.openGraph;
  const pick = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  const rawTitle =
    pick(og?.title) ??
    pick(metadata.title) ??
    (metadata.title && typeof metadata.title === "object" && "absolute" in metadata.title
      ? pick(metadata.title.absolute)
      : undefined) ??
    "PartyTab";
  const title = rawTitle.replace(/\s*[|·–-]\s*PartyTab\s*$/i, "");
  const description = pick(og?.description) ?? pick(metadata.description);
  return { eyebrow, title, description };
}

// ---------------------------------------------------------------------------
// Tab card: public /share/[token] summaries
// ---------------------------------------------------------------------------

export type TabCardProps = {
  name: string;
  people: number;
  total: string;
  status: string;
};

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        padding: "22px 30px",
        borderRadius: 24,
        background: accent ? C.teal600 : C.white,
        border: accent ? `2px solid ${C.teal600}` : `2px solid ${C.sand200}`,
        minWidth: 230,
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 17,
          fontWeight: 600,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: accent ? C.teal100 : C.ink500,
        }}
      >
        {label}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 6,
          fontFamily: OG_FONT_DISPLAY,
          fontWeight: 700,
          fontSize: 44,
          letterSpacing: "-0.02em",
          color: accent ? C.white : C.ink900,
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function TabCard({ name, people, total, status }: TabCardProps) {
  return (
    <Frame>
      <div style={{ display: "flex", position: "absolute", right: -190, bottom: -170 }}>
        <Logo size={440} rotate={-12} />
      </div>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 14,
          background: C.teal600,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          padding: "60px 80px 56px 86px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark size={30} />
          <Pill text="Shared tab" />
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Clamp
            lines={2}
            style={{
              fontFamily: OG_FONT_DISPLAY,
              fontWeight: 700,
              fontSize: name.length <= 22 ? 88 : 68,
              lineHeight: 1.05,
              letterSpacing: "-0.03em",
              maxWidth: 860,
            }}
          >
            {name}
          </Clamp>
          <div style={{ display: "flex", gap: 20, marginTop: 34 }}>
            <Stat label="Total" value={total} accent />
            <Stat label="People" value={String(people)} />
            <Stat label="Status" value={status} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24 }}>
          <div style={{ display: "flex", fontWeight: 600, color: C.teal700 }}>{SITE_HOST}</div>
          <div style={{ display: "flex", color: C.ink500 }}>
            · Split group expenses. No app required.
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function TabNotFoundCard() {
  return (
    <PageCard
      eyebrow="Shared tab"
      title="This tab isn't shared anymore"
      description="Start your own tab on PartyTab. It's free and works in any browser."
    />
  );
}
