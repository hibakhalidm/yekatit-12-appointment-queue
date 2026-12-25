import Link from "next/link";
import { CalendarDays, Clock3, Stethoscope } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicFrame } from "@/components/PublicFrame";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ department?: string }> };

export default async function DoctorsPage({ searchParams }: Props) {
  const { department } = await searchParams;
  const doctors = await prisma.doctor.findMany({ where: { active: true, ...(department ? { departmentId: department } : {}) }, include: { department: true, schedules: { where: { active: true }, orderBy: { weekday: "asc" } } }, orderBy: [{ department: { name: "asc" } }, { lastName: "asc" }] });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return <PublicFrame title="Meet the outpatient doctors" subtitle="Browse the active doctor directory and the weekly schedule published by hospital staff."><div className="doctor-directory">{doctors.map((doctor) => <article className="doctor-card" key={doctor.id}><div className="doctor-photo">{`${doctor.firstName[0]}${doctor.lastName[0]}`}</div><div className="doctor-card-main"><div className="doctor-card-title"><div><h2>Dr. {doctor.firstName} {doctor.lastName}</h2><span>{doctor.specialty} · {doctor.department.name}</span></div>{doctor.demoRecord && <span className="status pending">Demo record</span>}</div><p>{doctor.bio || "Outpatient consultations by appointment."}</p><div className="schedule-tags">{doctor.schedules.map((schedule) => <span key={schedule.id}><CalendarDays size={12} /> {days[schedule.weekday]} · {schedule.startTime}–{schedule.endTime}</span>)}{!doctor.schedules.length && <span><Clock3 size={12} /> Schedule not published</span>}</div></div><Link className="button small ghost" href="/register">Book <Stethoscope size={13} /></Link></article>)}</div>{!doctors.length && <div className="panel empty-state">No active doctors are listed in this department yet.</div>}<div className="public-cta"><div><strong>Choose an open appointment slot</strong><p>Available slots reflect published weekly schedules.</p></div><Link className="button" href="/register">Start booking <CalendarDays size={14} /></Link></div></PublicFrame>;
}
