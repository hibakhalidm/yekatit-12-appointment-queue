import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, readJson, requireSameOrigin } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const { id } = await context.params;
    const body = await readJson(request);
    const department = await prisma.department.update({ where: { id }, data: { active: body.active === true } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "department.status_changed", targetType: "Department", targetId: department.id, metadata: { active: department.active } } });
    return NextResponse.json({ department });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Department was not found." }, { status: 404 });
    return jsonError(error);
  }
}
