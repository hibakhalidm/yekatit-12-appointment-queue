"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, CircleHelp, Clock3, CreditCard, Plus, RefreshCw, Search, ShieldCheck, Stethoscope, X } from "lucide-react";
import { Avatar, PageHead, PortalShell, StatusPill } from "@/components/PortalShell";
import type { SessionUser } from "@/lib/auth";
import { formatAddisTime, formatEthiopianDate } from "@/lib/time";

type Doctor = { id: string; firstName: string; lastName: string; specialty: string; bio: string; consultationFeeCents: number; departmentId: string; department: { name: string }; schedules: Array<{ weekday: number }> };
type Appointment = { id: string; bookingReference: string; startsAt: string; endsAt: string; status: string; paymentStatus: string; reason?: string | null; doctor: Doctor; payments: Array<{ id: string; checkoutUrl?: string | null; amountCents: number; status: string }>; queueEntry?: { queueNumber: number; status: string } | null };
type QueueItem = { id: string; queueNumber: number; status: string; aheadCount: number; currentQueueNumber: number | null; estimatedWaitMinutes: number; doctor: Doctor; appointment: { startsAt: string } };
type Department = { id: string; name: string; description: string };
type PatientNotification = { id: string; title: string; message: string; kind: string; readAt: string | null; createdAt: string };
type Tab = "overview" | "appointments" | "queue" | "profile";

function addisDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function nextWeekdays(count = 10) {
  const out: string[] = [];
  const date = new Date();
  while (out.length < count) {
    const key = addisDateKey(date);
    const day = new Date(`${key}T12:00:00+03:00`).getDay();
    if (day !== 0 && day !== 6 && key >= addisDateKey(new Date())) out.push(key);
    date.setDate(date.getDate() + 1);
  }
  return [...new Set(out)];
}
function shortDate(date: string) { return new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", month: "short", day: "numeric" }).format(new Date(date)); }
function formatDate(date: string) { return new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(date)); }
function dateParts(date: string) {
  const value = new Date(date);
  const day = new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", day: "numeric" }).format(value);
  const month = new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", month: "short" }).format(value);
  return { day, month };
}
function messageOf(response: Response, result: Record<string, unknown>) { return response.ok ? "" : typeof result.error === "string" ? result.error : "Please try again."; }

