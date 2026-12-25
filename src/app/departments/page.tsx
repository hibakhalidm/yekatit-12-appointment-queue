import Link from "next/link";
import { Activity, Baby, Bone, HeartPulse, ScanFace, Stethoscope, UsersRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicFrame } from "@/components/PublicFrame";

export const dynamic = "force-dynamic";

const icons: Record<string, React.ComponentType<{ size?: number }>> = { "heart-pulse": HeartPulse, baby: Baby, bone: Bone, "scan-face": ScanFace, stethoscope: Stethoscope };

export default async function DepartmentsPage() {
  const departments = await prisma.department.findMany({ where: { active: true }, include: { _count: { select: { doctors: { where: { active: true } } } } }, orderBy: { name: "asc" } });
  return <PublicFrame title="Outpatient departments" subtitle="Find the outpatient team and service that best matches your visit."><div className="public-card-grid">{departments.map((department) => { const Icon = icons[department.icon] || Activity; return <article className="dept-card" key={department.id}><div className="dept-icon"><Icon size={20} /></div><h3>{department.name}</h3><p>{department.description}</p><div className="directory-foot"><span><UsersRound size={13} /> {department._count.doctors} active doctors</span><Link className="text-link" href={`/doctors?department=${department.id}`}>View doctors</Link></div></article>; })}</div><div className="public-cta"><div><strong>Ready to choose a visit time?</strong><p>Create an account to see open appointment slots.</p></div><Link className="button" href="/register">Book a visit <Stethoscope size={14} /></Link></div></PublicFrame>;
}
