import Link from "next/link";

const stats = [
  { label: "एकूण सभासद", value: "—", note: "सभासद नोंदणी सुरू झाल्यावर दिसेल", icon: "♙" },
  { label: "एकूण फ्लॅट्स", value: "—", note: "Wing नुसार फ्लॅट्स", icon: "⌂" },
  { label: "आगामी कार्यक्रम", value: "—", note: "कार्यक्रम नियोजन", icon: "▦" },
  { label: "प्रलंबित मंजुरी", value: "—", note: "समितीची कार्यवाही", icon: "◷" },
];

const activities = [
  ["सोसायटी प्रोफाइल", "Galaxy Parivar साठी मूलभूत सेटअप तयार आहे.", "Setup"],
  ["Wing आणि Flat Registry", "Wing व फ्लॅट्सची नोंदणी सुरू करता येईल.", "Next step"],
  ["सभासद व्यवस्थापन", "सभासद नोंदणी व मंजुरी मॉड्यूल पुढील टप्प्यात.", "Planned"],
];

export default function DashboardPage() {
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
        <div className="nav-item"><span className="nav-icon">⚙</span> सेटिंग्ज</div>
        <div className="sidebar-bottom"><div className="profile"><div className="avatar">A</div><div><div className="profile-name">Administrator</div><div className="profile-role">Super Admin</div></div></div></div>
      </aside>
      <section className="main">
        <header className="topbar"><div className="crumb">Galaxy Parivar <strong> / Dashboard</strong></div><div className="top-actions"><span className="language">मराठी ⌄</span><button className="icon-btn" aria-label="Notifications">♧</button></div></header>
        <div className="content">
          <div className="heading-row"><div><div className="eyebrow">SOCIETY OVERVIEW</div><h1>नमस्कार, Administrator 👋</h1><div className="subtitle">आपल्या Galaxy Parivar सोसायटीचा आजचा आढावा.</div></div><Link className="primary-btn" href="/login">Admin Login ↗</Link></div>
          <div className="stats">{stats.map((item) => <article className="stat-card" key={item.label}><div className="stat-top"><span>{item.label}</span><span className="stat-icon">{item.icon}</span></div><div className="stat-value">{item.value}</div><div className="stat-note">{item.note}</div></article>)}</div>
          <div className="panels">
            <section className="panel"><div className="panel-head"><div><div className="panel-title">सोसायटी सेटअप</div><div className="panel-caption">प्रकल्पाची सध्याची तयारी</div></div><span className="text-link">View details ↗</span></div><table className="table"><thead><tr><th>MODULE</th><th>STATUS</th><th>DETAILS</th></tr></thead><tbody>{activities.map(([name, detail, status]) => <tr key={name}><td><strong>{name}</strong></td><td><span className={status === "Planned" ? "status pending" : "status"}>{status}</span></td><td>{detail}</td></tr>)}</tbody></table></section>
            <section className="panel"><div className="panel-head"><div><div className="panel-title">जलद कृती</div><div className="panel-caption">महत्त्वाच्या सुविधा</div></div></div><div className="quick-grid"><Link className="quick" href="/manage?tab=members"><span>♙</span>सभासद जोडा</Link><Link className="quick" href="/setup"><span>⌂</span>Wing तयार करा</Link><Link className="quick" href="/setup"><span>▤</span>Flat नोंदणी</Link><Link className="quick" href="/manage?tab=events"><span>✿</span>कार्यक्रम तयार करा</Link></div></section>
          </div>
        </div>
      </section>
    </main>
  );
}
