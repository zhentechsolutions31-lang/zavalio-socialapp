import type { Metadata } from "next";
import { HashtagClient } from "@/src/components/feed/HashtagClient";

type Props = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return { title: `#${tag}` };
}

export default async function HashtagPage({ params }: Props) {
  const { tag } = await params;
  return <HashtagClient tag={decodeURIComponent(tag).toLowerCase()} />;
}
