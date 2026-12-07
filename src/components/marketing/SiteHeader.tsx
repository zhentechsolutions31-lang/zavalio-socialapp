"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { label: "About", href: "/about-us" },
  { label: "Safety", href: "/safety" },
  { label: "Privacy", href: "/privacy" },
  { label: "Community", href: "/community-guidelines" },
  { label: "FAQ", href: "/faq" },
];

const MENU_GROUPS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "About",
    links: [
      { label: "About us", href: "/about-us" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    title: "Community",
    links: [{ label: "Community Guidelines", href: "/community-guidelines" }],
  },
  {
    title: "Safety Hub",
    links: [{ label: "Safety", href: "/safety" }],
  },
  {
    title: "Privacy Hub",
    links: [{ label: "Privacy Policy", href: "/privacy" }],
  },
  {
    title: "Legal",
    links: [{ label: "Terms", href: "/terms" }],
  },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 flex h-16 items-center border-b border-[#D9D9DB] bg-white/95 backdrop-blur-sm md:h-[72px]">
        <div className="mx-auto flex w-full max-w-[1200px] items-center gap-4 px-4 md:px-6">
          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#00838F] text-[#00838F] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Logo */}
          <Link href="/" className="flex items-center gap-2" aria-label="Zavalio home">
            <span className="bg-brand-gradient flex h-10 w-10 items-center justify-center rounded-full text-xl font-bold text-white">
              Z
            </span>
            <span className="text-2xl font-bold tracking-tight text-[#212121]">Zavalio</span>
          </Link>

          {/* Desktop nav */}
          <nav className="mx-auto hidden items-center gap-7 md:flex" aria-label="Main">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-[15px] font-medium text-[#404047] transition-colors hover:text-[#00838F]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Auth CTAs */}
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link
              href="/login"
              className="hidden rounded-full px-5 py-2.5 text-base font-bold text-[#00838F] transition-colors hover:bg-[#F3F3F3] sm:inline-block"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="inline-block rounded-full bg-[#00838F] px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-[#0F68A9] md:px-6"
            >
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile slide-in menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto bg-white px-6 py-5">
            <div className="mb-6 flex items-center justify-between">
              <Link
                href="/"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2"
                aria-label="Zavalio home"
              >
                <span className="bg-brand-gradient flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-white">
                  Z
                </span>
                <span className="text-xl font-bold text-[#212121]">Zavalio</span>
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D9D9DB] text-[#212121]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-6 flex gap-3">
              <Link
                href="/signup"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full bg-[#00838F] px-5 py-3 text-center text-base font-bold text-white"
              >
                Sign up
              </Link>
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="flex-1 rounded-full border border-[#00838F] px-5 py-3 text-center text-base font-bold text-[#00838F]"
              >
                Log in
              </Link>
            </div>

            {MENU_GROUPS.map((group) => (
              <div key={group.title} className="mb-6">
                <p className="mb-3 text-xs font-bold tracking-widest text-[#75757B] uppercase">
                  {group.title}
                </p>
                <ul className="space-y-3">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        onClick={() => setMenuOpen(false)}
                        className="text-base font-medium text-[#212121] hover:text-[#00838F]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
