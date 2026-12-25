import { randomBytes } from "node:crypto";
import { AppointmentStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";
import { initializeStoredPayment } from "@/lib/payments/service";
import { releaseExpiredReservations } from "@/lib/scheduling";
import { localDateKey } from "@/lib/time";

function shortReference(prefix: string) {
  return `${prefix}${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`.slice(0, 20);
}

export async function GET() {
  try {
    const user = await requireUser();
    const isPatient = user.role === "PATIENT";
    const appointments = await prisma.appointment.findMany({
      where: isPatient ? { patientId: user.id } : {},
      include: {
        doctor: { include: { department: true } },
        patient: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
        queueEntry: true,
      },
      orderBy: { startsAt: isPatient ? "asc" : "desc" },
      take: 100,
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["PATIENT"]);
    const body = await readJson(request);
    const slotId = typeof body.slotId === "string" ? body.slotId : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "";
    if (!slotId) throw new HttpError(400, "Choose an available appointment time.");
    const setting = await prisma.systemSetting.findUnique({ where: { key: "appointmentFeesEnabled" } });
    const feesEnabled = setting?.value === "true";
    if (feesEnabled && !process.env.CHAPA_SECRET_KEY) throw new HttpError(503, "Appointment fees are enabled, but the hospital has not configured a Chapa key.");

    const bookingReference = shortReference("YK12-");
    const merchantReference = shortReference("YK");
    const created = await prisma.$transaction(async (tx) => {
      await releaseExpiredReservations(tx);
      const slot = await tx.appointmentSlot.findUnique({ where: { id: slotId }, include: { doctor: { include: { department: true } } } });
      if (!slot || !slot.doctor.active || !slot.doctor.department.active || slot.startsAt <= new Date()) throw new HttpError(409, "That appointment time is no longer available.");
      if (feesEnabled && slot.doctor.consultationFeeCents < 100) throw new HttpError(409, "This doctor’s appointment fee is not configured. Contact hospital reception.");
      const reservation = await tx.appointmentSlot.updateMany({ where: { id: slot.id, bookedCount: { lt: slot.capacity } }, data: { bookedCount: { increment: 1 } } });
      if (reservation.count !== 1) throw new HttpError(409, "That appointment time has just been booked. Choose another time.");
      const reservationExpiresAt = feesEnabled ? new Date(Date.now() + 15 * 60_000) : null;
      const appointment = await tx.appointment.create({
        data: {
          bookingReference,
          patientId: user.id,
          doctorId: slot.doctorId,
          slotId: slot.id,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          reason: reason || null,
          status: feesEnabled ? "PENDING_PAYMENT" : "CONFIRMED",
          paymentStatus: feesEnabled ? "PENDING" : "NOT_REQUIRED",
          reservationExpiresAt,
        },
        include: { doctor: { include: { department: true } }, patient: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } },
      });
      const payment = feesEnabled ? await tx.payment.create({
        data: { appointmentId: appointment.id, amountCents: slot.doctor.consultationFeeCents, currency: "ETB", merchantReference, expiresAt: reservationExpiresAt },
      }) : null;
      await tx.notification.create({ data: { userId: user.id, kind: "appointment", title: feesEnabled ? "Appointment held" : "Appointment confirmed", message: feesEnabled ? `Complete payment for your appointment with Dr. ${slot.doctor.firstName} ${slot.doctor.lastName} within 15 minutes.` : `Your appointment with Dr. ${slot.doctor.firstName} ${slot.doctor.lastName} is confirmed.` } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "appointment.created", targetType: "Appointment", targetId: appointment.id, metadata: { bookingReference, status: appointment.status } } });
      return { appointment, payment };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!created.payment) return NextResponse.json({ appointment: created.appointment }, { status: 201 });
    try {
      const initialized = await initializeStoredPayment(created.payment.id);
      return NextResponse.json({ appointment: created.appointment, payment: { ...created.payment, checkoutUrl: initialized.checkoutUrl } }, { status: 201 });
    } catch (error) {
      console.warn("Chapa checkout initialization did not complete", error);
      return NextResponse.json({ appointment: created.appointment, payment: created.payment, checkoutPending: true }, { status: 202 });
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "You already have an appointment in that time slot." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The schedule changed while booking. Refresh the available times and try again." }, { status: 409 });
    return jsonError(error);
  }
}
