import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";
import { localDateKey } from "@/lib/time";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const staff = await requireUser(["RECEPTIONIST", "ADMIN"]);
    const body = await readJson(request);
    const doctorId = typeof body.doctorId === "string" ? body.doctorId : "";
    if (!doctorId) throw new HttpError(400, "Choose a doctor queue.");
    const date = localDateKey(new Date());
    const result = await prisma.$transaction(async (tx) => {
      const inConsultation = await tx.queueEntry.findFirst({ where: { doctorId, localDate: date, status: "IN_CONSULTATION" }, orderBy: { queueNumber: "asc" } });
      if (inConsultation) {
        const completed = await tx.queueEntry.update({ where: { id: inConsultation.id }, data: { status: "COMPLETED", completedAt: new Date() } });
        await tx.appointment.update({ where: { id: completed.appointmentId }, data: { status: "COMPLETED" } });
        await tx.auditLog.create({ data: { actorId: staff.id, action: "queue.completed", targetType: "QueueEntry", targetId: completed.id } });
        return { stage: "completed", entry: completed };
      }
      const called = await tx.queueEntry.findFirst({ where: { doctorId, localDate: date, status: "CALLED" }, orderBy: { queueNumber: "asc" } });
      if (called) {
        const started = await tx.queueEntry.update({ where: { id: called.id }, data: { status: "IN_CONSULTATION", startedAt: new Date() } });
        await tx.auditLog.create({ data: { actorId: staff.id, action: "queue.consultation_started", targetType: "QueueEntry", targetId: started.id } });
        return { stage: "consultation", entry: started };
      }
      const waiting = await tx.queueEntry.findFirst({ where: { doctorId, localDate: date, status: "WAITING" }, orderBy: { queueNumber: "asc" } });
      if (!waiting) return { stage: "empty", entry: null };
      const calledEntry = await tx.queueEntry.update({ where: { id: waiting.id }, data: { status: "CALLED", calledAt: new Date() } });
      await tx.notification.create({ data: { userId: (await tx.appointment.findUniqueOrThrow({ where: { id: calledEntry.appointmentId } })).patientId, kind: "queue", title: "Please come to reception", message: `Your queue number ${calledEntry.queueNumber} has been called.` } });
      await tx.auditLog.create({ data: { actorId: staff.id, action: "queue.called", targetType: "QueueEntry", targetId: calledEntry.id } });
      return { stage: "called", entry: calledEntry };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Another staff member advanced this queue. Refresh and try again." }, { status: 409 });
    return jsonError(error);
  }
}
