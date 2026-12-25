"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LockKeyhole, UserRoundPlus } from "lucide-react";
import { Brand } from "@/components/PortalShell";

type AuthFormProps = { mode: "login" | "register" };

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const isRegister = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign you in.");
      const role = result.user.role;
      router.push(role === "ADMIN" ? "/admin" : role === "RECEPTIONIST" ? "/reception" : "/patient");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page"><div className="auth-wrap">
    <section className="auth-art"><Link href="/"><Brand /></Link><div className="auth-art-quote"><div className="eyebrow"><span className="eyebrow-dot" /> Your care, on your time</div><h2>Less waiting.<br />More peace of mind.</h2><p>Book an outpatient visit, keep your appointment details close, and follow your queue from your phone.</p></div><Link className="text-link" href="/"><ArrowLeft size={14} style={{ verticalAlign: "middle", marginRight: 6 }} /> Back to the hospital website</Link></section>
    <section className="auth-panel"><Link href="/" className="text-link"><ArrowLeft size={13} style={{ verticalAlign: "middle", marginRight: 5 }} /> Home</Link><h1>{isRegister ? "Create your account" : "Welcome back"}</h1><p>{isRegister ? "Start with a patient account to book an appointment." : "Sign in to manage your appointment and queue."}</p>
      <form className="form-stack" onSubmit={submit}>
        {isRegister && <div className="form-row"><div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" autoComplete="given-name" required minLength={2} maxLength={60} placeholder="Abebe" /></div><div className="field"><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" autoComplete="family-name" required minLength={2} maxLength={60} placeholder="Kebede" /></div></div>}
        <div className="field"><label htmlFor="email">{isRegister ? "Email address" : "Email or phone number"}</label><input id="email" type={isRegister ? "email" : "text"} name="email" autoComplete={isRegister ? "email" : "username"} required placeholder={isRegister ? "you@example.com" : "you@example.com or +251 9…"} /></div>
        {isRegister && <div className="field"><label htmlFor="phone">Phone number <span className="muted">(optional)</span></label><input id="phone" name="phone" autoComplete="tel" placeholder="+251 9..." /></div>}
        <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" name="password" autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 10 : undefined} required placeholder={isRegister ? "At least 10 characters" : "Enter your password"} /></div>
        {isRegister && <div className="form-help">By creating an account, you confirm these details are yours to use for appointment management.</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button" style={{ width: "100%", marginTop: 4 }} disabled={pending}>{isRegister ? <UserRoundPlus size={15} /> : <LockKeyhole size={15} />}{pending ? "Please wait…" : isRegister ? "Create patient account" : "Sign in"}<ArrowRight size={14} /></button>
      </form>
      {isRegister ? <div className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></div> : <><div className="demo-box"><strong>Demonstration accounts</strong><br />Patient: patient@yekatit12.demo · Reception: reception@yekatit12.demo · Admin: admin@yekatit12.demo<br />Password for all demo accounts: <strong>Yekatit12Demo!2026</strong></div><div className="auth-switch">New to the portal? <Link href="/register">Create a patient account</Link></div></>}
    </section>
  </div></main>;
}
