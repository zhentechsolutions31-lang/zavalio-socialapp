import type { Metadata } from "next";
import { LoginForm } from "@/src/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return <LoginForm />;
}
