import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const departments = await prisma.department.findMany({ include: { _count: { select: { doctors: true } } }, orderBy: { name: "asc" } });
    return NextResponse.json({ departments });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (name.length < 2 || name.length > 80 || !/^[A-Z0-9]{2,10}$/.test(code) || description.length < 4) throw new HttpError(400, "Enter a department name, short code, and description.");
    const department = await prisma.department.create({ data: { name, code, description, icon: "activity", color: "teal" } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "department.created", targetType: "Department", targetId: department.id } });
    return NextResponse.json({ department }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "A department with that name or code already exists." }, { status: 409 });
    return jsonError(error);
  }
}
