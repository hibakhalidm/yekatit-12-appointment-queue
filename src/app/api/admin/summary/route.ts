import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { localTimeToUtc } from "@/lib/time";

export async function GET(request: Request) {
  try {
    await requireUser(["ADMIN"]);
    const url = new URL(request.url);
    const period = url.searchParams.get("period") || "today";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date());
    const todayStart = localTimeToUtc(today, "00:00");
    const start = period === "month" ? new Date(todayStart.getTime() - 29 * 86_400_000) : period === "week" ? new Date(todayStart.getTime() - 6 * 86_400_000) : todayStart;
    const end = new Date(todayStart.getTime() + 86_400_000);
    const [appointmentsToday, pending, completed, doctorCount, departmentCount, patientCount, recentAppointments, payments] = await Promise.all([
      prisma.appointment.count({ where: { startsAt: { gte: start, lt: end }, status: { not: "CANCELLED" } } }),
      prisma.appointment.count({ where: { startsAt: { gte: start, lt: end }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } } }),
      prisma.appointment.count({ where: { startsAt: { gte: start, lt: end }, status: "COMPLETED" } }),
      prisma.doctor.count({ where: { active: true } }),
      prisma.department.count({ where: { active: true } }),
      prisma.user.count({ where: { role: "PATIENT", active: true } }),
      prisma.appointment.findMany({ where: { startsAt: { gte: start, lt: end } }, include: { doctor: { include: { department: true } }, patient: { select: { id: true, firstName: true, lastName: true } }, queueEntry: true }, orderBy: { startsAt: "asc" }, take: 12 }),
      prisma.payment.findMany({ where: { createdAt: { gte: start, lt: end } }, include: { appointment: { select: { patient: { select: { firstName: true, lastName: true } }, doctor: { select: { firstName: true, lastName: true } } } } }, orderBy: { createdAt: "desc" }, take: 12 }),
    ]);
    return NextResponse.json({ period, appointmentCount: appointmentsToday, pending, completed, doctorCount, departmentCount, patientCount, recentAppointments, payments });
  } catch (error) {
    return jsonError(error);
  }
}
