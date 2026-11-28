import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { TOTP, Secret } from "otpauth";

type State = { version: 1; generation: string; secret?: string; lastCounter?: number; recovery: string[]; pending?: { secret: string; expires: number } };
const file = () => path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "admin-security.enc");
function key() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET is required");
  return crypto.createHash("sha256").update("edgevora-mfa:" + value).digest();
}
export function readMfa(): State {
  let raw: Buffer;
  try { raw = fs.readFileSync(file()); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, generation: "", recovery: [] };
    throw e;
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const state = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString());
  if (state.version !== 1 || typeof state.generation !== "string" || !Array.isArray(state.recovery)) throw new Error("Invalid security state");
  return state;
}
// Synchronous critical section plus exclusive file lock also protects multiple Node processes.
export function mutateMfa<T>(change: (state: State) => T): T {
  const destination = file();
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const lock = destination + ".lock";
  const fd = fs.openSync(lock, "wx", 0o600);
  const temp = destination + "." + crypto.randomUUID() + ".tmp";
  try {
    const state = readMfa();
    const result = change(state);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(state)), cipher.final()]);
    fs.writeFileSync(temp, Buffer.concat([iv, cipher.getAuthTag(), encrypted]), { mode: 0o600 });
    fs.renameSync(temp, destination);
    return result;
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
export function authenticator(secret: string) {
  return new TOTP({ issuer: "Edgevora Admin", label: "admin", algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) });
}
export function validPassword(value: unknown) {
  const configured = process.env.ADMIN_PASSWORD;
  return Boolean(configured && typeof value === "string" && crypto.timingSafeEqual(crypto.createHash("sha256").update(value).digest(), crypto.createHash("sha256").update(configured).digest()));
}
function hash(code: string) { return crypto.createHash("sha256").update(code).digest("hex"); }
export function consumeCode(state: State, code: unknown): boolean {
  if (!state.secret || typeof code !== "string") return false;
  const token = code.trim().replace(/[ -]/g, "");
  if (/^\d{6}$/.test(token)) {
    const now = Date.now();
    const delta = authenticator(state.secret).validate({ token, timestamp: now, window: 1 });
    const counter = Math.floor(now / 30000) + (delta ?? 0);
    if (delta === null || counter <= (state.lastCounter ?? -1)) return false;
    state.lastCounter = counter;
    return true;
  }
  const index = state.recovery.indexOf(hash(token.toUpperCase()));
  if (index < 0) return false;
  state.recovery.splice(index, 1);
  return true;
}
export function recoveryCodes(state: State) {
  const codes = Array.from({ length: 10 }, () => crypto.randomBytes(10).toString("hex").toUpperCase());
  state.recovery = codes.map(hash);
  return codes;
}
export function newSecret() { return new Secret({ size: 20 }).base32; }
