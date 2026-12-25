import Link from "next/link";
import { ArrowRight, CalendarCheck2, Clock3, HeartPulse, ShieldCheck, Stethoscope, UsersRound, Activity, Bone, Baby, ScanFace } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Brand } from "@/components/PortalShell";

const departmentIcons: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = { "heart-pulse": HeartPulse, baby: Baby, bone: Bone, "scan-face": ScanFace, stethoscope: Stethoscope };

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "ADMIN" ? "/admin" : user.role === "RECEPTIONIST" ? "/reception" : "/patient");
  const departments = await prisma.department.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 5 });
  return <main className="marketing">
    <header className="marketing-header"><Link href="/"><Brand /></Link><nav className="public-nav"><Link href="/departments">Departments</Link><Link href="/doctors">Doctors</Link><Link href="/about">About</Link></nav><div className="public-actions"><Link className="button secondary" href="/login">Log in</Link><Link className="button" href="/register">Book an appointment <ArrowRight size={15} /></Link></div></header>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot" /> Outpatient care, made easier</div><h1>Care that fits <span>your day.</span></h1><p>Book your hospital visit from home, choose a time that works for you, and follow your place in the queue while you get ready.</p><div className="hero-actions"><Link className="button" href="/register">Book your visit <ArrowRight size={16} /></Link><Link className="button secondary" href="/login">I have an account</Link></div><div className="hero-note"><ShieldCheck size={15} color="#398a7d" /> Your appointment details stay private and secure</div></div>
      <div className="hero-art"><div className="hero-float"><i><Clock3 size={15} /></i> Live queue updates</div><div className="hero-card"><div className="hero-card-top"><span>Next appointment</span><span style={{ color: "#51a690" }}>● confirmed</span></div><div className="hero-doctor"><div className="doctor-photo">MB</div><div><strong>Dr. Mekdes Bekele</strong><small>Cardiology · Outpatient care</small></div></div><div className="hero-date"><div><strong>Wednesday, 18 June</strong><small>Appointment window · 9:20 AM</small></div><div className="hero-date-mark"><CalendarCheck2 size={19} /></div></div><div className="hero-slot-row"><span className="hero-slot active">9:20 AM</span><span className="hero-slot">9:40 AM</span><span className="hero-slot">10:00 AM</span></div></div></div>
    </section>
    <div className="trust-row"><strong>Designed for a smoother visit</strong><span className="trust-item"><CalendarCheck2 size={15} /> Book remotely</span><span className="trust-item"><Clock3 size={15} /> Track your queue</span><span className="trust-item"><UsersRound size={15} /> Staff-guided check-in</span></div>
    <section className="section" id="departments"><div className="section-heading"><div><div className="eyebrow">Find the right care</div><h2 style={{ marginTop: 12 }}>Explore departments</h2><p>Browse outpatient services and available doctors.</p></div><Link className="text-link" href="/register">Start booking <ArrowRight size={13} style={{ verticalAlign: "middle" }} /></Link></div><div className="dept-grid">{departments.map((department) => { const Icon = departmentIcons[department.icon] || Activity; return <Link key={department.id} href="/register" className="dept-card"><div className="dept-icon"><Icon size={20} /></div><h3>{department.name}</h3><p>{department.description}</p></Link>; })}</div></section>
    <section className="section" id="how-it-works" style={{ paddingTop: 20 }}><div className="section-heading"><div><div className="eyebrow">A few simple steps</div><h2 style={{ marginTop: 12 }}>From booking to check-in</h2></div></div><div className="dept-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}><div className="dept-card"><div className="dept-icon">01</div><h3>Choose a doctor and time</h3><p>See departments, doctor schedules, and open appointment slots.</p></div><div className="dept-card"><div className="dept-icon">02</div><h3>Get your confirmation</h3><p>Keep your booking reference and appointment information in one place.</p></div><div className="dept-card"><div className="dept-icon">03</div><h3>Follow your queue</h3><p>Check your queue number and estimated wait before you arrive.</p></div></div></section>
    <footer className="footer" id="contact"><div className="footer-inner"><Brand /><span>Yekatit 12 Hospital · Addis Ababa, Ethiopia</span><span>For emergencies, contact the hospital directly.</span></div></footer>
  </main>;
}
