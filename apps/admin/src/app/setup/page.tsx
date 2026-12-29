"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Wing = { id: string; code: string; name: string; flatCount: number; isActive: boolean };
type Flat = { id: string; flatNumber: string; floorNumber: number | null; isActive: boolean };

export default function SocietySetupPage() {
  const [societyId, setSocietyId] = useState(process.env.NEXT_PUBLIC_SOCIETY_ID || "30773d4f-d145-4cdc-886b-967c49d3d95f");
  const [apiUrl] = useState((process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, ""));
  const [wings, setWings] = useState<Wing[]>([]);
  const [selectedWing, setSelectedWing] = useState("");
  const [flats, setFlats] = useState<Flat[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [floorNumber, setFloorNumber] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function token() { return sessionStorage.getItem("galaxy_admin_access_token") ?? ""; }
  async function request(path: string, init: RequestInit = {}) {
    if (!apiUrl) throw new Error("NEXT_PUBLIC_API_URL सेट केलेले नाही.");
    if (!token()) throw new Error("Session संपली आहे. कृपया पुन्हा Admin Login करा.");
    const response = await fetch(apiUrl + path, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(), ...(init.headers ?? {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message ?? "Request पूर्ण झाली नाही.");
    return data;
  }
  async function loadWings(id = societyId) {
    if (!id.trim()) return;
    const data = await request("/api/v1/societies/" + encodeURIComponent(id.trim()) + "/wings");
    setWings(data);
    if (data.length && !data.some((wing: Wing) => wing.id === selectedWing)) setSelectedWing(data[0].id);
  }
  async function loadFlats(wingId = selectedWing) {
    if (!wingId) { setFlats([]); return; }
    const data = await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(wingId) + "/flats");
    setFlats(data);
  }
  useEffect(() => { if (societyId && apiUrl && token()) loadWings().catch(e => setError(e.message)); }, []);
  useEffect(() => { if (selectedWing) loadFlats().catch(e => setError(e.message)); }, [selectedWing]);

  async function handleLoad(e: FormEvent) {
    e.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try { await loadWings(); setMessage("Wing यादी लोड झाली."); }
    catch (e) { setError(e instanceof Error ? e.message : "माहिती लोड झाली नाही."); }
    finally { setBusy(false); }
  }
  async function addWing(e: FormEvent) {
    e.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings", { method: "POST", body: JSON.stringify({ code, name }) });
      setCode(""); setName(""); await loadWings(); setMessage("नवीन Wing यशस्वीरीत्या जोडली.");
    } catch (e) { setError(e instanceof Error ? e.message : "Wing जोडता आली नाही."); }
    finally { setBusy(false); }
  }
  async function addFlat(e: FormEvent) {
    e.preventDefault(); setError(""); setMessage(""); setBusy(true);
    try {
      const created = await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(selectedWing) + "/flats", { method: "POST", body: JSON.stringify({ flatNumber, ...(floorNumber === "" ? {} : { floorNumber: Number(floorNumber) }) }) });
      setFlatNumber(""); setFloorNumber(""); await loadFlats(); await loadWings(); setMessage("Flat यशस्वीरीत्या नोंदवला. Flat ID: " + (wings.find(w => w.id === selectedWing)?.code ?? "WING") + "-" + created.flatNumber);
    } catch (e) { setError(e instanceof Error ? e.message : "Flat नोंदवता आला नाही."); }
    finally { setBusy(false); }
  }

  async function editWing(wing: Wing) {
    const nextName = window.prompt("Wing नाव", wing.name);
    if (nextName === null || !nextName.trim()) return;
    const nextCode = window.prompt("Wing Code", wing.code);
    if (nextCode === null || !nextCode.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(wing.id), { method: "PATCH", body: JSON.stringify({ code: nextCode.trim(), name: nextName.trim() }) });
      await loadWings(); setMessage("Wing माहिती अपडेट झाली.");
    } catch (e) { setError(e instanceof Error ? e.message : "Wing अपडेट झाली नाही."); }
    finally { setBusy(false); }
  }
  async function setWingActive(wing: Wing, isActive: boolean) {
    if (!window.confirm(isActive ? "ही Wing पुन्हा Active करायची?" : "ही Wing Deactivate करायची?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(wing.id), { method: "PATCH", body: JSON.stringify({ isActive }) });
      await loadWings(); setMessage(isActive ? "Wing Active झाली." : "Wing Deactivate झाली.");
    } catch (e) { setError(e instanceof Error ? e.message : "Wing स्थिती बदलता आली नाही."); }
    finally { setBusy(false); }
  }
  async function editFlat(flat: Flat) {
    const nextNumber = window.prompt("Flat Number", flat.flatNumber);
    if (nextNumber === null || !nextNumber.trim()) return;
    const nextFloor = window.prompt("मजला क्रमांक (रिकामे ठेवल्यास बदलणार नाही)", flat.floorNumber === null ? "" : String(flat.floorNumber));
    if (nextFloor === null) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body: { flatNumber: string; floorNumber?: number } = { flatNumber: nextNumber.trim() };
      if (nextFloor.trim()) body.floorNumber = Number(nextFloor);
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(selectedWing) + "/flats/" + encodeURIComponent(flat.id), { method: "PATCH", body: JSON.stringify(body) });
      await loadFlats(); await loadWings(); setMessage("Flat माहिती अपडेट झाली.");
    } catch (e) { setError(e instanceof Error ? e.message : "Flat अपडेट झाला नाही."); }
    finally { setBusy(false); }
  }
  async function setFlatActive(flat: Flat, isActive: boolean) {
    if (!window.confirm(isActive ? "हा Flat पुन्हा Active करायचा?" : "हा Flat Deactivate करायचा?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/v1/societies/" + encodeURIComponent(societyId.trim()) + "/wings/" + encodeURIComponent(selectedWing) + "/flats/" + encodeURIComponent(flat.id), { method: "PATCH", body: JSON.stringify({ isActive }) });
      await loadFlats(); await loadWings(); setMessage(isActive ? "Flat Active झाला." : "Flat Deactivate झाला.");
    } catch (e) { setError(e instanceof Error ? e.message : "Flat स्थिती बदलता आली नाही."); }
    finally { setBusy(false); }
  }

  return <main className="content" style={{ maxWidth: 1100 }}>
    <div className="heading-row"><div><div className="eyebrow">SUPER ADMIN</div><h1>सोसायटी सेटअप</h1><div className="subtitle">Wing आणि Flat नोंदणी व व्यवस्थापन</div></div><Link className="primary-btn" href="/">Dashboard</Link></div>
    {!apiUrl && <p role="alert" className="setup-alert">API जोडलेली नाही. Vercel मध्ये NEXT_PUBLIC_API_URL सेट करा.</p>}
    <section className="panel" style={{ marginBottom: 18 }}>
      <h2 className="panel-title">सोसायटी कनेक्शन</h2>
      <form onSubmit={handleLoad} className="setup-form"><label>Society ID<input className="login-input" value={societyId} onChange={e => setSocietyId(e.target.value)} placeholder="Database मधील Society ID" required /></label><button className="primary-btn" disabled={busy || !apiUrl}>माहिती लोड करा</button></form>
      <p className="login-help">सुरक्षित API login token आवश्यक आहे. Society ID हा database मधील वास्तविक ID असावा.</p>
    </section>
    {error && <p role="alert" className="setup-error">{error}</p>}
    {message && <p role="status" className="setup-success">{message}</p>}
    <div className="panels">
      <section className="panel"><h2 className="panel-title">नवीन Wing जोडा</h2><form onSubmit={addWing} className="setup-form vertical"><label>Wing Code<input className="login-input" value={code} onChange={e => setCode(e.target.value)} placeholder="A" required maxLength={30}/></label><label>Wing नाव<input className="login-input" value={name} onChange={e => setName(e.target.value)} placeholder="A Wing" required maxLength={100}/></label><button className="primary-btn" disabled={busy || !societyId.trim() || !apiUrl}>Wing जोडा</button></form></section>
      <section className="panel"><h2 className="panel-title">नवीन Flat नोंदणी</h2><form onSubmit={addFlat} className="setup-form vertical"><label>Wing निवडा<select className="login-input" value={selectedWing} onChange={e => setSelectedWing(e.target.value)} required><option value="">Wing निवडा</option>{wings.map(w => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}</select></label><label>Flat Number<input className="login-input" value={flatNumber} onChange={e => setFlatNumber(e.target.value)} placeholder="101" required/></label><label>मजला क्रमांक<input className="login-input" type="number" value={floorNumber} onChange={e => setFloorNumber(e.target.value)} placeholder="1"/></label><button className="primary-btn" disabled={busy || !selectedWing || !apiUrl}>Flat जोडा</button></form></section>
    </div>
    <section className="panel" style={{ marginTop: 18 }}><div className="panel-head"><h2 className="panel-title">नोंदणीकृत Wings</h2><span className="panel-caption">{wings.length} Wings</span></div>
      {wings.length === 0 ? <p className="subtitle">माहिती लोड करा किंवा पहिली Wing जोडा.</p> : <div className="setup-list">{wings.map(w => <div key={w.id} className={"setup-list-item " + (selectedWing === w.id ? "selected" : "")} onClick={() => setSelectedWing(w.id)}><strong>{w.code} · {w.name} {w.isActive ? "" : "(Inactive)"}</strong><span>{w.flatCount} Flats</span><span className="setup-actions"><button type="button" disabled={busy} onClick={e => { e.stopPropagation(); editWing(w); }}>Edit</button><button type="button" disabled={busy} onClick={e => { e.stopPropagation(); setWingActive(w, !w.isActive); }}>{w.isActive ? "Deactivate" : "Activate"}</button></span></div>)}</div>}
      <div className="panel-head" style={{ marginTop: 24 }}><h2 className="panel-title">Flats</h2><span className="panel-caption">{flats.length} Flats</span></div>
      {flats.map(f => <div className="setup-flat" key={f.id}><strong>{f.flatNumber}</strong><span>Flat ID: {wings.find(w => w.id === selectedWing)?.code ?? "WING"}-{f.flatNumber}</span><span>मजला: {f.floorNumber ?? "—"}</span><span>{f.isActive ? "Active" : "Inactive"}</span><button type="button" disabled={busy} onClick={() => editFlat(f)}>Edit</button><button type="button" disabled={busy} onClick={() => setFlatActive(f, !f.isActive)}>{f.isActive ? "Deactivate" : "Activate"}</button></div>)}
    </section>
  </main>;
}
