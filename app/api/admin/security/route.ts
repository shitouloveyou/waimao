import { NextResponse } from "next/server";
import QRCode from "qrcode";
import crypto from "node:crypto";
import { isAdmin, makeSession } from "@/lib/auth";
import { readMfa, mutateMfa, validPassword, consumeCode, newSecret, authenticator, recoveryCodes } from "@/lib/admin-mfa";
import { secureEndpoint, readJson, RequestError } from "@/lib/request-security";
import { rateLimit, clientAddress } from "@/lib/rate-limit";
export const runtime = "nodejs";
export const GET = secureEndpoint(async () => {
  if (!await isAdmin()) throw new RequestError(401, "请先登录后台");
  const state = readMfa();
  return NextResponse.json({ enabled: Boolean(state.secret), recoveryRemaining: state.recovery.length });
}, false);
export const POST = secureEndpoint(async (request: Request) => {
  if (!await isAdmin()) throw new RequestError(401, "登录已过期，请重新登录");
  if (!rateLimit("mfa:global", 50, 900000).allowed || !rateLimit("mfa:" + clientAddress(request), 10, 900000).allowed) throw new RequestError(429, "尝试次数过多，请15分钟后再试");
  const { action, password, code } = await readJson(request, 4096);
  if (!validPassword(password)) throw new RequestError(401, "后台密码不正确");
  const result = mutateMfa(state => {
    if (action === "setup") {
      if (state.secret && !consumeCode(state, code)) throw new RequestError(401, "请输入当前动态码或恢复码；已使用的动态码请等下一组");
      state.pending = { secret: newSecret(), expires: Date.now() + 600000 };
      return { secret: state.pending.secret };
    }
    if (action === "confirm") {
      if (!state.pending || state.pending.expires < Date.now()) throw new RequestError(400, "二维码已过期，请重新开始绑定");
      const candidate = { ...state, secret: state.pending.secret, lastCounter: -1, recovery: [] };
      if (!consumeCode(candidate, code)) throw new RequestError(400, "新验证器的动态码不正确");
      state.secret = candidate.secret;
      state.lastCounter = candidate.lastCounter;
      delete state.pending;
      state.generation = crypto.randomBytes(16).toString("hex");
      return { recoveryCodes: recoveryCodes(state) };
    }
    if (action === "disable") {
      if (!consumeCode(state, code)) throw new RequestError(401, "请输入有效的动态码或恢复码");
      delete state.secret; delete state.pending; delete state.lastCounter;
      state.recovery = []; state.generation = crypto.randomBytes(16).toString("hex");
      return { disabled: true };
    }
    throw new RequestError(400, "未知操作");
  });
  const response = NextResponse.json("secret" in result && result.secret ? { secret: result.secret, qr: await QRCode.toDataURL(authenticator(result.secret).toString(), { width: 280 }) } : result);
  if (!("secret" in result)) response.cookies.set("fn_admin", makeSession(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 43200, path: "/" });
  return response;
});
