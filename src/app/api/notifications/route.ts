import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser();
    const notifications = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: [{ readAt: "asc" }, { createdAt: "desc" }], take: 20 });
    return NextResponse.json({ notifications, unreadCount: notifications.filter((item) => !item.readAt).length });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser();
    const body = await readJson(request);
    if (typeof body.id === "string") await prisma.notification.updateMany({ where: { id: body.id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    else await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
