import { NextResponse } from "next/server";
import {
  checkIdentityRateLimit,
  clearIdentityRateLimit,
  createAdminSession,
  validAdminCredentials,
  authConfigurationReady,
} from "@/lib/security";
import { errorResponse, jsonObject, readJsonOrNull, requireDatabase, requireSameOrigin } from "@/lib/http";
import { text } from "@/lib/validation";
import { logRuntimeError } from "@/lib/errors";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request);
  if (invalidOrigin) return invalidOrigin;
  try {
  const unavailable = requireDatabase();
  if (unavailable) return unavailable;
  const body = await readJsonOrNull(request);
  if (!jsonObject(body)) return errorResponse("Enter your admin email and password.");
  if (text(typeof body.website === "string" ? body.website : null, 200)) return NextResponse.json({ ok: true });
  const email = text(typeof body.email === "string" ? body.email : null, 254);
  const password = typeof body.password === "string" && body.password.length <= 256 ? body.password : "";
  if (!authConfigurationReady() || !process.env.RENTROOMS_ADMIN_EMAIL || !process.env.RENTROOMS_ADMIN_PASSWORD) {
    return errorResponse("Admin login is not configured. Set RENTROOMS_ADMIN_EMAIL, RENTROOMS_ADMIN_PASSWORD, and RENTROOMS_SESSION_SECRET.", 503);
  }
  if (!(await checkIdentityRateLimit("admin-login", email, 5))) {
    return errorResponse("Too many attempts. Please try again in 15 minutes.", 429);
  }
  if (!validAdminCredentials(email, password)) return errorResponse("The email or password doesn't match.", 401);
  await createAdminSession();
  await clearIdentityRateLimit("admin-login", email);
  return NextResponse.json({ ok: true, redirectTo: "/admin" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logRuntimeError("Admin login failed", error);
    return errorResponse("Admin sign in is temporarily unavailable. Please try again.", 503);
  }
}
