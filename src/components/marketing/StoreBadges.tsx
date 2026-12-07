import { Apple, Play } from "lucide-react";

/**
 * Store badges for the Zavalio mobile apps.
 *
 * The apps are not in the stores yet, so these badges say "Coming Soon"
 * and are NOT links — no store URLs exist and none are invented.
 * When the apps launch, replace each <span> with a real store link.
 */
export function StoreBadges() {
  return (
    <div
      className="flex flex-wrap items-center gap-3"
      role="group"
      aria-label="Mobile apps coming soon"
    >
      <span
        aria-label="Download on the App Store — Coming Soon"
        className="flex items-center gap-3 rounded-xl bg-[#212121] px-4 py-2.5 text-white shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)]"
      >
        <Apple className="h-7 w-7 shrink-0" aria-hidden />
        <span className="text-left leading-tight">
          <span className="block text-[11px] text-white/80">Download on the</span>
          <span className="block text-lg font-bold">App Store</span>
        </span>
        <span className="ml-1 rounded-full bg-[#00838F] px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-white">
          Coming Soon
        </span>
      </span>

      <span
        aria-label="Get it on Google Play — Coming Soon"
        className="flex items-center gap-3 rounded-xl bg-[#212121] px-4 py-2.5 text-white shadow-[0_0.5rem_1rem_rgba(0,0,0,0.25)]"
      >
        <Play className="h-6 w-6 shrink-0 fill-white" aria-hidden />
        <span className="text-left leading-tight">
          <span className="block text-[11px] text-white/80">Get it on</span>
          <span className="block text-lg font-bold">Google Play</span>
        </span>
        <span className="ml-1 rounded-full bg-[#00838F] px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-white">
          Coming Soon
        </span>
      </span>
    </div>
  );
}
