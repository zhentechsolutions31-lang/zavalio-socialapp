import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "About Zavalio — Make New Friends",
  description:
    "Zavalio is a social app to make new friends — chat one-to-one, join group Lives, call friends and share moments, free to join.",
  alternates: { canonical: "/about-us" },
  openGraph: {
    title: "About Zavalio — Make New Friends",
    description:
      "Zavalio is a social app to make new friends — chat one-to-one, join group Lives, call friends and share moments, free to join.",
    url: "https://zavalio.co/about-us",
    siteName: "Zavalio",
    type: "website",
  },
};

export default function AboutPage() {
  return (
    <MarketingShell
      title="About Zavalio"
      intro="Zavalio is a social app for making new friends — real people, real conversations, no pressure."
    >
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">What Zavalio is</h2>
        <p>
          Zavalio brings people together around shared interests. Join a group Live,
          swipe to discover new people, chat one-to-one, call your friends and share
          moments — all in one place. There is no endless scrolling feed to get lost
          in; the app is built around meeting people and talking to them.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">What you can do here</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[#212121]">Go live</strong> — start or join group
            video rooms and meet people live.
          </li>
          <li>
            <strong className="text-[#212121]">Discover</strong> — find people by
            interest tags and swipes.
          </li>
          <li>
            <strong className="text-[#212121]">Chat</strong> — one-to-one and group
            chats with friends.
          </li>
          <li>
            <strong className="text-[#212121]">Call</strong> — voice and video calls
            with your friends.
          </li>
          <li>
            <strong className="text-[#212121]">Post &amp; share</strong> — moments on
            your profile and in the feed.
          </li>
        </ul>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Friendship first</h2>
        <p>
          Zavalio is a friendship app. There are no fixed outcomes and no pressure —
          meet people, talk, and see where it goes. Everyone belongs here, and
          everyone is expected to treat each other with respect. Read the{" "}
          <Link href="/community-guidelines" className="font-bold text-[#00838F] hover:underline">
            Community Guidelines
          </Link>{" "}
          to see how we keep it that way.
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-2xl font-bold text-[#212121]">Get started</h2>
        <p>
          Zavalio runs on the web today.{" "}
          <Link href="/signup" className="font-bold text-[#00838F] hover:underline">
            Sign up free
          </Link>{" "}
          and say hi to someone new.
        </p>
      </section>
    </MarketingShell>
  );
}
