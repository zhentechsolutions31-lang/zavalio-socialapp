import type { Metadata } from "next";
import { PostDetail } from "@/src/components/posts/PostDetail";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params }: Props) {
  const { id } = await params;
  return <PostDetail postId={id} />;
}
