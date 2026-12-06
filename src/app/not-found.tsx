import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/src/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="bg-muted text-muted-foreground mb-6 flex size-16 items-center justify-center rounded-full">
        <Compass className="size-7" aria-hidden />
      </div>
      <h1 className="text-2xl font-semibold">This page isn&apos;t available</h1>
      <p className="text-muted-foreground mt-2 max-w-sm text-sm">
        The link may be broken, or the page may have been removed.
      </p>
      <Link href="/feed" className={buttonVariants({ className: "mt-6" })}>
        Back to feed
      </Link>
    </div>
  );
}
