import { ogContentType, ogSize, renderSiteOg } from "../lib/og";
import { site } from "../lib/site";

export const alt = `${site.name}, ${site.role}: development, animations, playable ad and marketing creatives`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return renderSiteOg();
}
