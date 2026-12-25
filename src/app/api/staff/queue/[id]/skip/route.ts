import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, requireSameOrigin } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const staff = await requireUser(["RECEPTIONIST", "ADMIN"]);
    const { id } = await context.params;
    const entry = await prisma.queueEntry.findUnique({ where: { id } });
    if (!entry) throw new HttpError(404, "Queue entry was not found.");
    if (!["WAITING", "CALLED"].includes(entry.status)) throw new HttpError(409, "Only waiting or called patients can be marked absent.");
    await prisma.$transaction(async (tx) => {
      await tx.queueEntry.update({ where: { id }, data: { status: "SKIPPED" } });
      await tx.appointment.update({ where: { id: entry.appointmentId }, data: { status: "NO_SHOW" } });
      await tx.notification.create({ data: { userId: (await tx.appointment.findUniqueOrThrow({ where: { id: entry.appointmentId } })).patientId, kind: "queue", title: "Queue entry closed", message: `Queue number ${entry.queueNumber} was marked absent. Please contact reception if this is a mistake.` } });
      await tx.auditLog.create({ data: { actorId: staff.id, action: "queue.marked_absent", targetType: "QueueEntry", targetId: entry.id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
