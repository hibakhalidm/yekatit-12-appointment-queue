import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const schedules = await prisma.doctorSchedule.findMany({ include: { doctor: { include: { department: true } } }, orderBy: [{ doctor: { lastName: "asc" } }, { weekday: "asc" }] });
    return NextResponse.json({ schedules });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const doctorId = typeof body.doctorId === "string" ? body.doctorId : "";
    const weekday = Number(body.weekday);
    const startTime = typeof body.startTime === "string" ? body.startTime : "";
    const endTime = typeof body.endTime === "string" ? body.endTime : "";
    const duration = Number(body.slotDurationMinutes);
    const capacity = Number(body.dailyCapacity);
    if (!doctorId || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !timePattern.test(startTime) || !timePattern.test(endTime) || startTime >= endTime || !Number.isInteger(duration) || duration < 10 || duration > 180 || !Number.isInteger(capacity) || capacity < 1 || capacity > 80) throw new HttpError(400, "Enter a valid work day, shift, duration, and daily capacity.");
    const schedule = await prisma.doctorSchedule.upsert({
      where: { doctorId_weekday: { doctorId, weekday } },
      update: { startTime, endTime, slotDurationMinutes: duration, dailyCapacity: capacity, active: body.active !== false },
      create: { doctorId, weekday, startTime, endTime, slotDurationMinutes: duration, dailyCapacity: capacity, active: body.active !== false },
    });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "doctor.schedule_changed", targetType: "DoctorSchedule", targetId: schedule.id } });
    return NextResponse.json({ schedule });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2003") return NextResponse.json({ error: "Choose an existing doctor." }, { status: 400 });
    return jsonError(error);
  }
}
