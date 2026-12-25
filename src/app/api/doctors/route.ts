import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId");
    const query = searchParams.get("q")?.trim();
    const doctors = await prisma.doctor.findMany({
      where: { active: true, department: { active: true }, ...(departmentId ? { departmentId } : {}), ...(query ? { OR: [{ firstName: { contains: query, mode: "insensitive" } }, { lastName: { contains: query, mode: "insensitive" } }, { specialty: { contains: query, mode: "insensitive" } }] } : {}) },
      include: { department: true, schedules: { where: { active: true }, orderBy: { weekday: "asc" } } },
      orderBy: [{ department: { name: "asc" } }, { lastName: "asc" }],
    });
    return NextResponse.json({ doctors });
  } catch (error) {
    return jsonError(error);
  }
}
