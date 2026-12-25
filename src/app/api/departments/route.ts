import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    const departments = await prisma.department.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { _count: { select: { doctors: { where: { active: true } } } } } });
    return NextResponse.json({ departments: departments.map(({ _count, ...department }) => ({ ...department, doctorCount: _count.doctors })) });
  } catch (error) {
    return jsonError(error);
  }
}
