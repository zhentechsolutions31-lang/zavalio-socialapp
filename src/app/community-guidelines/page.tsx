import type { Metadata } from "next";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Community Guidelines — Zavalio",
  description:
    "Zavalio community guidelines: be kind, be real, respect boundaries, and help keep the community safe for everyone.",
  alternates: { canonical: "/community-guidelines" },
  openGraph: {
    title: "Community Guidelines — Zavalio",
    description:
      "Zavalio community guidelines: be kind, be real, respect boundaries, and help keep the community safe for everyone.",
    url: "https://zavalio.co/community-guidelines",
    siteName: "Zavalio",
    type: "website",
  },
};

export default function GuidelinesPage() {
  return (
    <MarketingShell
      title="Community Guidelines"
      intro="Zavalio is a friendship app. These guidelines keep it welcoming for everyone — please follow them."
    >
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">1. Be kind</h2>
        <p>
          Treat people the way you would like to be treated. No harassment, bullying,
          hate speech or threats — in chats, Lives, posts or anywhere else on Zavalio.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">2. Be real</h2>
        <p>
          Use your real name and a real photo of yourself. Fake accounts, impersonation
          and misleading profiles are not allowed.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">3. Respect boundaries</h2>
        <p>
          No means no. If someone does not want to talk, leave them alone. Do not
          send unwanted messages, photos or requests, and do not pressure anyone for
          personal details like a phone number or address.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">4. Keep it safe</h2>
        <p>
          No sexual content, no graphic violence, and nothing that puts anyone — especially
          younger people — at risk. Never share someone else&apos;s private information.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">5. No spam or scams</h2>
        <p>
          Do not use Zavalio to advertise, sell things, run scams or send the same
          message to lots of people. Links to scams or harmful sites are not allowed.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">6. What happens if you break the rules</h2>
        <p>
          Content that breaks these guidelines can be removed. Accounts can be warned,
          restricted or removed, depending on how serious it is. If you think a
          decision was wrong, you can appeal it from the app.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">7. Help us keep Zavalio safe</h2>
        <p>
          If you see something that breaks these guidelines, report it — you can report
          a profile, a post, a message or a Live. Reports are reviewed by our moderation
          team.
        </p>
      </section>
    </MarketingShell>
  );
}
