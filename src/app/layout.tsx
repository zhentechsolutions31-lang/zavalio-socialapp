import type { Metadata, Viewport } from "next";
import { Providers } from "@/src/components/providers";
import "./globals.css";
import { Lato } from "next/font/google";
import { cn } from "@/src/lib/utils";

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-sans",
});

const SITE_URL = "https://zavalio.co";
const DESCRIPTION =
  "Zavalio is the social app to make new friends and stay close — chat one-to-one, join group Lives, call friends and share moments, all in one free place.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Zavalio — Make New Friends, Chat, Call & Go Live",
    template: "%s | Zavalio",
  },
  description: DESCRIPTION,
  keywords: [
    "zavalio",
    "zavalio social app",
    "make new friends app",
    "chat app",
    "group video chat",
    "meet new friends",
  ],
  applicationName: "Zavalio",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Zavalio — Make New Friends, Chat, Call & Go Live",
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "Zavalio",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Zavalio — Make New Friends, Chat, Call & Go Live",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

/** Injected before first paint to avoid a theme flash. */
const themeScript = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={cn("h-full", "font-sans", lato.variable)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
