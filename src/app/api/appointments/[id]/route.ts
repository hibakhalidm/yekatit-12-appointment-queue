import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";
import { releaseExpiredReservations } from "@/lib/scheduling";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    const body = await readJson(request);
    const action = body.action;
    const appointment = await prisma.appointment.findUnique({ where: { id }, include: { queueEntry: true, doctor: true } });
    if (!appointment) throw new HttpError(404, "Appointment was not found.");
    if (user.role === "PATIENT" && appointment.patientId !== user.id) throw new HttpError(403, "You do not have access to this appointment.");
    if (user.role === "RECEPTIONIST") throw new HttpError(403, "Reception staff cannot change appointment bookings.");

    if (action === "cancel") {
      if (!["PATIENT", "ADMIN"].includes(user.role)) throw new HttpError(403, "You do not have permission to cancel this appointment.");
      if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(appointment.status)) throw new HttpError(409, "This appointment can no longer be cancelled.");
      if (appointment.startsAt <= new Date()) throw new HttpError(409, "An appointment that has already started cannot be cancelled online.");
      if (appointment.queueEntry && appointment.queueEntry.status !== "WAITING") throw new HttpError(409, "A checked-in appointment must be managed by reception staff.");
      const updated = await prisma.$transaction(async (tx) => {
        const current = await tx.appointment.findUniqueOrThrow({ where: { id } });
        if (current.status === "CANCELLED") return current;
        const result = await tx.appointment.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), reservationExpiresAt: null } });
        await tx.appointmentSlot.updateMany({ where: { id: current.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
        if (appointment.queueEntry) await tx.queueEntry.update({ where: { id: appointment.queueEntry.id }, data: { status: "CANCELLED" } });
        await tx.notification.create({ data: { userId: current.patientId, kind: "appointment", title: "Appointment cancelled", message: `Booking ${current.bookingReference} has been cancelled.` } });
        await tx.auditLog.create({ data: { actorId: user.id, action: "appointment.cancelled", targetType: "Appointment", targetId: id } });
        return result;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ appointment: updated });
    }

    if (action === "reschedule") {
      if (user.role !== "PATIENT") throw new HttpError(403, "Only patients can reschedule their own appointment online.");
      const slotId = typeof body.slotId === "string" ? body.slotId : "";
      if (!slotId) throw new HttpError(400, "Choose a new appointment time.");
      if (appointment.status !== "CONFIRMED" || appointment.queueEntry) throw new HttpError(409, "This appointment is not eligible for online rescheduling.");
      const result = await prisma.$transaction(async (tx) => {
        await releaseExpiredReservations(tx);
        const current = await tx.appointment.findUniqueOrThrow({ where: { id } });
        const newSlot = await tx.appointmentSlot.findUnique({ where: { id: slotId }, include: { doctor: { include: { department: true } } } });
        if (!newSlot || newSlot.doctorId !== current.doctorId || !newSlot.doctor.active || !newSlot.doctor.department.active || newSlot.startsAt <= new Date()) throw new HttpError(400, "Choose an available time with the same doctor.");
        const reservation = await tx.appointmentSlot.updateMany({ where: { id: slotId, bookedCount: { lt: newSlot.capacity } }, data: { bookedCount: { increment: 1 } } });
        if (!reservation.count) throw new HttpError(409, "That appointment time has just been booked.");
        await tx.appointmentSlot.updateMany({ where: { id: current.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
        const updated = await tx.appointment.update({ where: { id }, data: { slotId, startsAt: newSlot.startsAt, endsAt: newSlot.endsAt } });
        await tx.notification.create({ data: { userId: current.patientId, kind: "appointment", title: "Appointment rescheduled", message: `Booking ${current.bookingReference} has a new time.` } });
        await tx.auditLog.create({ data: { actorId: user.id, action: "appointment.rescheduled", targetType: "Appointment", targetId: id } });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ appointment: result });
    }
    throw new HttpError(400, "Choose a supported appointment action.");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "You already have an appointment in that time slot." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The schedule changed while updating this booking. Please try again." }, { status: 409 });
    return jsonError(error);
  }
}
