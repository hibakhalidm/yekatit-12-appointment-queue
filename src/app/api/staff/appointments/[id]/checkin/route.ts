import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, requireSameOrigin } from "@/lib/http";
import { localDateKey } from "@/lib/time";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const staff = await requireUser(["RECEPTIONIST", "ADMIN"]);
    const { id } = await context.params;
    const appointment = await prisma.appointment.findUnique({ where: { id }, include: { queueEntry: true, doctor: true } });
    if (!appointment) throw new HttpError(404, "Appointment was not found.");
    if (appointment.status !== "CONFIRMED") throw new HttpError(409, "Only confirmed appointments can be checked in.");
    if (localDateKey(appointment.startsAt) !== localDateKey(new Date())) throw new HttpError(409, "This appointment is not scheduled for today.");
    if (appointment.queueEntry && appointment.queueEntry.status !== "CANCELLED") return NextResponse.json({ queueEntry: appointment.queueEntry });
    const queueEntry = await prisma.$transaction(async (tx) => {
      const latest = await tx.queueEntry.findFirst({ where: { doctorId: appointment.doctorId, localDate: localDateKey(appointment.startsAt) }, orderBy: { queueNumber: "desc" } });
      const entryData = {
        doctorId: appointment.doctorId,
        localDate: localDateKey(appointment.startsAt),
        queueNumber: (latest?.queueNumber ?? 0) + 1,
        status: "WAITING" as const,
        checkedInAt: new Date(),
        calledAt: null,
        startedAt: null,
        completedAt: null,
      };
      const entry = appointment.queueEntry
        ? await tx.queueEntry.update({ where: { id: appointment.queueEntry.id }, data: entryData })
        : await tx.queueEntry.create({ data: { ...entryData, appointmentId: appointment.id } });
      await tx.notification.create({ data: { userId: appointment.patientId, kind: "queue", title: "You are checked in", message: `Your queue number is ${entry.queueNumber}.` } });
      await tx.auditLog.create({ data: { actorId: staff.id, action: "queue.check_in", targetType: "Appointment", targetId: appointment.id } });
      return entry;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ queueEntry }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) return NextResponse.json({ error: "The queue changed during check-in. Refresh the list and try again." }, { status: 409 });
    return jsonError(error);
  }
}
