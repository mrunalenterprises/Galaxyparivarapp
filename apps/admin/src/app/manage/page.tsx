"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Tab = "members" | "events" | "payments" | "visitors" | "announcements";
type Row = Record<string, unknown>;
const tabs: { id: Tab; label: string }[] = [
  { id: "members", label: "सभासद" },
  { id: "events", label: "कार्यक्रम" },
  { id: "payments", label: "पेमेंट मंजुरी" },
  { id: "visitors", label: "Visitor नोंदी" },
  { id: "announcements", label: "सूचना" },
];

export default function ManagePage() {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
  const [societyId, setSocietyId] = useState(process.env.NEXT_PUBLIC_SOCIETY_ID ?? "");
  const [tab, setTab] = useState<Tab>("members");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [flatId, setFlatId] = useState("");
  const [flatOptions, setFlatOptions] = useState<{ id: string; label: string }[]>([]);
  const [relationship, setRelationship] = useState("owner");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState("festival");
  const [eventDate, setEventDate] = useState("");
  const [amount, setAmount] = useState("0");
  const [announcement, setAnnouncement] = useState("");

  function token() { return typeof window === "undefined" ? "" : sessionStorage.getItem("galaxy_admin_access_token") ?? ""; }
  async function request(path: string, init: RequestInit = {}) {
    if (!apiUrl) throw new Error("NEXT_PUBLIC_API_URL सेट केलेले नाही. Backend deployment बाकी आहे.");
    if (!token()) throw new Error("Admin Login आवश्यक आहे.");
    const response = await fetch(apiUrl + path, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(), ...(init.headers ?? {}) },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(", ") : body.message ?? "Request पूर्ण झाली नाही.");
    return body;
  }
  function pathFor(current: Tab) {
    const base = "/api/v1/societies/" + encodeURIComponent(societyId.trim());
    if (current === "members") return base + "/members";
    if (current === "events") return base + "/events";
    if (current === "payments") return base + "/payments?status=pending";
    if (current === "visitors") return base + "/security/visitors";
    return base + "/announcements";
  }
  async function load(current = tab) {
    if (!societyId.trim()) { setError("Society ID भरा."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await request(pathFor(current));
      setRows(Array.isArray(data) ? data : []);
    } catch (e) { setError(e instanceof Error ? e.message : "माहिती लोड झाली नाही."); setRows([]); }
    finally { setBusy(false); }
  }
  async function loadFlatOptions() {
    const base = "/api/v1/societies/" + encodeURIComponent(societyId.trim());
    const wings = await request(base + "/wings");
    const wingRows = Array.isArray(wings) ? wings as { id: string; code: string }[] : [];
    const results = await Promise.all(wingRows.map(async wing => {
      const flats = await request(base + "/wings/" + encodeURIComponent(wing.id) + "/flats");
      return (Array.isArray(flats) ? flats : []).map((flat: { id: string; flatNumber: string; isActive?: boolean }) => ({
        id: flat.id, label: wing.code + "-" + flat.flatNumber, active: flat.isActive !== false,
      }));
    }));
    const options = results.flat().filter((flat: { active: boolean }) => flat.active);
    setFlatOptions(options);
    if (!options.some((flat: { id: string }) => flat.id === flatId)) setFlatId("");
  }
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    const initialTab = requested && tabs.some(item => item.id === requested) ? requested : "members";
    setTab(initialTab);
    if (process.env.NEXT_PUBLIC_SOCIETY_ID && apiUrl && token()) {
      void load(initialTab);
      void loadFlatOptions().catch(e => setError(e instanceof Error ? e.message : "Flat यादी लोड झाली नाही."));
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const base = "/api/v1/societies/" + encodeURIComponent(societyId.trim());
    try {
      if (tab === "members") {
        await request(base + "/members", { method: "POST", body: JSON.stringify({ fullName, mobileNumber, flatId, relationship }) });
        setFullName(""); setMobileNumber(""); setFlatId("");
        setMessage("सभासद नोंदवला.");
      } else if (tab === "events") {
        await request(base + "/events", { method: "POST", body: JSON.stringify({ title, description, eventType, eventDate, contributionPerFlat: Number(amount), participationScope: "all_members" }) });
        setTitle(""); setDescription(""); setAmount("0");
        setMessage("कार्यक्रम तयार झाला.");
      } else if (tab === "announcements") {
        await request(base + "/announcements", { method: "POST", body: JSON.stringify({ title, message: announcement, priority: "normal" }) });
        setTitle(""); setAnnouncement("");
        setMessage("सूचना प्रकाशित झाली.");
      }
      await load(tab);
    } catch (e) { setError(e instanceof Error ? e.message : "माहिती जतन झाली नाही."); }
    finally { setBusy(false); }
  }
  async function decidePayment(id: string, status: "approved" | "rejected") {
    if (!window.confirm(status === "approved" ? "हा payment मंजूर करायचा?" : "हा payment नाकारायचा?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/payments/" + encodeURIComponent(id) + "/decision", { method: "PATCH", body: JSON.stringify({ status }) });
      setMessage(status === "approved" ? "Payment मंजूर झाला." : "Payment नाकारला.");
      await load("payments");
    } catch (e) { setError(e instanceof Error ? e.message : "Payment निर्णय जतन झाला नाही."); }
    finally { setBusy(false); }
  }
  async function publishEvent(id: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/events/" + encodeURIComponent(id) + "/publish", { method: "POST" });
      setMessage("कार्यक्रम प्रकाशित झाला."); await load("events");
    } catch (e) { setError(e instanceof Error ? e.message : "कार्यक्रम प्रकाशित झाला नाही."); }
    finally { setBusy(false); }
  }

  return <main className="content" style={{ maxWidth: 1100 }}>
    <div className="heading-row"><div><div className="eyebrow">ADMIN MANAGEMENT</div><h1>सोसायटी व्यवस्थापन</h1><div className="subtitle">सभासद, कार्यक्रम, वर्गणी, Visitors आणि सूचना</div></div><Link className="primary-btn" href="/">Dashboard</Link></div>
    <section className="panel" style={{ marginBottom: 18 }}>
      <form className="setup-form" onSubmit={e => { e.preventDefault(); void load(); }}>
        <label>Society ID<input className="login-input" value={societyId} onChange={e => setSocietyId(e.target.value)} placeholder="Database मधील Society ID" required /></label>
        <button className="primary-btn" disabled={busy || !apiUrl}>माहिती लोड करा</button>
      </form>
      {!apiUrl && <p className="setup-alert">Backend API जोडलेली नाही. NEXT_PUBLIC_API_URL आणि database setup आवश्यक आहे.</p>}
    </section>
    <div className="setup-tabs">{tabs.map(item => <button type="button" key={item.id} className={tab === item.id ? "primary-btn" : "secondary-btn"} onClick={() => { setTab(item.id); void load(item.id); }}>{item.label}</button>)}</div>
    {error && <p role="alert" className="setup-error">{error}</p>}
    {message && <p role="status" className="setup-success">{message}</p>}
    {(tab === "members" || tab === "events" || tab === "announcements") && <section className="panel" style={{ marginBottom: 18 }}>
      <h2 className="panel-title">{tab === "members" ? "नवीन सभासद" : tab === "events" ? "नवीन कार्यक्रम" : "नवीन सूचना"}</h2>
      <form className="setup-form vertical" onSubmit={submit}>
        {tab === "members" && <>
          <label>पूर्ण नाव<input className="login-input" value={fullName} onChange={e => setFullName(e.target.value)} required minLength={2}/></label>
          <label>मोबाईल नंबर<input className="login-input" inputMode="numeric" value={mobileNumber} onChange={e => setMobileNumber(e.target.value)} required pattern="[6-9][0-9]{9}" placeholder="10 अंकी नंबर"/></label>
          <label>Flat निवडा<select className="login-input" value={flatId} onChange={e => setFlatId(e.target.value)} required><option value="">Flat निवडा</option>{flatOptions.map(flat => <option key={flat.id} value={flat.id}>{flat.label}</option>)}</select></label>
          {flatOptions.length === 0 && <p className="login-help">आधी Society Setup मध्ये Wing आणि Flat नोंदणी करा. Flat उपलब्ध झाल्यावर येथे दिसेल.</p>}
          <label>नाते<select className="login-input" value={relationship} onChange={e => setRelationship(e.target.value)}><option value="owner">मालक</option><option value="tenant">भाडेकरू</option><option value="family">कुटुंब सदस्य</option></select></label>
        </>}
        {tab === "events" && <>
          <label>कार्यक्रमाचे नाव<input className="login-input" value={title} onChange={e => setTitle(e.target.value)} required minLength={2}/></label>
          <label>प्रकार<select className="login-input" value={eventType} onChange={e => setEventType(e.target.value)}><option value="pooja">पूजा</option><option value="festival">सण / उत्सव</option><option value="meeting">बैठक</option><option value="other">इतर</option></select></label>
          <label>दिनांक<input className="login-input" type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} required/></label>
          <label>प्रति Flat वर्गणी (₹)<input className="login-input" type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required/></label>
          <label>तपशील<textarea className="login-input" value={description} onChange={e => setDescription(e.target.value)} rows={3}/></label>
        </>}
        {tab === "announcements" && <>
          <label>शीर्षक<input className="login-input" value={title} onChange={e => setTitle(e.target.value)} required minLength={2}/></label>
          <label>सूचना<textarea className="login-input" value={announcement} onChange={e => setAnnouncement(e.target.value)} rows={4} required/></label>
        </>}
        <button className="primary-btn" disabled={busy || !apiUrl || !societyId.trim()}>जतन करा</button>
      </form>
    </section>}
    <section className="panel">
      <div className="panel-head"><h2 className="panel-title">{tabs.find(x => x.id === tab)?.label} यादी</h2><button className="secondary-btn" type="button" onClick={() => void load()} disabled={busy}>Refresh</button></div>
      {busy && <p className="subtitle">माहिती लोड होत आहे...</p>}
      {!busy && rows.length === 0 && <p className="subtitle">नोंदी उपलब्ध नाहीत किंवा API कनेक्शन बाकी आहे.</p>}
      <div className="setup-list">
        {rows.map((row, index) => {
          const id = String(row.id ?? index);
          const name = String(row.fullName ?? row.title ?? row.visitorName ?? row.memberName ?? "नोंद");
          const detail = tab === "members" ? String(row.mobileNumber ?? "") : tab === "events" ? String(row.eventDate ?? "") : tab === "payments" ? "₹" + String(row.amount ?? "") + " · " + String(row.status ?? "pending") : tab === "visitors" ? String(row.purpose ?? "") + " · " + String(row.status ?? "") : String(row.priority ?? "normal");
          return <div className="setup-list-item" key={id}>
            <strong>{name}</strong><span>{detail}</span>
            {tab === "events" && row.status === "draft" && <button type="button" disabled={busy} onClick={() => void publishEvent(id)}>Publish</button>}
            {tab === "payments" && <span className="setup-actions"><button type="button" disabled={busy} onClick={() => void decidePayment(id, "approved")}>मंजूर</button><button type="button" disabled={busy} onClick={() => void decidePayment(id, "rejected")}>नकारा</button></span>}
          </div>;
        })}
      </div>
    </section>
    <p className="login-help">Visitor ला gate वर प्रवेश देण्यापूर्वी संबंधित Flat Owner ची मंजुरी आवश्यक आहे. Owner approval त्याच्या Member App मधूनच घेतली जाते.</p>
  </main>;
}
