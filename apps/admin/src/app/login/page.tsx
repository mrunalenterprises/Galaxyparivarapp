import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="brand" style={{ padding: 0 }}><div className="brand-mark">G</div><div><div className="brand-name">GALAXY PARIVAR</div><div className="brand-sub">Society Management</div></div></div>
        <h1>Admin Login</h1>
        <p className="subtitle">आपल्या सोसायटीच्या Admin Panel मध्ये प्रवेश करा.</p>
        <form>
          <label className="field" htmlFor="mobile">मोबाईल नंबर</label>
          <input className="login-input" id="mobile" type="tel" placeholder="10 अंकी मोबाईल नंबर" autoComplete="username" />
          <label className="field" htmlFor="password">पासवर्ड</label>
          <input className="login-input" id="password" type="password" placeholder="आपला पासवर्ड" autoComplete="current-password" />
          <button className="primary-btn login-submit" type="button" disabled style={{ opacity: .6, cursor: "not-allowed" }}>Login (Backend जोडणे बाकी)</button>
        </form>
        <p className="login-help">सुरक्षित लॉगिन सुविधा API जोडणी आणि Super Admin सेटअपनंतर सक्रिय होईल.</p>
        <p className="login-help"><Link href="/">← Dashboard कडे परत</Link></p>
      </section>
    </main>
  );
}
