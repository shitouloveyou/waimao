import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import LoginForm from "./login-form";
import "./login.css";

export const metadata: Metadata = { title: "后台登录", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");

  return (
    <main className="admin-sign-in" lang="zh-CN">
      <header><strong>Edgevora Tools</strong><a href="/">返回网站 ↗</a></header>
      <LoginForm />
    </main>
  );
}
