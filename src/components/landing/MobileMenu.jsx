"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

// Hamburger button + dropdown. Only visible on small screens.
export const MobileMenu = ({ links }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className="hidden size-9 cursor-pointer items-center justify-center rounded-lg border border-white/10 max-[900px]:flex"
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Dropdown panel under the header */}
      <nav
        className={`absolute top-full right-0 left-0 border-b border-white/8 bg-gray-950 px-5 py-3 transition-all duration-200 min-[901px]:hidden ${
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
        }`}
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setOpen(false)}
            className="block rounded-md px-2 py-3 text-[15px] text-(--gray-400) hover:text-white"
          >
            {link.label}
          </Link>
        ))}

        {/* The header's Sign in button is hidden on very small screens */}
        {/* <Link
          href="/sign-in"
          onClick={() => setOpen(false)}
          className="block rounded-md px-2 py-3 text-[15px] text-(--gray-400) hover:text-white min-[481px]:hidden"
        >
          Sign in
        </Link> */}
      </nav>
    </>
  );
};
