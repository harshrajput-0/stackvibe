import { AboutPage } from "@/components/landing/AboutPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About — StackVibe",
  description:
    "StackVibe is a small learning project for building websites with AI, running on a free model with usage limits.",
});

export default function About() {
  return <AboutPage />;
}
