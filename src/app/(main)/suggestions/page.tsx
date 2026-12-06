import type { Metadata } from "next";
import { SuggestionsList } from "@/src/components/social/SuggestionsList";

export const metadata: Metadata = { title: "Suggested people" };

export default function SuggestionsPage() {
  return (
    <div className="border-border mx-auto min-h-screen w-full max-w-[630px] border-x">
      <header className="border-border border-b px-4 py-5">
        <h1 className="text-xl font-semibold">Suggested people</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          People with mutual followers, ranked to help grow your network.
        </p>
      </header>
      <SuggestionsList variant="page" />
    </div>
  );
}
