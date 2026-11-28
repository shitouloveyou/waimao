"use client";
import { useEffect, useState } from "react";
export default function SecuritySettings() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const r = await fetch("/api/admin/security", { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "无法读取安全设置");
    setEnabled(data.enabled); setRemaining(data.recoveryRemaining);
  }
  useEffect(() => { refresh().catch(e => setMessage(e.message)); }, []);
  async function act(action: string) {
    if (busy) return;
    if (action === "disable" && !confirm("关闭后只需后台密码即可登录，确认关闭动态码？")) return;
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/admin/security", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, password, code }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "操作失败，请重试");
      setCode("");
      if (action === "setup") { setSetup(data); setRecovery([]); }
      else { setSetup(null); setPassword(""); setRecovery(data.recoveryCodes || []); setMessage(action === "confirm" ? "手机动态码已启用，其他登录会话已失效。请保存恢复码。" : "已关闭手机动态码"); await refresh(); }
    } catch (e) { setMessage(e instanceof Error ? e.message : "网络异常，请重试"); }
    finally { setBusy(false); }
  }
  function download() {
    const blob = new Blob(["Edgevora 后台恢复码（每个只能使用一次，仍需后台密码）\n\n" + recovery.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "edgevora-recovery-codes.txt"; a.click(); URL.revokeObjectURL(url);
  }
  return <div className="settings-card"><h2>登录安全 · 手机动态码</h2><p>{enabled === null ? "正在读取设置…" : enabled ? `已启用 · 剩余 ${remaining} 个恢复码` : "尚未启用 · 当前使用后台密码登录"}</p><p>使用 Google 身份验证器等应用扫码。绑定成功后，登录只需后台密码和手机动态码，无需登录 Google 账号。</p>
    {recovery.length > 0 && <section><h3>请先保存恢复码</h3><p>这些恢复码只在本次显示。手机丢失时，可代替动态码使用，每个只能用一次。</p><pre style={{ whiteSpace: "pre-wrap" }}>{recovery.join("\n")}</pre><button type="button" onClick={download}>下载恢复码</button></section>}
    <div className="admin-grid"><label>确认后台密码<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
    {(enabled || setup) && <label>{setup ? "新绑定验证器的 6 位动态码" : "当前动态码或恢复码"}<input autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} maxLength={32}/></label>}</div>
    {setup && <section><h3>用手机验证器扫码（10分钟内有效）</h3><img src={setup.qr} width={280} height={280} alt="验证器绑定二维码，请勿分享"/><details><summary>无法扫码？手动输入密钥</summary><code style={{ overflowWrap: "anywhere" }}>{setup.secret}</code><p>类型：基于时间；6位数字；30秒。</p></details><p>扫描后填写新生成的动态码，再点击“确认绑定”。确认前原登录方式仍有效。</p></section>}
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
      {setup ? <><button type="button" disabled={busy || !password || !code} onClick={() => act("confirm")}>确认绑定</button><button type="button" disabled={busy} onClick={() => { setSetup(null); setCode(""); }}>取消</button></> : <><button type="button" disabled={busy || enabled === null || !password || (enabled && !code)} onClick={() => act("setup")}>{enabled ? "更换验证器 / 重新生成恢复码" : "开始扫码绑定"}</button>{enabled && <button type="button" disabled={busy || !password || !code} onClick={() => act("disable")}>关闭动态码</button>}</>}
    </div>{busy && <p>处理中…</p>}{message && <p role="status">{message}</p>}
  </div>;
}
