import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Safety on Zavalio — Report, Block & Stay Safe",
  description:
    "How safety works on Zavalio: age verification, report and block tools, real-time moderation on Lives and in chats.",
  alternates: { canonical: "/safety" },
  openGraph: {
    title: "Safety on Zavalio — Report, Block & Stay Safe",
    description:
      "How safety works on Zavalio: age verification, report and block tools, real-time moderation on Lives and in chats.",
    url: "https://zavalio.co/safety",
    siteName: "Zavalio",
    type: "website",
  },
};

export default function SafetyPage() {
  return (
    <MarketingShell
      title="Safety on Zavalio"
      intro="Meeting new people should feel good. Here is how Zavalio keeps the community safe — and what you can do if something feels wrong."
    >
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Age verification</h2>
        <p>
          Everyone on Zavalio verifies their age before they can meet anyone. Your
          date of birth is never shown to other people.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Report and block</h2>
        <p>
          You can report a profile, a post, a message or a Live at any time, and you
          can block anyone — they will not see your profile and cannot message you.
          Reports are reviewed by our moderation team.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Moderation</h2>
        <p>
          Lives and chats are moderated in real time. Content that breaks the{" "}
          <Link href="/community-guidelines" className="font-bold text-[#00838F] hover:underline">
            Community Guidelines
          </Link>{" "}
          can be removed, and accounts that break them can be restricted or removed.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Your safety tools</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[#212121]">SAFE Mode</strong> — an extra layer of
            filtering for what you see.
          </li>
          <li>
            <strong className="text-[#212121]">Muted Words</strong> — hide messages
            containing words you choose.
          </li>
          <li>
            <strong className="text-[#212121]">Hide My City</strong> — keep your city
            private from other people.
          </li>
        </ul>
        <p className="mt-4">
          You will find these in Settings → Safety &amp; Privacy in the app.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Staying safe</h2>
        <p>
          Never share personal details like your phone number, address or passwords
          with people you have just met. If someone asks for them, Zavalio will warn
          you before you send them. If you ever feel unsafe, stop the conversation,
          block the person and report them.
        </p>
      </section>
    </MarketingShell>
  );
}
