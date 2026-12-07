import Link from "next/link";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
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

export function SiteFooter() {
  return (
    <footer className="bg-[#F3F3F3]">
      <div className="mx-auto max-w-[1200px] px-4 py-12 md:px-6 md:py-16">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(5,1fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2" aria-label="Zavalio home">
              <span className="bg-brand-gradient flex h-10 w-10 items-center justify-center rounded-full text-xl font-bold text-white">
                Z
              </span>
              <span className="text-2xl font-bold tracking-tight text-[#212121]">Zavalio</span>
            </Link>
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-[#404047]">
              Make new friends, chat, call &amp; go live — real people, real conversations.
            </p>
            <div className="mt-6 flex gap-3">
              <Link
                href="/signup"
                className="rounded-full bg-[#00838F] px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-[#0F68A9]"
              >
                Sign up
              </Link>
              <Link
                href="/login"
                className="rounded-full border border-[#00838F] px-5 py-2.5 text-base font-bold text-[#00838F] transition-colors hover:bg-white"
              >
                Log in
              </Link>
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="mb-4 text-sm font-bold tracking-wider text-[#212121] uppercase">
                {col.title}
              </p>
              <ul className="space-y-3">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-[15px] text-[#404047] transition-colors hover:text-[#00838F]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#D9D9DB] pt-6 sm:flex-row sm:items-center">
          <p className="text-sm text-[#75757B]">© 2026 Zavalio. All rights reserved.</p>
          <p className="text-sm text-[#75757B]">
            Made for friends, everywhere.
          </p>
        </div>
      </div>
    </footer>
  );
}
