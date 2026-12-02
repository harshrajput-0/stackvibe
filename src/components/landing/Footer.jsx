import Link from "next/link";
import { GITHUB_URL } from "@/lib/landingContent";

export const Footer = () => {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 px-12 py-4.5 text-xs text-(--gray-400) max-[720px]:px-5">
      <span>© 2026 StackVibe · a learning project</span>
      <div className="flex gap-4">
        <Link href="/about" className="hover:text-white">About</Link>
        <Link href="/developer" className="hover:text-white">Developer</Link>
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white">
          GitHub
        </a>
      </div>
    </footer>
  );
};
