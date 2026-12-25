import { NextResponse } from "next/server";
import { attachSession, createSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, rateLimit, readJson, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    rateLimit(request, "login", 10, 15 * 60_000);
    const body = await readJson(request);
    const identity = typeof body.email === "string" ? body.email.trim() : "";
    const normalizedIdentity = identity.toLowerCase();
    const phoneIdentity = identity.replace(/[\s-]/g, "");
    const password = typeof body.password === "string" ? body.password : "";
    if (!identity || !password) throw new HttpError(400, "Enter your email or phone number and password.");
    const user = await prisma.user.findFirst({ where: { OR: [{ email: normalizedIdentity }, { phone: phoneIdentity }] } });
    if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, "Email or password is incorrect.");
    const token = await createSession(user.id);
    return attachSession(NextResponse.json({ user: { id: user.id, email: user.email, phone: user.phone, firstName: user.firstName, lastName: user.lastName, role: user.role } }), token);
  } catch (error) {
    return jsonError(error);
  }
}
