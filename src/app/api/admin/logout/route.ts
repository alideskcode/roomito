import { NextResponse } from "next/server";
import { clearAdminSession } from "@/lib/security";
import { errorResponse, requireSameOrigin } from "@/lib/http";
import { logRuntimeError } from "@/lib/errors";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request);
  if (invalidOrigin) return invalidOrigin;
  try {
    await clearAdminSession();
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logRuntimeError("Admin logout failed", error);
    return errorResponse("We couldn't complete admin logout. Please try again.", 503);
  }
}
