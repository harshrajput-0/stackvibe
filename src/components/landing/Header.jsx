import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { Button } from "../ui/Button";
import { MobileMenu } from "./MobileMenu";

// "/#how" works on every page: on the landing page it scrolls,
// on /about and /developer it goes back to the landing page first.
const NAV_LINKS = [
  { label: "How it works", href: "/#how" },
  { label: "Examples", href: "/#examples" },
  { label: "FAQ", href: "/#faq" },
  { label: "About", href: "/about" },
  { label: "Developer", href: "/developer" },
];

export const Header = () => {
  return (
    <header className="sticky top-0 z-10 flex h-17 flex-none items-center justify-between border-b border-white/8 bg-gray-950 px-12 max-[720px]:px-5">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo size={19} color="white" />
        <span className="font-bold">StackVibe</span>
      </Link>

      <nav className="flex items-center gap-1 max-[900px]:hidden">
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-md px-3 py-1.5 text-sm text-(--gray-400) hover:text-white"
          >
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-2.5">
        <Button variant="outline" size="sm" href="/sign-in" className="max-[480px]:hidden">
          Sign in
        </Button>
        <Button variant="secondary" size="sm" href="/sign-up">
          Sign up
        </Button>
        <MobileMenu links={NAV_LINKS} />
      </div>
    </header>
  );
};
