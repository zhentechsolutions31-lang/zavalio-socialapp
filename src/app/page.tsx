import { auth } from "@/src/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Compass,
  Gamepad2,
  HeartHandshake,
  Image,
  MessageCircle,
  Phone,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/src/components/marketing/SiteHeader";
import { SiteFooter } from "@/src/components/marketing/SiteFooter";
import { StoreBadges } from "@/src/components/marketing/StoreBadges";

const INTEREST_CHIPS = [
  "MOVIES",
  "MUSIC",
  "GAMING",
  "FOOD",
  "SPORT",
  "TRAVEL",
  "FRIENDSHIP",
  "ART",
  "ANIME",
];

const LIVE_TILES = [
  { name: "Ayesha", viewers: "128 watching", bg: "bg-[#009688]", initial: "A" },
  { name: "Bilal", viewers: "86 watching", bg: "bg-[#0F68A9]", initial: "B" },
  { name: "Sara", viewers: "214 watching", bg: "bg-[#00838F]", initial: "S" },
  { name: "Omar", viewers: "57 watching", bg: "bg-[#26A69A]", initial: "O" },
];

const SAFETY_POINTS = [
  "Report and block tools on every profile, post and chat",
  "Age verification before you can meet anyone",
  "Real-time moderation on Lives and in chats",
  "Your date of birth is never shown to other people",
];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-center text-[26px] leading-[1.1] font-bold tracking-tight text-[#212121] uppercase sm:text-4xl md:text-[40px]">
      {children}
    </h2>
  );
}

