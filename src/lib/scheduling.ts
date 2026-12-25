import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { localTimeToUtc, weekdayForLocalDate } from "@/lib/time";

export function isSlotAvailable({ capacity, bookedCount, activeBookings, startsAt, now = new Date() }: { capacity: number; bookedCount: number; activeBookings: number; startsAt: Date; now?: Date }) {
  return startsAt > now && bookedCount < capacity && activeBookings < capacity;
}

export function dateIsBookable(dateKey: string, now = new Date()) {
  const weekday = weekdayForLocalDate(dateKey);
  if (weekday === null) return false;
  const start = localTimeToUtc(dateKey, "00:00");
  const today = localTimeToUtc(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit" }).format(now), "00:00");
  const lastDay = new Date(today.getTime() + 60 * 86_400_000);
  return start >= today && start <= lastDay;
}

export async function ensureSlotsForDate(doctorId: string, dateKey: string) {
  if (!dateIsBookable(dateKey)) throw new HttpError(400, "Choose a date within the next 60 days.");
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { active: true, department: { select: { active: true } } } });
  if (!doctor?.active || !doctor.department.active) return [];
  const weekday = weekdayForLocalDate(dateKey);
  const schedule = await prisma.doctorSchedule.findUnique({ where: { doctorId_weekday: { doctorId, weekday: weekday! } } });
  if (!schedule?.active) return [];
  const [startHour, startMinute] = schedule.startTime.split(":").map(Number);
  const [endHour, endMinute] = schedule.endTime.split(":").map(Number);
  let minuteOfDay = startHour * 60 + startMinute;
  const endOfDay = endHour * 60 + endMinute;
  const slotMinutes = Math.max(10, Math.min(180, schedule.slotDurationMinutes));
  const capacity = Math.max(1, Math.min(80, schedule.dailyCapacity));
  const data: Array<{ doctorId: string; startsAt: Date; endsAt: Date; capacity: number }> = [];
  while (minuteOfDay + slotMinutes <= endOfDay && data.length < capacity) {
    const startTime = `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`;
    const endMinuteOfDay = minuteOfDay + slotMinutes;
    const endTime = `${String(Math.floor(endMinuteOfDay / 60)).padStart(2, "0")}:${String(endMinuteOfDay % 60).padStart(2, "0")}`;
    data.push({ doctorId, startsAt: localTimeToUtc(dateKey, startTime), endsAt: localTimeToUtc(dateKey, endTime), capacity: 1 });
    minuteOfDay += slotMinutes;
  }
  for (const slot of data) {
    await prisma.appointmentSlot.upsert({
      where: { doctorId_startsAt: { doctorId: slot.doctorId, startsAt: slot.startsAt } },
      update: {},
      create: slot,
    });
  }
  const startsAfter = localTimeToUtc(dateKey, "00:00");
  const nextDay = new Date(startsAfter.getTime() + 86_400_000);
  const slots = await prisma.appointmentSlot.findMany({
    where: { doctorId, startsAt: { gte: startsAfter, lt: nextDay } },
    include: { appointments: { where: { OR: [{ status: "CONFIRMED" }, { status: "PENDING_PAYMENT", reservationExpiresAt: { gt: new Date() } }] }, select: { id: true } } },
    orderBy: { startsAt: "asc" },
  });
  const generatedTimes = new Set(data.map((slot) => slot.startsAt.getTime()));
  return slots.filter((slot) => generatedTimes.has(slot.startsAt.getTime())).map((slot) => ({
    id: slot.id,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    available: isSlotAvailable({ capacity: slot.capacity, bookedCount: slot.bookedCount, activeBookings: slot.appointments.length, startsAt: slot.startsAt }),
  }));
}

export async function releaseExpiredReservations(tx: Prisma.TransactionClient) {
  const expired = await tx.appointment.findMany({
    where: { status: "PENDING_PAYMENT", reservationExpiresAt: { lte: new Date() } },
    select: { id: true, slotId: true },
  });
  for (const item of expired) {
    const changed = await tx.appointment.updateMany({ where: { id: item.id, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    if (changed.count) await tx.appointmentSlot.updateMany({ where: { id: item.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
  }
}
