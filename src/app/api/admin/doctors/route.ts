import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const doctors = await prisma.doctor.findMany({ include: { department: true, schedules: { orderBy: { weekday: "asc" } }, _count: { select: { appointments: true } } }, orderBy: { lastName: "asc" } });
    return NextResponse.json({ doctors });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const specialty = typeof body.specialty === "string" ? body.specialty.trim() : "";
    const departmentId = typeof body.departmentId === "string" ? body.departmentId : "";
    const feeInBirr = Number(body.feeInBirr || 0);
    if (firstName.length < 2 || lastName.length < 2 || specialty.length < 2 || !departmentId || !Number.isFinite(feeInBirr) || feeInBirr < 0 || feeInBirr > 100_000) throw new HttpError(400, "Enter valid doctor details and a fee in birr.");
    const doctor = await prisma.doctor.create({ data: { firstName, lastName, specialty, departmentId, consultationFeeCents: Math.round(feeInBirr * 100), bio: typeof body.bio === "string" ? body.bio.trim().slice(0, 500) : "", demoRecord: false } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "doctor.created", targetType: "Doctor", targetId: doctor.id } });
    return NextResponse.json({ doctor }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2003") return NextResponse.json({ error: "Choose an existing department." }, { status: 400 });
    return jsonError(error);
  }
}
