import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, requireSameOrigin, HttpError } from "@/lib/http";
import { initializeStoredPayment } from "@/lib/payments/service";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["PATIENT", "ADMIN"]);
    const { id } = await context.params;
    const payment = await prisma.payment.findUnique({ where: { id }, include: { appointment: true } });
    if (!payment) throw new HttpError(404, "Payment was not found.");
    if (user.role === "PATIENT" && payment.appointment.patientId !== user.id) throw new HttpError(403, "You do not have access to this payment.");
    const initialized = await initializeStoredPayment(id);
    return NextResponse.json({ checkoutUrl: initialized.checkoutUrl });
  } catch (error) {
    return jsonError(error);
  }
}
