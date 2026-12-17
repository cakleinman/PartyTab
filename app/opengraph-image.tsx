import { HomeCard, renderOgImage } from "@/lib/og/cards";
import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/theme";

export const alt = "PartyTab: split group expenses in your browser, no app required";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage(<HomeCard />);
}
