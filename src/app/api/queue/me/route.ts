import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const entries = await prisma.queueEntry.findMany({
      where: { appointment: { patientId: user.id }, status: { in: ["WAITING", "CALLED", "IN_CONSULTATION"] } },
      include: { doctor: { include: { department: true } }, appointment: { select: { startsAt: true, bookingReference: true } } },
      orderBy: { queueNumber: "asc" },
    });
    const queue = await Promise.all(entries.map(async (entry) => {
      const ahead = await prisma.queueEntry.count({ where: { doctorId: entry.doctorId, localDate: entry.localDate, queueNumber: { lt: entry.queueNumber }, status: { in: ["WAITING", "CALLED", "IN_CONSULTATION"] } } });
      const beingSeen = await prisma.queueEntry.findFirst({ where: { doctorId: entry.doctorId, localDate: entry.localDate, status: "IN_CONSULTATION" }, select: { queueNumber: true } });
      const average = Number((await prisma.systemSetting.findUnique({ where: { key: "queueAverageMinutes" } }))?.value || "20");
      return { ...entry, aheadCount: ahead, currentQueueNumber: beingSeen?.queueNumber ?? null, estimatedWaitMinutes: ahead * average };
    }));
    return NextResponse.json({ queue });
  } catch (error) {
    return jsonError(error);
  }
}
