import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/src/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "FAQ — Zavalio",
  description:
    "Zavalio FAQ: what Zavalio is, how to join, how Lives, chats and calls work, and how to stay safe on the app.",
  alternates: { canonical: "/faq" },
  openGraph: {
    title: "FAQ — Zavalio",
    description:
      "Zavalio FAQ: what Zavalio is, how to join, how Lives, chats and calls work, and how to stay safe on the app.",
    url: "https://zavalio.co/faq",
    siteName: "Zavalio",
    type: "website",
  },
};

const QA = [
  {
    q: "What is Zavalio?",
    a: "Zavalio is a social app for making new friends. You can join group Lives, discover people by interest tags, chat one-to-one, call your friends and share moments — all in one place.",
  },
  {
    q: "Is Zavalio free to join?",
    a: "Yes — creating an account is free. There are no charges to sign up, chat, or join Lives.",
  },
  {
    q: "How do I join?",
    a: "Create an account with your email, set up your profile, and verify your age. Then pick your interest tags and start meeting people — swipe, join a Live, or start a chat.",
  },
  {
    q: "What is a Live?",
    a: "A Live is a group video room. You can watch, listen, raise your hand to join the conversation, or start your own Live and invite people in.",
  },
  {
    q: "Can I call my friends?",
    a: "Yes. Once you are friends with someone on Zavalio, you can call them with voice or video from the chat.",
  },
  {
    q: "How do I report someone or something?",
    a: "Tap the report option on any profile, post, message or Live. You can also block anyone — they will not see your profile and cannot message you. Reports are reviewed by our moderation team.",
  },
  {
    q: "Is there a Zavalio app for Android and iOS?",
    a: "Zavalio runs on the web today. Android and iOS apps are on the way.",
  },
  {
    q: "I forgot my password. What do I do?",
    a: "Use the password reset option on the log in page. If you still cannot get in, contact support from the app.",
  },
];

export default function FaqPage() {
  return (
    <MarketingShell
      title="Frequently asked questions"
      intro="Everything people usually ask about Zavalio."
    >
      <div className="space-y-6">
        {QA.map((item) => (
          <section key={item.q} className="rounded-[2rem] border border-[#D9D9DB] bg-white p-6 md:p-7">
            <h2 className="text-lg font-bold text-[#212121] md:text-xl">{item.q}</h2>
            <p className="mt-2">{item.a}</p>
          </section>
        ))}
      </div>
      <p>
        Still stuck?{" "}
        <Link href="/signup" className="font-bold text-[#00838F] hover:underline">
          Sign up
        </Link>{" "}
        and ask in the app — or check the{" "}
        <Link href="/safety" className="font-bold text-[#00838F] hover:underline">
          Safety page
        </Link>{" "}
        for help staying safe.
      </p>
    </MarketingShell>
  );
}
