import { metadata } from "./page";
import { PageCard, pageCardFromMetadata, renderOgImage } from "@/lib/og/cards";
import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/theme";

const card = pageCardFromMetadata(metadata, "PartyTab Pro");

export const alt = card.title;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage(<PageCard {...card} />);
}
