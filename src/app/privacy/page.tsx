import type { Metadata } from "next";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Privacy Policy — Zavalio",
  description:
    "Zavalio privacy policy: what information we collect, how we use it, and the choices you have over your data.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy Policy — Zavalio",
    description:
      "Zavalio privacy policy: what information we collect, how we use it, and the choices you have over your data.",
    url: "https://zavalio.co/privacy",
    siteName: "Zavalio",
    type: "website",
  },
};

export default function PrivacyPage() {
  return (
    <MarketingShell
      title="Privacy Policy"
      intro="How Zavalio handles your information — in plain language."
    >
      <p className="rounded-2xl border border-[#EF5602]/30 bg-[#FEF5F0] p-5 text-[#404047]">
        <strong className="text-[#212121]">Note:</strong> the full legal text of
        this policy is being prepared for legal review. The sections below show
        what it will cover. [FILL IN: final policy text]
      </p>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">1. Information we collect</h2>
        <p>
          [FILL IN: account details, profile information, content you share, usage
          data, device information.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">2. How we use your information</h2>
        <p>
          [FILL IN: providing the service, safety and moderation, age verification,
          improving Zavalio.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">3. Who we share it with</h2>
        <p>
          [FILL IN: service providers, legal requirements, safety disclosures. We do
          not sell your personal information.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">4. Your choices and rights</h2>
        <p>
          [FILL IN: accessing, correcting and deleting your data; download your data;
          contact details for privacy requests.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">5. Data security and retention</h2>
        <p>
          [FILL IN: how we protect your data and how long we keep it.]
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">6. Changes to this policy</h2>
        <p>
          [FILL IN: how we will tell you when this policy changes.]
        </p>
      </section>
    </MarketingShell>
  );
}
