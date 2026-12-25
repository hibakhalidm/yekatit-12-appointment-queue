import { NextResponse } from "next/server";
import { clearSession, revokeCurrentSession } from "@/lib/auth";
import { jsonError, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    await revokeCurrentSession();
    return clearSession(NextResponse.json({ ok: true }));
  } catch (error) {
    return jsonError(error);
  }
}
