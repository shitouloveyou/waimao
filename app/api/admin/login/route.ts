import { secureEndpoint, readJson } from "@/lib/request-security";
import { NextResponse } from "next/server";
import { makeSession } from "@/lib/auth";
import { clientAddress, rateLimit } from "@/lib/rate-limit";
import { validPassword, mutateMfa, consumeCode } from "@/lib/admin-mfa";

async function handlePOST(request: Request) {
  const globalLimit = rateLimit("login:global", 100, 900000);
  if (!globalLimit.allowed) return NextResponse.json({error:"Too many requests. Please try again later."},{status:429,headers:{"Retry-After":String(globalLimit.retryAfter)}});
  const throttle = rateLimit(`login:${clientAddress(request)}`, 5, 15 * 60 * 1000);
  if (!throttle.allowed) return NextResponse.json({ error: "尝试次数过多，请稍后再试" }, { status: 429, headers: { "Retry-After": String(throttle.retryAfter) } });
  const { password, code } = await readJson(request, 4096);
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) return NextResponse.json({ error: "后台尚未安全配置" }, { status: 503 });
  if (!validPassword(password)) return NextResponse.json({ error: "密码或验证码不正确" }, { status: 401 });
  const result = mutateMfa(state => {
    if (state.secret && !consumeCode(state, code)) return { ok: false, session: "" };
    // Generate under the same lock as validation so a concurrent rebind cannot bypass MFA.
    return { ok: true, session: makeSession() };
  });
  if (!result.ok) return NextResponse.json({ error: "请输入有效的手机动态码或未使用的恢复码；刚用过的动态码请等下一组" }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set("fn_admin", result.session, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 43200, path: "/" });
  return response;
}

export const POST = secureEndpoint(handlePOST, true);
