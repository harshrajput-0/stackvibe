import { SITE_URL } from "@/lib/landingContent";

export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/builder", "/api"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}