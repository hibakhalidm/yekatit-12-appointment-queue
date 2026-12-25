import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { Brand } from "@/components/PortalShell";

export function PublicFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <main className="marketing"><header className="marketing-header"><Link href="/"><Brand /></Link><nav className="public-nav"><Link href="/departments">Departments</Link><Link href="/doctors">Doctors</Link><Link href="/about">About</Link></nav><div className="public-actions"><Link className="button secondary" href="/login">Log in</Link><Link className="button" href="/register">Book a visit <ArrowRight size={14} /></Link></div></header><section className="public-page"><div className="eyebrow"><span className="eyebrow-dot" /> Yekatit 12 Hospital · Addis Ababa</div><h1>{title}</h1><p className="public-lede">{subtitle}</p>{children}</section><footer className="footer"><div className="footer-inner"><Brand /><span><MapPin size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />Addis Ababa, Ethiopia</span><span><Phone size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />For emergencies, contact the hospital directly.</span></div></footer></main>;
}
