import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, HttpError } from "@/lib/http";
import { verifyStoredPayment } from "@/lib/payments/service";

export async function GET(request: Request) {
  try {
    const user = await requireUser(["PATIENT", "ADMIN"]);
    const reference = new URL(request.url).searchParams.get("reference");
    if (!reference) throw new HttpError(400, "Payment reference is required.");
    const payment = await verifyStoredPayment(reference, user.role === "PATIENT" ? user.id : undefined);
    const appointment = await prisma.appointment.findUnique({ where: { id: payment.appointmentId }, select: { status: true } });
    return NextResponse.json({ payment: { id: payment.id, status: payment.status, appointmentStatus: appointment?.status, currency: payment.currency, amountCents: payment.amountCents, merchantReference: payment.merchantReference } });
  } catch (error) {
    return jsonError(error);
  }
}
