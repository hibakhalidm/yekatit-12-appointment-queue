import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, HttpError } from "@/lib/http";
import { localTimeToUtc } from "@/lib/time";

export async function GET(request: Request) {
  try {
    await requireUser(["RECEPTIONIST", "ADMIN"]);
    const date = new URL(request.url).searchParams.get("date") || new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Choose a valid date.");
    const start = localTimeToUtc(date, "00:00");
    const end = localTimeToUtc(date, "23:59");
    const appointments = await prisma.appointment.findMany({
      where: { startsAt: { gte: start, lte: end } },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, phone: true, email: true, patient: { select: { walkInPhone: true } } } },
        doctor: { include: { department: true } },
        queueEntry: true,
      },
      orderBy: [{ doctor: { lastName: "asc" } }, { startsAt: "asc" }],
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return jsonError(error);
  }
}
