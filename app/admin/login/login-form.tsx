"use client";

import { useState, type FormEvent } from "react";

export default function LoginForm() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password"), code: String(form.get("code") ?? "").trim() }),
      });
      if (response.ok) {
        window.location.replace("/admin");
        return;
      }
      const data = await response.json().catch(() => null);
      setError(response.status === 429 ? "尝试次数过多，请稍后再试。" : data?.error || "登录失败，请重试。");
    } catch {
      setError("网络异常，请稍后重试。");
    }
    setBusy(false);
  }

  return (
    <form method="post" className="sign-in-form" onSubmit={submit} aria-busy={busy}>
      <h1>登录管理后台</h1>
      <label htmlFor="admin-password">管理密码</label>
      <div className="sign-in-password">
        <input id="admin-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required />
        <button type="button" onClick={() => setVisible(!visible)}>{visible ? "隐藏密码" : "显示密码"}</button>
      </div>
      <label htmlFor="admin-code">手机动态码或恢复码</label>
      <input id="admin-code" name="code" autoComplete="one-time-code" autoCapitalize="off" spellCheck={false} maxLength={32} aria-describedby="admin-code-help" />
      <small id="admin-code-help">已绑定验证器时填写 6 位动态码，也可使用未使用的恢复码。</small>
      {error && <p className="sign-in-error" role="alert">{error}</p>}
      <button className="sign-in-submit" disabled={busy}>{busy ? "正在登录…" : "登录"}</button>
    </form>
  );
}
