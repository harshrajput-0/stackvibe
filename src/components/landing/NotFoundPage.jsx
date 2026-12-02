import Link from "next/link";
import { Button } from "@/components/ui";
import { Header } from "./Header";
import { Footer } from "./Footer";

// Quick links shown under the buttons
const QUICK_LINKS = [
  { label: "Examples", href: "/#examples" },
  { label: "About", href: "/about" },
  { label: "Developer", href: "/developer" },
  { label: "FAQ", href: "/#faq" },
];

export const NotFoundPage = () => {
  return (
    <div className="flex min-h-screen flex-col bg-gray-950 text-white">
      <Header />

      <main className="flex flex-1 items-center justify-center px-6 py-10 text-center">
        <div className="max-w-115">
          <span
            className="mb-4.5 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-(--gray-400)"
            style={{ fontFamily: "var(--mono)" }}
          >
            <span className="size-1.5 rounded-full bg-[#ff5f57]" />
            Error 404
          </span>

          {/* Big outlined 404 (drawn with ::before so it is just decoration) */}
          <p
            aria-hidden="true"
            className="mb-4 text-[clamp(90px,16vw,160px)] leading-[0.9] font-extrabold tracking-[-0.06em] text-transparent before:content-['404']"
            style={{ WebkitTextStroke: "1.5px var(--gray-500)" }}
          />

          <h1 className="text-[clamp(28px,4vw,40px)] leading-[1.1] font-extrabold tracking-[-0.03em]">
            This page doesn’t exist.
          </h1>
          <p className="mt-3.5 text-base text-(--gray-400)">
            Even AI can’t build a page that isn’t there. The link may be wrong,
            or the site may have been unpublished.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" href="/">Back to home</Button>
            <Button variant="outline" href="/sign-up">Start building</Button>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-md border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs text-(--gray-400) hover:text-white"
                style={{ fontFamily: "var(--mono)" }}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};
