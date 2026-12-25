import { NextResponse } from "next/server";
import { jsonError, HttpError } from "@/lib/http";
import { processChapaWebhook, validChapaSignature } from "@/lib/payments/service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!process.env.CHAPA_WEBHOOK_SECRET) throw new HttpError(503, "Chapa webhook verification is not configured.");
    const rawBody = Buffer.from(await request.arrayBuffer());
    if (rawBody.length > 256_000) throw new HttpError(413, "Webhook payload is too large.");
    if (!validChapaSignature(rawBody, request.headers.get("x-chapa-signature"))) throw new HttpError(401, "Webhook signature is invalid.");
    const result = await processChapaWebhook(rawBody);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
