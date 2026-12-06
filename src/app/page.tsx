import { redirect } from "next/navigation";

/** Root → redirect to feed (or login if not authed). */
export default function RootPage() {
  redirect("/feed");
}
