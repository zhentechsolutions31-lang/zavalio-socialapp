import type { Metadata } from "next";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Terms of Service — Zavalio",
  description:
    "Zavalio terms of service: the rules for using the app, your account, and what happens if the rules are broken.",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: "Terms of Service — Zavalio",
    description:
      "Zavalio terms of service: the rules for using the app, your account, and what happens if the rules are broken.",
    url: "https://zavalio.co/terms",
    siteName: "Zavalio",
    type: "website",
  },
};

export default function TermsPage() {
  return (
    <MarketingShell
      title="Terms of Service"
      intro="The rules for using Zavalio."
    >
      <p className="rounded-2xl border border-[#EF5602]/30 bg-[#FEF5F0] p-5 text-[#404047]">
        <strong className="text-[#212121]">Note:</strong> the full legal text of
        these terms is being prepared for legal review. The sections below show what
        they will cover. [FILL IN: final terms text]
      </p>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">1. Using Zavalio</h2>
        <p>[FILL IN: who can use Zavalio, account requirements, age rule.]</p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">2. Your account</h2>
        <p>
          [FILL IN: keeping your account secure, what happens if your account is
          misused.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">3. Your content</h2>
        <p>
          [FILL IN: what you share, what rights you give Zavalio to display it,
          removing your content.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">4. Acceptable use</h2>
        <p>
          [FILL IN: behaviour that is not allowed — see the Community Guidelines for
          the plain-language version.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">5. Enforcement</h2>
        <p>
          [FILL IN: warnings, restrictions, account removal, appeals.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">6. Changes to these terms</h2>
        <p>[FILL IN: how we will tell you when these terms change.]</p>
      </section>
    </MarketingShell>
  );
}
