import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { query } from "@/lib/db";

const ADMIN_COOKIE = "rrd_admin";
const ROOMITO_COOKIE_DOMAIN = ".roomito.in";

function secret(): string | undefined {
  const value = process.env.RENTROOMS_SESSION_SECRET;
  return value && value.length >= 32 ? value : undefined;
}

export function authConfigurationReady(): boolean {
  return Boolean(secret());
}

export async function authCookieOptions() {
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = (forwardedHost || requestHeaders.get("host") || "").split(":")[0].toLowerCase();
  const domain = process.env.NODE_ENV === "production" && ["roomito.in", "www.roomito.in"].includes(host)
    ? ROOMITO_COOKIE_DOMAIN
    : undefined;
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    ...(domain ? { domain } : {}),
  };
}

export async function checkRateLimit(action: string, limit = 8): Promise<boolean> {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = createHash("sha256").update(`${action}:ip:${ip}`).digest("hex");
  const result = await query<{ hits: number }>(
    `INSERT INTO rate_limits (key, window_start, hits)
     VALUES ($1, NOW(), 1)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start < NOW() - INTERVAL '15 minutes' THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE rate_limits.window_start END
     RETURNING hits`,
    [key],
  );
  return Number(result.rows[0]?.hits ?? limit + 1) <= limit;
}

export async function checkIdentityRateLimit(action: string, identity: string, limit = 8): Promise<boolean> {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const normalizedIdentity = identity.trim().toLowerCase();
  const identityKey = createHash("sha256")
    .update(`${action}:identity:${ip}:${normalizedIdentity}`)
    .digest("hex");
  const ipKey = createHash("sha256").update(`${action}:ip:${ip}`).digest("hex");
  const recordHit = async (key: string) => {
    const result = await query<{ hits: number }>(
      `INSERT INTO rate_limits (key, window_start, hits)
       VALUES ($1, NOW(), 1)
       ON CONFLICT (key) DO UPDATE SET
         hits = CASE WHEN rate_limits.window_start < NOW() - INTERVAL '15 minutes' THEN 1 ELSE rate_limits.hits + 1 END,
         window_start = CASE WHEN rate_limits.window_start < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE rate_limits.window_start END
       RETURNING hits`,
      [key],
    );
    return Number(result.rows[0]?.hits ?? limit + 1);
  };
  const identityHits = await recordHit(identityKey);
  const ipHits = await recordHit(ipKey);
  return identityHits <= limit && ipHits <= limit * 4;
}

export async function clearIdentityRateLimit(action: string, identity: string): Promise<void> {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const identityKey = createHash("sha256")
    .update(`${action}:identity:${ip}:${identity.trim().toLowerCase()}`)
    .digest("hex");
  await query("DELETE FROM rate_limits WHERE key = $1", [identityKey]);
}

function signature(payload: string): string {
  const signingSecret = secret();
  if (!signingSecret) throw new Error("Admin login is not configured. Set RENTROOMS_SESSION_SECRET.");
  return createHmac("sha256", signingSecret).update(payload).digest("base64url");
}

export async function createAdminSession(): Promise<void> {
  const payload = Buffer.from(JSON.stringify({ role: "admin", exp: Date.now() + 8 * 3600_000 })).toString(
    "base64url",
  );
  (await cookies()).set(ADMIN_COOKIE, `${payload}.${signature(payload)}`, {
    ...(await authCookieOptions()),
    sameSite: "strict",
    maxAge: 8 * 3600,
  });
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const signingSecret = secret();
  if (!token || !signingSecret) return false;
  const [payload, providedSignature] = token.split(".");
  if (!payload || !providedSignature) return false;
  const expected = signature(payload);
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(providedSignature);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    return data.role === "admin" && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export async function clearAdminSession(): Promise<void> {
  (await cookies()).set(ADMIN_COOKIE, "", { ...(await authCookieOptions()), sameSite: "strict", maxAge: 0 });
}

export function validAdminCredentials(email: string, password: string): boolean {
  const configuredEmail = process.env.RENTROOMS_ADMIN_EMAIL;
  const configuredPassword = process.env.RENTROOMS_ADMIN_PASSWORD;
  if (!configuredEmail || !configuredPassword) return false;
  const submittedEmail = Buffer.from(email.toLowerCase());
  const expectedEmail = Buffer.from(configuredEmail.toLowerCase());
  const submittedPassword = Buffer.from(password);
  const expectedPassword = Buffer.from(configuredPassword);
  return submittedEmail.length === expectedEmail.length &&
    submittedPassword.length === expectedPassword.length &&
    timingSafeEqual(submittedEmail, expectedEmail) &&
    timingSafeEqual(submittedPassword, expectedPassword);
}

export function logAuthError(context: string, error: unknown): void {
  const details: { name: string; code?: string } = {
    name: error instanceof Error ? error.name : "UnknownError",
  };
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) details.code = error.code;
  console.error(context, details);
}
