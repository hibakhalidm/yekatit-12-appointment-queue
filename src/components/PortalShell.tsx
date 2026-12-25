"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ClipboardList, LayoutDashboard, LogOut, Settings, Stethoscope, Users, Activity, Building2, UserRound, CreditCard, Clock3, HeartPulse } from "lucide-react";
import type { SessionUser } from "@/lib/auth";

const shared = [{ label: "Overview", href: "/patient", icon: LayoutDashboard }];
const patientLinks = [
  ...shared,
  { label: "Appointments", href: "/patient?tab=appointments", icon: CalendarDays },
  { label: "Queue tracking", href: "/patient?tab=queue", icon: Clock3 },
  { label: "My profile", href: "/patient?tab=profile", icon: UserRound },
];
const receptionLinks = [
  { label: "Today’s desk", href: "/reception", icon: LayoutDashboard },
  { label: "Appointments", href: "/reception?tab=appointments", icon: CalendarDays },
  { label: "Live queues", href: "/reception?tab=queues", icon: Activity },
];
const adminLinks = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Doctors & schedules", href: "/admin?tab=doctors", icon: Stethoscope },
  { label: "Appointments", href: "/admin?tab=appointments", icon: CalendarDays },
  { label: "Departments", href: "/admin?tab=departments", icon: Building2 },
  { label: "Staff & access", href: "/admin?tab=staff", icon: Users },
  { label: "Payments", href: "/admin?tab=payments", icon: CreditCard },
  { label: "Settings", href: "/admin?tab=settings", icon: Settings },
];

function initials(user: SessionUser) {
  return `${user.firstName[0] || ""}${user.lastName[0] || ""}`.toUpperCase();
}

export function Brand() {
  return <div className="brand"><div className="brand-mark"><HeartPulse size={21} strokeWidth={2.5} /></div><div className="brand-copy">Yekatit 12<small>Hospital portal</small></div></div>;
}

export function PortalShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const links = user.role === "ADMIN" ? adminLinks : user.role === "RECEPTIONIST" ? receptionLinks : patientLinks;
  const roleLabel = user.role === "ADMIN" ? "Administrator" : user.role === "RECEPTIONIST" ? "Reception staff" : "Patient account";
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }
  return <div className="portal-layout">
    <aside className="sidebar">
      <Link href={user.role === "ADMIN" ? "/admin" : user.role === "RECEPTIONIST" ? "/reception" : "/patient"}><Brand /></Link>
      <div className="side-label">Workspace</div>
      <nav className="side-nav">
        {links.map(({ label, href, icon: Icon }) => {
          const base = href.split("?")[0];
          const active = pathname === base && (href.includes("tab=") ? false : true) || pathname === base && href === `/${user.role.toLowerCase()}`;
          return <Link key={label} className={`side-link ${active ? "active" : ""}`} href={href}><Icon size={17} strokeWidth={1.9} />{label}</Link>;
        })}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-help"><strong>Need assistance?</strong>Call the outpatient desk or visit reception for help with your booking.</div>
      <div className="sidebar-user"><div className="avatar">{initials(user)}</div><div><strong>{user.firstName} {user.lastName}</strong><small>{roleLabel}</small></div><button className="logout-button" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={15} /></button></div>
    </aside>
    <main className="portal-main">
      <header className="topbar"><div className="crumb">Yekatit 12 <span style={{ color: "#c0cdca", margin: "0 8px" }}>/</span> {roleLabel}</div><div className="topbar-right"><span className="topbar-date">Addis Ababa · {new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", dateStyle: "medium" }).format(new Date())}</span><span className="status confirmed">Portal secure</span></div></header>
      {children}
    </main>
  </div>;
}

export function PageHead({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <div className="page-head"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="head-actions">{action}</div>}</div>;
}

export function StatusPill({ value }: { value: string }) {
  return <span className={`status ${value.toLowerCase()}`}>{value.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}</span>;
}

export function Avatar({ name }: { name: string }) {
  const words = name.split(" ").filter(Boolean);
  return <div className="avatar">{`${words[0]?.[0] || "?"}${words.at(-1)?.[0] || ""}`.toUpperCase()}</div>;
}