function SectionCopy({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-[#404047] md:text-lg">
      {children}
    </p>
  );
}

/** CSS-only Lives grid mockup — no photos needed. */
function LivesMockup() {
  return (
    <div className="mx-auto w-full max-w-md rounded-[2rem] bg-white/10 p-4 shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)] backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="flex items-center gap-2 text-sm font-bold text-white">
          <Radio className="h-4 w-4" /> Live right now
        </span>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#00838F]">
          Go live
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {LIVE_TILES.map((tile) => (
          <div
            key={tile.name}
            className={`${tile.bg} relative flex h-32 flex-col justify-between overflow-hidden rounded-3xl p-3`}
          >
            <span className="flex items-center gap-1 self-start rounded-full bg-[#DC001A] px-2 py-0.5 text-[11px] font-bold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> LIVE
            </span>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/25 text-sm font-bold text-white ring-2 ring-white">
                {tile.initial}
              </span>
              <span>
                <span className="block text-sm font-bold text-white">{tile.name}</span>
                <span className="block text-[11px] text-white/80">{tile.viewers}</span>
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 px-1 text-center text-xs text-white/80">
        Join a room, say hi, or start your own Live.
      </p>
    </div>
  );
}

/** Root → landing page for visitors; logged-in users go to the feed. */
export default async function RootPage() {
  const session = await auth();
  if (session?.user) {
    redirect("/feed");
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#212121]">
      <SiteHeader />

      {/* 3.2 Hero (gradient band) */}
      <section className="bg-brand-gradient">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-16 md:grid-cols-2 md:px-6 md:py-24">
          <div>
            <h1 className="text-[34px] leading-[1.05] font-bold tracking-tight text-white uppercase sm:text-5xl lg:text-6xl">
              Make new friends, chat, call &amp; go live
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/90 md:text-lg">
              Zavalio is where real conversations start. Join group Lives, meet people
              who share your interests, chat one-to-one and call your friends — all in
              one place, free to join.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-bold text-[#00838F] shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)] transition-transform hover:scale-[1.02]"
              >
                Sign up — it&apos;s free <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                href="/login"
                className="inline-block rounded-full border-2 border-white px-7 py-3 text-base font-bold text-white transition-colors hover:bg-white/10"
              >
                Log in
              </Link>
            </div>
            <p className="mt-5 text-sm text-white/75">
              Free to join · No card needed · Set up in minutes
            </p>
            <div className="mt-6">
              <StoreBadges />
            </div>
          </div>
          <LivesMockup />
        </div>
      </section>

      {/* 3.3 Meet. Chat. Connect. (white) */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <SectionTitle>Meet. Chat. Connect.</SectionTitle>
          <SectionCopy>
            Chats start straight away — no endless scrolling, no waiting around.
            People are online when you are. Find someone who shares your interests,
            then chat, stream and play together.
          </SectionCopy>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-block rounded-full bg-[#00838F] px-7 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#0F68A9]"
            >
              Get started
            </Link>
            <Link
              href="/faq"
              className="inline-block rounded-full border border-[#D9D9DB] px-7 py-3.5 text-base font-bold text-[#212121] transition-colors hover:border-[#00838F] hover:text-[#00838F]"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>

      {/* 3.4 Never a dull moment. (gradient band) */}
      <section className="bg-brand-gradient">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <h2 className="text-center text-[26px] leading-[1.1] font-bold tracking-tight text-white uppercase sm:text-4xl md:text-[40px]">
            Never a dull moment.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-white/90 md:text-lg">
            Real people, real conversations — low pressure, no fixed outcomes.
            Meet, chat, stream and play games anytime, anywhere.
          </p>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Radio,
                title: "Live streaming",
                copy: "Group video rooms you can watch or join. Raise your hand and hop on stage.",
              },
              {
                icon: Compass,
                title: "Find new friends",
                copy: "Swipes and interest tags help you meet people you actually click with.",
              },
              {
                icon: Users,
                title: "Groups",
                copy: "Group chats and Blasts for your crew — plan hangouts, share moments.",
              },
            ].map((card) => (
              <article
                key={card.title}
                className="rounded-[2rem] bg-white p-7 shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)]"
              >
                <span className="bg-brand-gradient mb-5 flex h-12 w-12 items-center justify-center rounded-2xl text-white">
                  <card.icon className="h-6 w-6" />
                </span>
                <h3 className="text-xl leading-tight font-bold text-[#212121]">{card.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#404047]">{card.copy}</p>
              </article>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
            {INTEREST_CHIPS.map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#212121]"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3.5 Safe by design (grey) — trust line only, no invented stats */}
      <section className="bg-[#F3F3F3]">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <SectionTitle>Safe by design</SectionTitle>
          <SectionCopy>
            Meeting new people should feel good. Zavalio is built with safety tools
            in every corner of the app — so you can focus on the conversation.
          </SectionCopy>
          <ul className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
            {SAFETY_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 rounded-2xl bg-white p-5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EDF5EB]">
                  <Check className="h-4 w-4 text-[#198000]" />
                </span>
                <span className="text-[15px] leading-relaxed text-[#404047]">{point}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-center">
            <Link
              href="/safety"
              className="font-bold text-[#00838F] underline-offset-4 hover:underline"
            >
              Learn how safety works on Zavalio →
            </Link>
          </p>
        </div>
      </section>

      {/* 3.6 More ways to connect (white) */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <SectionTitle>More ways to connect</SectionTitle>
          <SectionCopy>
            Beyond the feed — the everyday ways you stay close to your people.
          </SectionCopy>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Phone,
                title: "Voice & video calls",
                copy: "Call friends one-to-one with clear audio and video. No fuss, just talk.",
              },
              {
                icon: Image,
                title: "Post & share",
                copy: "Photos, videos and moments on your profile and in the feed.",
              },
              {
                icon: Gamepad2,
                title: "Games in Lives",
                copy: "Truth games, quizzes and guessing games inside live rooms.",
              },
            ].map((card) => (
              <article
                key={card.title}
                className="rounded-[2rem] border border-[#D9D9DB] bg-white p-7"
              >
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[rgba(0,131,143,0.10)] text-[#00838F]">
                  <card.icon className="h-6 w-6" />
                </span>
                <h3 className="text-xl leading-tight font-bold text-[#212121]">{card.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#404047]">{card.copy}</p>
                <Link
                  href="/faq"
                  className="mt-4 inline-block text-sm font-bold text-[#00838F] underline-offset-4 hover:underline"
                >
                  Learn more →
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3.7 How it works (gradient band) */}
      <section className="bg-brand-gradient">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <h2 className="text-center text-[26px] leading-[1.1] font-bold tracking-tight text-white uppercase sm:text-4xl md:text-[40px]">
            How it works
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-white/90 md:text-lg">
            Three steps from landing here to your first conversation.
          </p>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                step: "1",
                title: "Sign up & verify",
                copy: "Create your account and verify your age — it takes a few minutes.",
              },
              {
                step: "2",
                title: "Set up your profile",
                copy: "Add photos and pick your interest tags so people can find you.",
              },
              {
                step: "3",
                title: "Meet people",
                copy: "Swipe, join a Live, or start a chat — just say hi.",
              },
            ].map((item) => (
              <article
                key={item.step}
                className="rounded-[2rem] bg-white p-7 shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)]"
              >
                <span className="bg-brand-gradient mb-5 flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold text-white">
                  {item.step}
                </span>
                <h3 className="text-xl leading-tight font-bold text-[#212121]">{item.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#404047]">{item.copy}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link
              href="/signup"
              className="inline-block rounded-full bg-white px-7 py-3.5 text-base font-bold text-[#00838F] shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)] transition-transform hover:scale-[1.02]"
            >
              Get started
            </Link>
          </div>
        </div>
      </section>

      {/* 3.8 What people say (white) — honest placeholder, no invented quotes */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
          <SectionTitle>What people say</SectionTitle>
          <SectionCopy>
            Friendship stories from the Zavalio community.
          </SectionCopy>
          <div className="mx-auto mt-10 max-w-2xl rounded-[2rem] border border-[#D9D9DB] bg-[#F3F3F3] p-8 text-center">
            <Sparkles className="mx-auto mb-4 h-8 w-8 text-[#00838F]" />
            <p className="text-lg leading-relaxed font-bold text-[#212121]">
              Real stories from Zavalio members — coming soon.
            </p>
            <p className="mt-2 text-[15px] text-[#404047]">
              As members share their stories, they will appear here.
            </p>
          </div>
        </div>
      </section>

      {/* 3.9 Friends. Community. Belonging. (white) */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6 md:pb-24">
          <SectionTitle>Friends. Community. Belonging.</SectionTitle>
          <SectionCopy>
            Zavalio connects you with people all over the world. No pressure, no
            fixed outcomes — friendship first, and everyone belongs.
          </SectionCopy>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Compass,
                title: "Discover",
                copy: "Find people near you and worldwide who share your interests.",
              },
              {
                icon: HeartHandshake,
                title: "Make connections",
                copy: "Swipes, tags and friend requests — connect with people you click with.",
              },
              {
                icon: Users,
                title: "Connect on a deeper level",
                copy: "Group chats, Lives and shared moments with your people.",
              },
            ].map((card) => (
              <article
                key={card.title}
                className="rounded-[2rem] border border-[#D9D9DB] bg-white p-7"
              >
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[rgba(0,131,143,0.10)] text-[#00838F]">
                  <card.icon className="h-6 w-6" />
                </span>
                <h3 className="text-xl leading-tight font-bold text-[#212121]">{card.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[#404047]">{card.copy}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link
              href="/signup"
              className="inline-block rounded-full bg-[#00838F] px-7 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#0F68A9]"
            >
              Get Zavalio
            </Link>
          </div>
        </div>
      </section>

      {/* 3.11 Final CTA band (solid brand) */}
      <section className="bg-[#00838F]">
        <div className="mx-auto max-w-[1200px] px-4 py-16 text-center md:px-6">
          <h2 className="text-[26px] leading-[1.1] font-bold tracking-tight text-white uppercase sm:text-4xl">
            Ready to meet someone new?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-white/90 md:text-lg">
            Your next friend could be one tap away.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-block rounded-full bg-white px-7 py-3.5 text-base font-bold text-[#00838F] transition-transform hover:scale-[1.02]"
            >
              Sign up free
            </Link>
            <Link
              href="/login"
              className="inline-block rounded-full border-2 border-white px-7 py-3 text-base font-bold text-white transition-colors hover:bg-white/10"
            >
              Log in
            </Link>
          </div>
          <div className="mt-8 flex justify-center">
            <StoreBadges />
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
