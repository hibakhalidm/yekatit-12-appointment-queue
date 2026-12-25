"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, CalendarDays, Check, Clock3, RefreshCw, Search, UserCheck, Stethoscope } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { Avatar, PageHead, PortalShell, StatusPill } from "@/components/PortalShell";
import { formatAddisDateTime, localDateKey } from "@/lib/time";

type ReceptionAppointment = {
  id: string;
  bookingReference: string;
  startsAt: string;
  status: string;
  patient: { firstName: string; lastName: string; email: string; phone: string | null; patient?: { walkInPhone: string | null } | null };
  doctor: { id: string; firstName: string; lastName: string; department: { name: string } };
  queueEntry?: { id: string; queueNumber: number; status: string } | null;
};

export function ReceptionDashboard({ user }: { user: SessionUser }) {
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [toast, setToast] = useState("");
  const [stage, setStage] = useState<Record<string, string>>({});
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInDoctors, setWalkInDoctors] = useState<Array<{ id: string; firstName: string; lastName: string; department: { name: string } }>>([]);
  const [walkInDoctorId, setWalkInDoctorId] = useState("");
  const [walkInSlots, setWalkInSlots] = useState<Array<{ id: string; startsAt: string; available: boolean }>>([]);
  const [walkInSlotId, setWalkInSlotId] = useState("");
  const [walkInName, setWalkInName] = useState({ firstName: "", lastName: "", phone: "" });
  const date = localDateKey(new Date());

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch(`/api/staff/appointments?date=${date}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load today’s appointments.");
      setAppointments(data.appointments);
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not refresh the desk."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!walkInOpen || walkInDoctors.length) return;
    fetch("/api/doctors").then((response) => response.json()).then((data) => setWalkInDoctors(data.doctors || [])).catch(() => setToast("Could not load doctors for walk-in registration."));
  }, [walkInOpen, walkInDoctors.length]);
  useEffect(() => {
    if (!walkInOpen || !walkInDoctorId) { setWalkInSlots([]); return; }
    let active = true;
    fetch(`/api/slots?doctorId=${encodeURIComponent(walkInDoctorId)}&date=${date}`).then((response) => response.json()).then((data) => { if (active) { setWalkInSlots(data.slots || []); setWalkInSlotId(""); } }).catch(() => { if (active) setWalkInSlots([]); });
    return () => { active = false; };
  }, [walkInOpen, walkInDoctorId, date]);

  const doctors = Array.from(new Map(appointments.map((appointment) => [appointment.doctor.id, appointment.doctor])).values());
  const filtered = useMemo(() => appointments.filter((appointment) => {
    const text = `${appointment.patient.firstName} ${appointment.patient.lastName} ${appointment.patient.phone || appointment.patient.patient?.walkInPhone || ""} ${appointment.bookingReference}`.toLowerCase();
    return (!search || text.includes(search.toLowerCase())) && (!doctorFilter || appointment.doctor.id === doctorFilter);
  }), [appointments, search, doctorFilter]);
  const activeQueue = appointments.filter((appointment) => appointment.queueEntry && ["WAITING", "CALLED", "IN_CONSULTATION"].includes(appointment.queueEntry.status));
  const checkedIn = appointments.filter((appointment) => appointment.queueEntry).length;
  const waiting = appointments.filter((appointment) => appointment.queueEntry?.status === "WAITING").length;
  const inConsultation = appointments.filter((appointment) => appointment.queueEntry?.status === "IN_CONSULTATION").length;

  async function checkIn(appointment: ReceptionAppointment) {
    setBusy(true);
    try {
      const response = await fetch(`/api/staff/appointments/${appointment.id}/checkin`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not check this patient in.");
      setToast(`Patient checked in as queue ${data.queueEntry.queueNumber}.`);
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not check in patient."); } finally { setBusy(false); }
  }

  async function advance(doctorId: string, doctorName: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/staff/queue/advance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ doctorId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not advance the queue.");
      const label = result.stage === "empty" ? `${doctorName}: no patients are waiting.` : result.stage === "called" ? `${doctorName}: queue ${result.entry.queueNumber} called.` : result.stage === "consultation" ? `${doctorName}: consultation started for queue ${result.entry.queueNumber}.` : `${doctorName}: consultation completed.`;
      setStage({ ...stage, [doctorId]: result.stage });
      setToast(label);
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not advance queue."); } finally { setBusy(false); }
  }

  async function registerWalkIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/staff/walk-ins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...walkInName, slotId: walkInSlotId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not register this walk-in patient.");
      if (result.checkoutUrl) { window.location.assign(result.checkoutUrl); return; }
      setToast(result.checkoutPending ? "Walk-in appointment held. Payment setup needs a retry." : `Walk-in appointment ${result.appointment.bookingReference} created.`);
      setWalkInOpen(false);
      setWalkInName({ firstName: "", lastName: "", phone: "" });
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not register walk-in."); }
    finally { setBusy(false); }
  }

  async function markAbsent(entryId: string) {
    if (!window.confirm("Mark this patient absent from the queue?")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/staff/queue/${entryId}/skip`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update this queue entry.");
      setToast("Patient marked absent and removed from the active queue.");
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not update queue status."); }
    finally { setBusy(false); }
  }

  return <PortalShell user={user}><div className="page-content">
    <PageHead title="Reception desk" subtitle="Check patients in and keep today’s outpatient queues moving." action={<><span className="status confirmed"><span style={{ marginRight: 5 }}>●</span> Live desk</span><button className="button secondary" onClick={refresh}><RefreshCw size={14} /> Refresh</button><button className="button" onClick={() => setWalkInOpen(!walkInOpen)}><UserCheck size={14} /> Register walk-in</button></>} />
    {walkInOpen && <section className="panel panel-body" style={{ marginBottom: 16 }}><div className="panel-head" style={{ padding: "0 0 14px", marginBottom: 15 }}><div><div className="panel-title">Register an outpatient walk-in</div><div className="panel-subtitle">Create an internal patient booking for today. Reception can check it in after registration.</div></div><button className="button small secondary" onClick={() => setWalkInOpen(false)}>Close</button></div><form className="form-row" onSubmit={registerWalkIn} style={{ alignItems: "end" }}><div className="field"><label>Patient first name</label><input required minLength={2} value={walkInName.firstName} onChange={(event) => setWalkInName({ ...walkInName, firstName: event.target.value })} /></div><div className="field"><label>Last name</label><input required minLength={2} value={walkInName.lastName} onChange={(event) => setWalkInName({ ...walkInName, lastName: event.target.value })} /></div><div className="field"><label>Phone number <span className="muted">(optional)</span></label><input value={walkInName.phone} onChange={(event) => setWalkInName({ ...walkInName, phone: event.target.value })} placeholder="+251 9..." /></div><div className="field"><label>Doctor</label><select required value={walkInDoctorId} onChange={(event) => setWalkInDoctorId(event.target.value)}><option value="">Choose doctor</option>{walkInDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {doctor.firstName} {doctor.lastName} · {doctor.department.name}</option>)}</select></div><div className="field"><label>Available time today</label><select required value={walkInSlotId} onChange={(event) => setWalkInSlotId(event.target.value)}><option value="">Choose a time</option>{walkInSlots.filter((slot) => slot.available).map((slot) => <option key={slot.id} value={slot.id}>{new Intl.DateTimeFormat("en-ET", { timeZone: "Africa/Addis_Ababa", hour: "numeric", minute: "2-digit" }).format(new Date(slot.startsAt))}</option>)}</select></div><button className="button" disabled={busy || !walkInSlotId}>{busy ? "Saving…" : "Create walk-in booking"}</button></form><div className="form-help" style={{ marginTop: 11 }}>Walk-in records are internal appointment records and do not create patient login credentials.</div></section>}
    <div className="grid stats"><div className="stat-card"><div className="stat-top">Today’s appointments <div className="stat-icon"><CalendarDays size={16} /></div></div><div className="stat-value">{appointments.length}</div><div className="stat-caption">Across active departments</div></div><div className="stat-card"><div className="stat-top">Checked in <div className="stat-icon"><UserCheck size={16} /></div></div><div className="stat-value">{checkedIn}</div><div className="stat-caption">Patients with a queue number</div></div><div className="stat-card"><div className="stat-top">Waiting <div className="stat-icon"><Clock3 size={16} /></div></div><div className="stat-value">{waiting}</div><div className="stat-caption">In active queues</div></div><div className="stat-card"><div className="stat-top">In consultation <div className="stat-icon"><Activity size={16} /></div></div><div className="stat-value">{inConsultation}</div><div className="stat-caption">Currently being seen</div></div></div>

    <div className="columns"><section className="panel"><div className="panel-head"><div><div className="panel-title">Today’s appointment list</div><div className="panel-subtitle">Search by patient name, phone, or booking reference.</div></div><span className="status confirmed">{filtered.length} records</span></div><div className="toolbar"><div style={{ position: "relative", flex: 1 }}><Search size={14} style={{ position: "absolute", left: 11, top: 11, color: "#91a19f" }} /><input className="search-input" style={{ paddingLeft: 32 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search patient or reference" /></div><select className="filter-select" value={doctorFilter} onChange={(event) => setDoctorFilter(event.target.value)}><option value="">All doctors</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {doctor.firstName} {doctor.lastName}</option>)}</select></div>{loading ? <div className="loading-line">Loading today’s appointments…</div> : <div className="table-wrap"><table><thead><tr><th>Patient</th><th>Reference</th><th>Doctor</th><th>Appointment</th><th>Queue</th><th>Action</th></tr></thead><tbody>{filtered.map((appointment) => <tr key={appointment.id}><td><div className="person-line"><Avatar name={`${appointment.patient.firstName} ${appointment.patient.lastName}`} /><div className="person-info"><strong>{appointment.patient.firstName} {appointment.patient.lastName}</strong><small>{appointment.patient.phone || appointment.patient.patient?.walkInPhone || appointment.patient.email}</small></div></div></td><td><strong>{appointment.bookingReference}</strong></td><td>Dr. {appointment.doctor.firstName} {appointment.doctor.lastName}<div className="form-help">{appointment.doctor.department.name}</div></td><td>{formatAddisDateTime(new Date(appointment.startsAt))}</td><td>{appointment.queueEntry ? <><strong>#{String(appointment.queueEntry.queueNumber).padStart(2, "0")}</strong><div style={{ marginTop: 4 }}><StatusPill value={appointment.queueEntry.status} /></div></> : <span className="muted">Not checked in</span>}</td><td>{appointment.queueEntry ? <StatusPill value={appointment.queueEntry.status} /> : appointment.status === "CONFIRMED" ? <button className="button small" disabled={busy} onClick={() => checkIn(appointment)}>Check in</button> : <StatusPill value={appointment.status} />}</td></tr>)}{!filtered.length && <tr><td colSpan={6} className="muted">{appointments.length ? "No appointments match your search." : "No appointments are booked for today."}</td></tr>}</tbody></table></div>}</section>
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Queue controls</div><div className="panel-subtitle">Call, start, then complete the next patient.</div></div><Activity size={16} color="#14776f" /></div><div className="panel-body">{doctors.length ? doctors.map((doctor) => { const queue = activeQueue.filter((entry) => entry.doctor.id === doctor.id).sort((a, b) => (a.queueEntry?.queueNumber || 0) - (b.queueEntry?.queueNumber || 0)); const next = queue[0]; const doctorName = `Dr. ${doctor.firstName} ${doctor.lastName}`; const action = stage[doctor.id] === "called" ? "Start consultation" : stage[doctor.id] === "consultation" ? "Complete consultation" : "Call next patient"; return <div key={doctor.id} className="queue-card" style={{ marginTop: 0, marginBottom: 10 }}><div className="queue-card-top"><div><strong style={{ fontSize: 11 }}>{doctorName}</strong><div className="form-help" style={{ marginTop: 4 }}>{doctor.department.name}</div></div><div className="queue-number" style={{ fontSize: 20 }}>{next ? `#${String(next.queueEntry?.queueNumber).padStart(2, "0")}` : "—"}</div></div><p>{next ? `${next.patient.firstName} ${next.patient.lastName} · ${next.queueEntry?.status.toLowerCase().replaceAll("_", " ")}` : "No active patients in this queue."}</p><button className="button small" style={{ width: "100%", marginTop: 9 }} disabled={busy || !queue.length} onClick={() => advance(doctor.id, doctorName)}>{action}<ArrowRight size={12} /></button>{next?.queueEntry && ["WAITING", "CALLED"].includes(next.queueEntry.status) && <button className="button small danger" style={{ width: "100%", marginTop: 6 }} disabled={busy} onClick={() => markAbsent(next.queueEntry!.id)}>Mark absent</button>}</div>; }) : <div className="empty-state"><Stethoscope size={20} /><div>Doctor queues appear here after patients check in.</div></div>}</div></section></div>
    <div className="form-help" style={{ marginTop: 12 }}>Queue status and order are visible to patients as queue numbers only. Patient contact details are available to authorized reception staff for appointment handling.</div>
  </div>{toast && <div className="toast" role="status" onClick={() => setToast("")}>{toast}</div>}</PortalShell>;
}
