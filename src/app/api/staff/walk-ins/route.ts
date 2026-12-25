import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { hashPassword, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";
import { initializeStoredPayment } from "@/lib/payments/service";
import { releaseExpiredReservations } from "@/lib/scheduling";
import { localDateKey } from "@/lib/time";

function reference(prefix: string) {
  return `${prefix}${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`.slice(0, 20);
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const staff = await requireUser(["RECEPTIONIST", "ADMIN"]);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const inputPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const phone = inputPhone.replace(/[\s-]/g, "");
    const slotId = typeof body.slotId === "string" ? body.slotId : "";
    if (firstName.length < 2 || lastName.length < 2 || firstName.length > 60 || lastName.length > 60 || !slotId) throw new HttpError(400, "Enter the patient name and choose an available time.");
    if (phone && !/^\+?[0-9]{9,16}$/.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
    const feeSetting = await prisma.systemSetting.findUnique({ where: { key: "appointmentFeesEnabled" } });
    const feesEnabled = feeSetting?.value === "true";
    if (feesEnabled && !process.env.CHAPA_SECRET_KEY) throw new HttpError(503, "Appointment fees are enabled, but Chapa is not configured on the server.");
    const generatedPassword = `walk-in-${randomBytes(24).toString("hex")}`;
    const passwordHash = await hashPassword(generatedPassword);
    const bookingReference = reference("YK12-");
    const merchantReference = reference("YK");
    const created = await prisma.$transaction(async (tx) => {
      await releaseExpiredReservations(tx);
      const slot = await tx.appointmentSlot.findUnique({ where: { id: slotId }, include: { doctor: { include: { department: true } } } });
      if (!slot || !slot.doctor.active || !slot.doctor.department.active || slot.startsAt <= new Date() || localDateKey(slot.startsAt) !== localDateKey(new Date())) throw new HttpError(409, "Choose an available appointment time for today.");
      if (feesEnabled && slot.doctor.consultationFeeCents < 100) throw new HttpError(409, "This doctor’s appointment fee is not configured.");
      let patient = phone ? await tx.user.findFirst({ where: { role: "PATIENT", OR: [{ phone }, { patient: { is: { walkInPhone: phone } } }] } }) : null;
      if (patient && !patient.active) throw new HttpError(409, "That phone number is linked to an inactive patient account.");
      if (!patient) {
        const email = `walkin-${randomBytes(12).toString("hex")}@walkin.yekatit12.local`;
        patient = await tx.user.create({ data: { firstName, lastName, email, passwordHash, role: "PATIENT", active: true, patient: { create: { walkInPhone: phone || null } } } });
      }
      const reservation = await tx.appointmentSlot.updateMany({ where: { id: slot.id, bookedCount: { lt: slot.capacity } }, data: { bookedCount: { increment: 1 } } });
      if (!reservation.count) throw new HttpError(409, "That appointment time has just been booked.");
      const expiresAt = feesEnabled ? new Date(Date.now() + 15 * 60_000) : null;
      const appointment = await tx.appointment.create({
        data: { bookingReference, patientId: patient.id, doctorId: slot.doctorId, slotId: slot.id, startsAt: slot.startsAt, endsAt: slot.endsAt, reason: "Walk-in registration", status: feesEnabled ? "PENDING_PAYMENT" : "CONFIRMED", paymentStatus: feesEnabled ? "PENDING" : "NOT_REQUIRED", reservationExpiresAt: expiresAt },
        include: { doctor: { include: { department: true } }, patient: { select: { firstName: true, lastName: true } } },
      });
      const payment = feesEnabled ? await tx.payment.create({ data: { appointmentId: appointment.id, amountCents: slot.doctor.consultationFeeCents, currency: "ETB", merchantReference, expiresAt } }) : null;
      await tx.auditLog.create({ data: { actorId: staff.id, action: "walk_in.created", targetType: "Appointment", targetId: appointment.id, metadata: { bookingReference, doctorId: slot.doctorId } } });
      return { appointment, payment };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!created.payment) return NextResponse.json({ appointment: created.appointment }, { status: 201 });
    try {
      const initialized = await initializeStoredPayment(created.payment.id);
      return NextResponse.json({ appointment: created.appointment, checkoutUrl: initialized.checkoutUrl }, { status: 201 });
    } catch (error) {
      console.warn("Chapa walk-in checkout initialization did not complete", error);
      return NextResponse.json({ appointment: created.appointment, payment: created.payment, checkoutPending: true }, { status: 202 });
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The schedule changed during walk-in registration. Try again." }, { status: 409 });
    return jsonError(error);
  }
}
