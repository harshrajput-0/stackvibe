import { SITE_URL } from "@/lib/landingContent";

export default function sitemap() {
  return ["", "/about", "/developer"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
