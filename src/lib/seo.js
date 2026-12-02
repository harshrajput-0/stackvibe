// Builds the title, description and share-preview (Open Graph + Twitter) data for a page.
// Use it in any page: export const metadata = pageMetadata({ title, description });

const SHARE_IMAGE = {
  url: "/og-image.png", // file is in public/og-image.png
  width: 1200,
  height: 630,
  alt: "StackVibe — build your ideas on the web",
};

export function pageMetadata({ title, description }) {
  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "StackVibe",
      title,
      description,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [SHARE_IMAGE.url],
    },
  };
}
