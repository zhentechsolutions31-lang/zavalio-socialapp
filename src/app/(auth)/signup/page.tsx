import type { Metadata } from "next";
import { SignupForm } from "@/src/components/auth/SignupForm";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return <SignupForm />;
}
