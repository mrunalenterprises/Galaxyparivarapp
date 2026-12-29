"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type DashboardData = {
  property?: { activeFlats?: number; activeWings?: number };
  people?: { activeMembers?: number; pendingMemberships?: number };
  events?: { publishedEvents?: number; draftEvents?: number };
  finance?: { paymentsAwaitingApproval?: number; totalOutstanding?: string | number };
  community?: { openFeedback?: number; publishedNotices?: number };
};

export default function DashboardPage() {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [adminName, setAdminName] = useState("Administrator");
  const [roleName, setRoleName] = useState("Admin");
  const [signedIn, setSignedIn] = useState(false);
  const [apiMessage, setApiMessage] = useState("Dashboard डेटा पाहण्यासाठी Admin Login आणि API configuration आवश्यक आहे.");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("galaxy_admin_access_token") ?? "";
    const societyId = process.env.NEXT_PUBLIC_SOCIETY_ID ?? sessionStorage.getItem("galaxy_admin_society_id") ?? "";
    const rawUser = sessionStorage.getItem("galaxy_admin_user");
    if (rawUser) {
      try {
        const user = JSON.parse(rawUser) as { fullName?: string; roles?: string[] };
        if (user.fullName) setAdminName(user.fullName);
        if (user.roles?.length) setRoleName(user.roles.includes("super_admin") ? "Super Admin" : user.roles.join(", "));
      } catch { /* Ignore malformed cached profile. */ }
    }
    setSignedIn(Boolean(token));
    if (!token || !apiUrl || !societyId) {
      setApiMessage(!apiUrl ? "Backend API जोडलेली नाही. NEXT_PUBLIC_API_URL सेट करणे बाकी आहे." : !societyId ? "NEXT_PUBLIC_SOCIETY_ID सेट करणे बाकी आहे." : "Admin Login करा.");
      return;
    }
    setLoading(true);
    fetch(apiUrl + "/api/v1/societies/" + encodeURIComponent(societyId) + "/dashboard/admin", {
      headers: { Authorization: "Bearer " + token },
    })
      .then(async response => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.message ?? "Dashboard डेटा मिळाला नाही.");
        return body as DashboardData;
      })
      .then(data => { setDashboard(data); setApiMessage(""); })
      .catch(error => setApiMessage(error instanceof Error ? error.message : "Dashboard डेटा मिळाला नाही."))
      .finally(() => setLoading(false));
  }, [apiUrl]);

  const stats = [
    { label: "एकूण सभासद", value: dashboard?.people?.activeMembers ?? "—", note: "Active सभासद", icon: "♙" },
    { label: "एकूण फ्लॅट्स", value: dashboard?.property?.activeFlats ?? "—", note: (dashboard?.property?.activeWings ?? "—") + " Active Wings", icon: "⌂" },
    { label: "प्रकाशित कार्यक्रम", value: dashboard?.events?.publishedEvents ?? "—", note: "Published Events", icon: "▦" },
    { label: "प्रलंबित मंजुरी", value: dashboard?.finance?.paymentsAwaitingApproval ?? "—", note: "Treasurer Payment Approval", icon: "◷" },
  ];

  function logout() {
    sessionStorage.removeItem("galaxy_admin_access_token");
    sessionStorage.removeItem("galaxy_admin_user");
    window.location.reload();
  }

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">G</div><div><div className="brand-name">GALAXY PARIVAR</div><div className="brand-sub">Society Management</div></div></div>
        <div className="nav-label">MAIN MENU</div>
        <div className="nav-item active"><span className="nav-icon">▦</span> डॅशबोर्ड</div>
        <Link className="nav-item" href="/setup"><span className="nav-icon">⌂</span> सोसायटी माहिती</Link>
        <Link className="nav-item" href="/setup"><span className="nav-icon">▤</span> Wing आणि Flats</Link>
        <Link className="nav-item" href="/manage?tab=members"><span className="nav-icon">♙</span> सभासद</Link>
        <div className="nav-label">COMMUNITY</div>
        <Link className="nav-item" href="/manage?tab=events"><span className="nav-icon">✿</span> पूजा व कार्यक्रम</Link>
        <Link className="nav-item" href="/manage?tab=payments"><span className="nav-icon">₹</span> वर्गणी व पेमेंट</Link>
        <Link className="nav-item" href="/manage?tab=announcements"><span className="nav-icon">▧</span> सूचना</Link>
        <Link className="nav-item" href="/manage?tab=visitors"><span className="nav-icon">♧</span> Visitor सुरक्षा</Link>
        <div className="sidebar-bottom"><div className="profile"><div className="avatar">{adminName.slice(0,1).toUpperCase()}</div><div><div className="profile-name">{adminName}</div><div className="profile-role">{roleName}</div></div></div></div>
      </aside>
      <section className="main">
        <header className="topbar"><div className="crumb">Galaxy Parivar <strong> / Dashboard</strong></div><div className="top-actions"><span className="language">मराठी ⌄</span>{signedIn ? <button className="icon-btn" onClick={logout}>Logout</button> : <Link className="icon-btn" href="/login">Login</Link>}</div></header>
        <div className="content">
          <div className="heading-row"><div><div className="eyebrow">SOCIETY OVERVIEW</div><h1>नमस्कार, {adminName} 👋</h1><div className="subtitle">आपल्या Galaxy Parivar सोसायटीचा आजचा आढावा.</div></div>{!signedIn && <Link className="primary-btn" href="/login">Admin Login ↗</Link>}</div>
          {apiMessage && <p role="status" className="setup-alert">{apiMessage}</p>}
          {loading && <p className="subtitle">Dashboard डेटा लोड होत आहे...</p>}
          <div className="stats">{stats.map(item => <article className="stat-card" key={item.label}><div className="stat-top"><span>{item.label}</span><span className="stat-icon">{item.icon}</span></div><div className="stat-value">{item.value}</div><div className="stat-note">{item.note}</div></article>)}</div>
          <div className="panels">
            <section className="panel"><div className="panel-head"><div><div className="panel-title">सोसायटी सेटअप</div><div className="panel-caption">प्रकल्पाची सध्याची तयारी</div></div><Link className="text-link" href="/setup">View details ↗</Link></div><table className="table"><thead><tr><th>MODULE</th><th>STATUS</th><th>DETAILS</th></tr></thead><tbody>
              <tr><td><strong>सोसायटी प्रोफाइल</strong></td><td><span className="status">{dashboard ? "Connected" : "Setup"}</span></td><td>Galaxy Parivar मूलभूत सेटअप.</td></tr>
              <tr><td><strong>Wing आणि Flat Registry</strong></td><td><span className="status">{dashboard ? "API Ready" : "Pending"}</span></td><td>Wing व फ्लॅट्सची नोंदणी आणि संपादन.</td></tr>
              <tr><td><strong>सभासद व्यवस्थापन</strong></td><td><span className="status">{dashboard ? "API Ready" : "Pending"}</span></td><td>{dashboard?.people?.pendingMemberships ?? "—"} प्रलंबित सदस्य मंजुरी.</td></tr>
              <tr><td><strong>वर्गणी / पेमेंट</strong></td><td><span className="status">{dashboard ? "API Ready" : "Pending"}</span></td><td>प्रलंबित देय रक्कम: ₹{dashboard?.finance?.totalOutstanding ?? "—"}.</td></tr>
              <tr><td><strong>सूचना / Feedback</strong></td><td><span className="status">{dashboard ? "API Ready" : "Pending"}</span></td><td>{dashboard?.community?.publishedNotices ?? "—"} प्रकाशित सूचना · {dashboard?.community?.openFeedback ?? "—"} open feedback.</td></tr>
            </tbody></table></section>
            <section className="panel"><div className="panel-head"><div><div className="panel-title">जलद कृती</div><div className="panel-caption">महत्त्वाच्या सुविधा</div></div></div><div className="quick-grid"><Link className="quick" href="/manage?tab=members"><span>♙</span>सभासद जोडा</Link><Link className="quick" href="/setup"><span>⌂</span>Wing तयार करा</Link><Link className="quick" href="/setup"><span>▤</span>Flat नोंदणी</Link><Link className="quick" href="/manage?tab=events"><span>✿</span>कार्यक्रम तयार करा</Link><Link className="quick" href="/manage?tab=payments"><span>₹</span>पेमेंट मंजुरी</Link><Link className="quick" href="/manage?tab=visitors"><span>♧</span>Visitor नोंदी</Link></div></section>
          </div>
        </div>
      </section>
    </main>
  );
}
