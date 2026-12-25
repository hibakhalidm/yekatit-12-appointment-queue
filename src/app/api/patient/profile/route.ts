import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
    return NextResponse.json({ user, profile });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["PATIENT"]);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const address = typeof body.address === "string" ? body.address.trim().slice(0, 240) : "";
    if (firstName.length < 2 || firstName.length > 60 || lastName.length < 2 || lastName.length > 60) throw new HttpError(400, "Enter your first and last name.");
    if (phone && !/^\+?[0-9\s-]{9,20}$/.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
    const updated = await prisma.user.update({ where: { id: user.id }, data: { firstName, lastName, phone: phone ? phone.replace(/[\s-]/g, "") : null, patient: { upsert: { create: { address: address || null }, update: { address: address || null } } } }, select: { id: true, email: true, phone: true, firstName: true, lastName: true, role: true } });
    return NextResponse.json({ user: updated });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "That phone number is already linked to another account." }, { status: 409 });
    return jsonError(error);
  }
}
