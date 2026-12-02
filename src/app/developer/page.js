import { DeveloperPage } from "@/components/landing/DeveloperPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Developer — StackVibe",
  description:
    "How StackVibe is built: the tech stack, how a prompt becomes a site, and how to run it yourself.",
});

export default function Developer() {
  return <DeveloperPage />;
}
