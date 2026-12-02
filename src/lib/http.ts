import { NextResponse } from "next/server";
import { logRuntimeError } from "@/lib/errors";
import { isAdmin } from "@/lib/security";

export function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function withApiErrorLogging<TArgs extends unknown[]>(
  context: string,
  fallbackMessage: string,
  handler: (...args: TArgs) => Promise<NextResponse>,
): (...args: TArgs) => Promise<NextResponse> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (error) {
      logRuntimeError(context, error);
      return errorResponse(fallbackMessage, 503);
    }
  };
}

export async function readJsonOrNull(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error) {
    logRuntimeError("Could not parse JSON request body", error);
    return null;
  }
}

export function requireDatabase() {
  return process.env.DATABASE_URL
    ? null
    : errorResponse("This action requires the Supabase Postgres connection string in DATABASE_URL.", 503);
}

export function configuredSiteUrl(): URL | null {
  const value = process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)))
    ) return null;
    return new URL(url.origin);
  } catch {
    return null;
  }
}

export function publicOrigin(): string | null {
  return configuredSiteUrl()?.origin ?? null;
}

export function requireSameOrigin(request: Request) {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return errorResponse("We couldn't verify this request. Reload the page and try again.", 403);
  let origin: string;
  try {
    origin = new URL(originHeader).origin;
  } catch {
    return errorResponse("We couldn't verify this request. Reload the page and try again.", 403);
  }

  const allowedOrigins = new Set([new URL(request.url).origin]);
  const siteUrl = configuredSiteUrl();
  if (siteUrl) {
    allowedOrigins.add(siteUrl.origin);
    const hostname = siteUrl.hostname.replace(/^www\./, "");
    if (hostname === "roomito.in") {
      allowedOrigins.add(`https://roomito.in`);
      allowedOrigins.add(`https://www.roomito.in`);
    }
  }
  return allowedOrigins.has(origin)
    ? null
    : errorResponse("We couldn't verify this request. Reload the page and try again.", 403);
}

export async function requireAdmin() {
  const unavailable = requireDatabase();
  if (unavailable) return unavailable;
  return (await isAdmin()) ? null : errorResponse("Please sign in as an administrator.", 401);
}

export function jsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
