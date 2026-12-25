import { NextResponse } from "next/server";
import { attachSession, createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, rateLimit, readJson, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    rateLimit(request, "register", 6, 3_600_000);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (firstName.length < 2 || firstName.length > 60 || lastName.length < 2 || lastName.length > 60) throw new HttpError(400, "Enter your first and last name.");
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 160) throw new HttpError(400, "Enter a valid email address.");
    if (password.length < 10 || password.length > 100) throw new HttpError(400, "Use a password with at least 10 characters.");
    if (phone && !/^\+?[0-9\s-]{9,20}$/.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email,
        phone: phone ? phone.replace(/[\s-]/g, "") : null,
        passwordHash,
        firstName,
        lastName,
        role: "PATIENT",
        patient: { create: {} },
      },
    });
    const token = await createSession(user.id);
    return attachSession(NextResponse.json({ user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role } }, { status: 201 }), token);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An account with that email or phone already exists." }, { status: 409 });
    return jsonError(error);
  }
}
