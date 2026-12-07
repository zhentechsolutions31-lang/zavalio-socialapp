import { SiteHeader } from "@/src/components/marketing/SiteHeader";
import { SiteFooter } from "@/src/components/marketing/SiteFooter";

export function MarketingShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white font-sans text-[#212121]">
      <SiteHeader />
      <main className="mx-auto max-w-[1200px] px-4 py-12 md:px-6 md:py-16">
        <h1 className="max-w-3xl text-[32px] leading-[1.1] font-bold tracking-tight text-[#212121] sm:text-5xl">
          {title}
        </h1>
        {intro ? (
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#404047] md:text-lg">
            {intro}
          </p>
        ) : null}
        <div className="mt-10 max-w-3xl space-y-8 text-[15px] leading-relaxed text-[#404047] md:text-base">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