export function PatientDashboard({ user, initialTab = "overview" }: { user: SessionUser; initialTab?: string }) {
  const [tab, setTab] = useState<Tab>(["appointments", "queue", "profile"].includes(initialTab) ? initialTab as Tab : "overview");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [notifications, setNotifications] = useState<PatientNotification[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [departmentId, setDepartmentId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(() => nextWeekdays(1)[0]);
  const [slots, setSlots] = useState<Array<{ id: string; startsAt: string; available: boolean }>>([]);
  const [slotId, setSlotId] = useState("");
  const [reason, setReason] = useState("");
  const [rescheduleId, setRescheduleId] = useState("");
  const [profile, setProfile] = useState({ firstName: user.firstName, lastName: user.lastName, phone: user.phone || "", address: "" });

  async function refresh() {
    setLoading(true);
    try {
      const [appointmentResponse, queueResponse, doctorResponse, departmentResponse, notificationResponse] = await Promise.all([fetch("/api/appointments"), fetch("/api/queue/me"), fetch("/api/doctors"), fetch("/api/departments"), fetch("/api/notifications")]);
      const [appointmentData, queueData, doctorData, departmentData, notificationData] = await Promise.all([appointmentResponse.json(), queueResponse.json(), doctorResponse.json(), departmentResponse.json(), notificationResponse.json()]);
      if (appointmentResponse.ok) setAppointments(appointmentData.appointments);
      if (queueResponse.ok) setQueue(queueData.queue);
      if (doctorResponse.ok) setDoctors(doctorData.doctors);
      if (departmentResponse.ok) setDepartments(departmentData.departments);
      if (notificationResponse.ok) setNotifications(notificationData.notifications);
    } catch {
      setToast("We couldn’t refresh your dashboard. Try again shortly.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {
      fetch("/api/queue/me").then((response) => response.ok ? response.json() : null).then((data) => { if (data) setQueue(data.queue); }).catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!doctorId || !date) { setSlots([]); return; }
    let active = true;
    fetch(`/api/slots?doctorId=${encodeURIComponent(doctorId)}&date=${date}`).then((r) => r.json()).then((data) => { if (active) { setSlots(data.slots || []); setSlotId(""); } }).catch(() => { if (active) setSlots([]); });
    return () => { active = false; };
  }, [doctorId, date]);

  const weekdays = useMemo(() => nextWeekdays(14), []);
  const upcoming = appointments.filter((item) => ["CONFIRMED", "PENDING_PAYMENT"].includes(item.status) && new Date(item.startsAt) >= new Date()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const completed = appointments.filter((item) => item.status === "COMPLETED").length;
  const selectedDoctor = doctors.find((doctor) => doctor.id === doctorId);

  async function book(event: FormEvent) {
    event.preventDefault();
    if (!slotId) return setToast("Select an available time to continue.");
    setBusy(true);
    try {
      const response = rescheduleId
        ? await fetch(`/api/appointments/${rescheduleId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reschedule", slotId }) })
        : await fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slotId, reason }) });
      const result = await response.json();
      const error = messageOf(response, result);
      if (error) throw new Error(error);
      if (result.payment?.checkoutUrl) { window.location.assign(result.payment.checkoutUrl); return; }
      setToast(result.checkoutPending ? "Your time is reserved. Payment setup needs a retry from your appointment list." : rescheduleId ? "Your appointment has been rescheduled." : "Your appointment is confirmed.");
      setRescheduleId("");
      setReason("");
      setTab("appointments");
      await refresh();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }

  async function cancel(appointment: Appointment) {
    if (!window.confirm(`Cancel booking ${appointment.bookingReference}?`)) return;
    const response = await fetch(`/api/appointments/${appointment.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }) });
    const result = await response.json();
    const error = messageOf(response, result);
    if (error) setToast(error); else { setToast("Appointment cancelled. The time is available for another patient."); await refresh(); }
  }

  async function retryPayment(appointment: Appointment) {
    const payment = appointment.payments[0];
    if (!payment) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/payments/${payment.id}/initialize`, { method: "POST" });
      const result = await response.json();
      const error = messageOf(response, result);
      if (error) throw new Error(error);
      window.location.assign(result.checkoutUrl);
    } catch (error) { setToast(error instanceof Error ? error.message : "Unable to open payment checkout."); } finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/patient/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
      const result = await response.json();
      const error = messageOf(response, result);
      if (error) throw new Error(error);
      setToast("Your profile has been updated.");
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not update your profile."); } finally { setBusy(false); }
  }

  function startReschedule(appointment: Appointment) {
    setRescheduleId(appointment.id);
    setDepartmentId(appointment.doctor.departmentId);
    setDoctorId(appointment.doctor.id);
    setDate(weekdays.find((day) => day > addisDateKey(new Date())) || weekdays[0]);
    setTab("overview");
    window.setTimeout(() => document.getElementById("booking-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  return <PortalShell user={user}><div className="page-content">
    {tab === "overview" && <><PageHead title={`Good morning, ${user.firstName}`} subtitle="Here’s your care plan at a glance." action={<button className="button" onClick={() => { setRescheduleId(""); setTab("overview"); document.getElementById("booking-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><Plus size={15} /> Book an appointment</button>} />
      <div className="grid stats"><div className="stat-card"><div className="stat-top">Upcoming visits <div className="stat-icon"><CalendarDays size={16} /></div></div><div className="stat-value">{upcoming.length}</div><div className="stat-caption">Scheduled appointments</div></div><div className="stat-card"><div className="stat-top">Completed visits <div className="stat-icon"><Check size={16} /></div></div><div className="stat-value">{completed}</div><div className="stat-caption">Visits in your history</div></div><div className="stat-card"><div className="stat-top">Queue updates <div className="stat-icon"><Clock3 size={16} /></div></div><div className="stat-value">{queue.length}</div><div className="stat-caption">Active queue entries</div></div><div className="stat-card"><div className="stat-top">Your account <div className="stat-icon"><ShieldCheck size={16} /></div></div><div className="stat-value" style={{ fontSize: 16, marginTop: 14 }}>Private & secure</div><div className="stat-caption">Patient portal access</div></div></div>
      <div className="columns"><section className="panel"><div className="panel-head"><div><div className="panel-title">Upcoming appointments</div><div className="panel-subtitle">Keep track of your next visits.</div></div><button className="text-link" style={{ border: 0, background: "none" }} onClick={() => setTab("appointments")}>All appointments <ArrowRight size={12} style={{ verticalAlign: "middle" }} /></button></div>{loading ? <div className="loading-line">Loading your appointments…</div> : upcoming.length ? <div className="appointment-list">{upcoming.slice(0, 4).map((appointment) => <AppointmentRow key={appointment.id} appointment={appointment} onCancel={cancel} onReschedule={startReschedule} onPay={retryPayment} busy={busy} />)}</div> : <div className="empty-state"><CalendarDays size={22} /><div>You don’t have an upcoming appointment yet.</div><button className="text-link" style={{ border: 0, background: "none", marginTop: 9 }} onClick={() => document.getElementById("booking-panel")?.scrollIntoView({ behavior: "smooth" })}>Book your first visit</button></div>}</section>
        <div className="grid" style={{ gap: 16 }}><section className="panel"><div className="panel-head"><div><div className="panel-title">Live queue</div><div className="panel-subtitle">Queue updates from hospital reception.</div></div><button className="text-link" style={{ border: 0, background: "none" }} onClick={() => setTab("queue")}>View queue</button></div><div className="panel-body">{queue.length ? queue.slice(0, 2).map((item) => <QueueCard key={item.id} item={item} />) : <div className="empty-state" style={{ padding: "17px 4px" }}><Clock3 size={20} /><div>No active queue right now.</div></div>}</div></section><section className="panel"><div className="panel-head"><div><div className="panel-title">Recent updates</div><div className="panel-subtitle">Appointment and queue notifications.</div></div>{notifications.some((item) => !item.readAt) && <button className="text-link" style={{ border: 0, background: "none" }} onClick={async () => { await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) }); await refresh(); }}>Mark read</button>}</div><div className="panel-body">{notifications.length ? notifications.slice(0, 4).map((item) => <div key={item.id} style={{ padding: "8px 0", borderBottom: "1px solid #edf1ef" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: item.readAt ? "#cbd7d4" : "#3ea28e" }} /><strong style={{ fontSize: 10 }}>{item.title}</strong><small className="muted" style={{ marginLeft: "auto", fontSize: 9 }}>{new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", dateStyle: "short", timeStyle: "short" }).format(new Date(item.createdAt))}</small></div><p style={{ margin: "6px 0 0 14px", color: "#788a8a", lineHeight: 1.5, fontSize: 10 }}>{item.message}</p></div>) : <div className="empty-state" style={{ padding: "17px 4px" }}>No updates yet.</div>}</div></section></div></div>
      <div id="booking-panel" style={{ marginTop: 17 }}><BookingPanel departments={departments} doctors={doctors} weekdays={weekdays} departmentId={departmentId} setDepartmentId={setDepartmentId} doctorId={doctorId} setDoctorId={setDoctorId} date={date} setDate={setDate} slots={slots} slotId={slotId} setSlotId={setSlotId} reason={reason} setReason={setReason} selectedDoctor={selectedDoctor} rescheduleId={rescheduleId} busy={busy} onBook={book} /></div>
    </>}

    {tab === "appointments" && <><PageHead title="My appointments" subtitle="Review your bookings, upcoming visits, and history." action={<button className="button" onClick={() => { setTab("overview"); setRescheduleId(""); }}><Plus size={15} /> Book an appointment</button>} />{loading ? <div className="panel loading-line">Loading appointments…</div> : appointments.length ? <div className="panel"><div className="appointment-list">{appointments.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((appointment) => <AppointmentRow key={appointment.id} appointment={appointment} onCancel={cancel} onReschedule={startReschedule} onPay={retryPayment} busy={busy} showActions />)}</div></div> : <div className="panel empty-state"><CalendarDays size={24} /><div>No appointment history yet.</div></div>}</>}

    {tab === "queue" && <><PageHead title="Queue tracking" subtitle="See your queue number and an estimated wait when you have checked in." action={<button className="button secondary" onClick={refresh}><RefreshCw size={14} /> Refresh queue</button>} /><div className="grid stats"><div className="stat-card"><div className="stat-top">Active queue entries <div className="stat-icon"><Clock3 size={16} /></div></div><div className="stat-value">{queue.length}</div><div className="stat-caption">Your current check-ins</div></div><div className="stat-card"><div className="stat-top">Estimated wait <div className="stat-icon"><CircleHelp size={16} /></div></div><div className="stat-value">{queue[0]?.estimatedWaitMinutes ?? 0}<span style={{ font: "600 11px 'DM Sans'", marginLeft: 5 }}>min</span></div><div className="stat-caption">Estimate based on patients ahead</div></div></div><div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>{queue.length ? queue.map((item) => <div className="panel panel-body" key={item.id}><QueueCard item={item} detailed /></div>) : <div className="panel empty-state"><Clock3 size={24} /><div>Your queue position appears after hospital reception checks you in.</div><div className="form-help" style={{ marginTop: 8 }}>Your appointment remains confirmed until then.</div></div>}</div></>}

    {tab === "profile" && <><PageHead title="My profile" subtitle="Manage the contact details used for your appointment updates." /><div className="panel panel-body profile-grid"><div><div className="profile-avatar">{`${user.firstName[0]}${user.lastName[0]}`.toUpperCase()}</div><div style={{ marginTop: 12 }}><strong>{user.firstName} {user.lastName}</strong><div className="form-help" style={{ marginTop: 5 }}>{user.email}</div></div></div><form className="form-stack" onSubmit={saveProfile}><div className="form-row"><div className="field"><label>First name</label><input value={profile.firstName} onChange={(event) => setProfile({ ...profile, firstName: event.target.value })} required minLength={2} /></div><div className="field"><label>Last name</label><input value={profile.lastName} onChange={(event) => setProfile({ ...profile, lastName: event.target.value })} required minLength={2} /></div></div><div className="field"><label>Phone number</label><input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} placeholder="+251 9..." /></div><div className="field"><label>Address <span className="muted">(optional)</span></label><input value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /></div><div><button className="button" disabled={busy}>Save profile</button></div></form></div></>}
  </div>{toast && <div className="toast" role="status" onClick={() => setToast("")}>{toast}</div>}</PortalShell>;
}

function AppointmentRow({ appointment, onCancel, onReschedule, onPay, busy, showActions = false }: { appointment: Appointment; onCancel: (appointment: Appointment) => void; onReschedule: (appointment: Appointment) => void; onPay: (appointment: Appointment) => void; busy: boolean; showActions?: boolean }) {
  const parts = dateParts(appointment.startsAt);
  const canChange = appointment.status === "CONFIRMED" && new Date(appointment.startsAt) > new Date() && !appointment.queueEntry;
  const canPay = appointment.status === "PENDING_PAYMENT" && appointment.paymentStatus !== "PAID";
  return <div className="appointment-row"><div className="date-chip"><strong>{parts.day}</strong><small>{parts.month}</small></div><div className="person-line"><Avatar name={`${appointment.doctor.firstName} ${appointment.doctor.lastName}`} /><div className="person-info"><strong>Dr. {appointment.doctor.firstName} {appointment.doctor.lastName}</strong><small>{appointment.doctor.specialty} · {appointment.doctor.department.name}</small></div></div><div className="time-info"><strong>{formatAddisTime(new Date(appointment.startsAt))}</strong>{formatDate(appointment.startsAt)}<span style={{ display: "block", color: "#9ba9a8", fontSize: 9 }}>EC · {formatEthiopianDate(new Date(appointment.startsAt))}</span></div><StatusPill value={appointment.status} />{(showActions || canPay) && <div className="row-actions table-actions">{canPay && <button className="button small" disabled={busy} onClick={() => onPay(appointment)}><CreditCard size={13} /> Pay</button>}{showActions && canChange && <><button className="button small secondary" onClick={() => onReschedule(appointment)}>Reschedule</button><button className="button small danger" onClick={() => onCancel(appointment)}>Cancel</button></>}{showActions && appointment.status === "COMPLETED" && <span className="muted" style={{ fontSize: 10 }}>Completed</span>}</div>}</div>;
}

function QueueCard({ item, detailed = false }: { item: QueueItem; detailed?: boolean }) {
  return <div className="queue-card"><div className="queue-card-top"><div><div style={{ color: "#738783", fontSize: 9, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>Your queue number</div><div className="queue-number">#{String(item.queueNumber).padStart(2, "0")}</div></div><StatusPill value={item.status} /></div><p><strong>Dr. {item.doctor.firstName} {item.doctor.lastName}</strong> · {item.doctor.department.name}</p><p>{item.aheadCount === 0 ? "You’re next in line." : `${item.aheadCount} patient${item.aheadCount === 1 ? " is" : "s are"} ahead.`}{detailed && item.currentQueueNumber ? ` Patient ${item.currentQueueNumber} is currently being seen.` : ""}</p><p>Estimated wait: about {item.estimatedWaitMinutes} minutes. <span className="muted">This is an estimate.</span></p><div className="queue-meter"><span style={{ width: `${Math.max(12, 100 - item.aheadCount * 10)}%` }} /></div></div>;
}

function BookingPanel(props: {
  departments: Department[]; doctors: Doctor[]; weekdays: string[]; departmentId: string; setDepartmentId: (value: string) => void; doctorId: string; setDoctorId: (value: string) => void; date: string; setDate: (value: string) => void; slots: Array<{ id: string; startsAt: string; available: boolean }>; slotId: string; setSlotId: (value: string) => void; reason: string; setReason: (value: string) => void; selectedDoctor?: Doctor; rescheduleId: string; busy: boolean; onBook: (event: FormEvent) => void;
}) {
  const shownDoctors = props.doctors.filter((doctor) => !props.departmentId || doctor.departmentId === props.departmentId);
  const activeSlots = props.slots.filter((slot) => slot.available);
  return <section className="panel"><div className="panel-head"><div><div className="panel-title">{props.rescheduleId ? "Choose a new visit time" : "Book an appointment"}</div><div className="panel-subtitle">{props.rescheduleId ? "Online rescheduling keeps your current doctor." : "Select a department, doctor, and open slot."}</div></div>{props.rescheduleId && <span className="status confirmed">Same doctor</span>}</div><form className="booking-layout panel-body" onSubmit={props.onBook}><div className="grid" style={{ gap: 14 }}><div className="booking-step"><span className="step-num">1</span><div><strong>Choose a department and doctor</strong><small>Browse outpatient availability</small></div></div><div className="form-row"><div className="field"><label>Department</label><select value={props.departmentId} onChange={(event) => { props.setDepartmentId(event.target.value); props.setDoctorId(""); props.setSlotId(""); }}><option value="">All departments</option>{props.departments.map((department) => <option value={department.id} key={department.id}>{department.name}</option>)}</select></div><div className="field"><label>Doctor</label><select value={props.doctorId} onChange={(event) => props.setDoctorId(event.target.value)} required><option value="">Select a doctor</option>{shownDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {doctor.firstName} {doctor.lastName} · {doctor.specialty}</option>)}</select></div></div><div className="booking-step" style={{ margin: "5px 0 0" }}><span className="step-num">2</span><div><strong>Select a date and time</strong><small>Times shown in Addis Ababa local time</small></div></div><div className="field"><label>Appointment date</label><select value={props.date} onChange={(event) => props.setDate(event.target.value)}>{props.weekdays.map((day) => <option key={day} value={day}>{new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${day}T12:00:00+03:00`))}</option>)}</select></div>{props.doctorId && <div className="slot-grid">{activeSlots.length ? activeSlots.map((slot) => <button key={slot.id} type="button" className={`slot-button ${props.slotId === slot.id ? "selected" : ""}`} onClick={() => props.setSlotId(slot.id)}>{formatAddisTime(new Date(slot.startsAt))}</button>) : <span className="form-help">No open times on this date. Choose another day to check.</span>}</div>}{!props.rescheduleId && <div className="field"><label>Visit note <span className="muted">(optional, avoid sensitive details)</span></label><textarea value={props.reason} onChange={(event) => props.setReason(event.target.value)} maxLength={240} placeholder="A short reason for the visit" /></div>}</div><aside className="booking-summary"><h3>Visit summary</h3><div className="summary-line"><span>Department</span><strong>{props.selectedDoctor?.department.name || "Select doctor"}</strong></div><div className="summary-line"><span>Doctor</span><strong>{props.selectedDoctor ? `Dr. ${props.selectedDoctor.firstName} ${props.selectedDoctor.lastName}` : "—"}</strong></div><div className="summary-line"><span>Date</span><strong>{props.date ? new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", month: "short", day: "numeric" }).format(new Date(`${props.date}T12:00:00+03:00`)) : "—"}<small style={{ display: "block", color: "#8b9999", fontSize: 9, fontWeight: 500, marginTop: 4 }}>EC · {props.date ? formatEthiopianDate(new Date(`${props.date}T12:00:00+03:00`)) : "—"}</small></strong></div><div className="summary-line"><span>Time</span><strong>{props.slots.find((slot) => slot.id === props.slotId) ? formatAddisTime(new Date(props.slots.find((slot) => slot.id === props.slotId)!.startsAt)) : "Choose a time"}</strong></div><div className="summary-line"><span>Appointment fee</span><strong>{props.selectedDoctor && props.selectedDoctor.consultationFeeCents > 0 ? `${(props.selectedDoctor.consultationFeeCents / 100).toFixed(2)} ETB` : "Free"}</strong></div><button className="button" disabled={props.busy || !props.doctorId || !props.slotId}>{props.busy ? "Saving…" : props.rescheduleId ? "Confirm new time" : "Confirm appointment"}<ArrowRight size={14} /></button><div className="form-help" style={{ marginTop: 10 }}>Fees are charged only if the hospital enables them. Queue position is set after reception checks you in.</div></aside></form></section>;
}
