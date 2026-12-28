"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type LoginResponse = {
  accessToken?: string;
  tokenType?: string;
  user?: { id?: string; fullName?: string; roles?: string[] };
  message?: string | string[];
};

export default function LoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const normalizedMobile = mobile.replace(/[\s-]/g, "");
    if (!/^\+?[0-9]{10,15}$/.test(normalizedMobile)) {
      setError("कृपया योग्य मोबाईल नंबर टाका.");
      return;
    }
    if (password.length < 8) {
      setError("पासवर्ड किमान 8 अक्षरांचा असावा.");
      return;
    }
    const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
    if (!apiUrl) {
      setError("Login API जोडलेली नाही. Admin API deployment आणि NEXT_PUBLIC_API_URL सेट करणे बाकी आहे. कृपया व्यवस्थापकाशी संपर्क करा.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(\`\${apiUrl}/api/v1/auth/login\`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobileNumber: normalizedMobile, password }),
      });
      const data = (await response.json().catch(() => ({}))) as LoginResponse;
      if (!response.ok || !data.accessToken) {
        const message = Array.isArray(data.message) ? data.message[0] : data.message;
        throw new Error(message || "मोबाईल नंबर किंवा पासवर्ड चुकीचा आहे.");
      }
      sessionStorage.setItem("galaxy_admin_access_token", data.accessToken);
      sessionStorage.setItem("galaxy_admin_user", JSON.stringify(data.user ?? {}));
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login करताना अडचण आली. पुन्हा प्रयत्न करा.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="brand" style={{ padding: 0 }}><div className="brand-mark">G</div><div><div className="brand-name">GALAXY PARIVAR</div><div className="brand-sub">Society Management</div></div></div>
        <h1>Admin Login</h1>
        <p className="subtitle">आपल्या Galaxy Parivar सोसायटीच्या Admin Panel मध्ये सुरक्षित प्रवेश करा.</p>
        <form onSubmit={handleSubmit}>
          <label className="field" htmlFor="mobile">मोबाईल नंबर</label>
          <input className="login-input" id="mobile" name="mobile" type="tel" inputMode="tel" placeholder="10 अंकी मोबाईल नंबर" autoComplete="username" value={mobile} onChange={(event) => setMobile(event.target.value)} required />
          <label className="field" htmlFor="password">पासवर्ड</label>
          <input className="login-input" id="password" name="password" type="password" placeholder="आपला पासवर्ड" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
          {error && <p role="alert" aria-live="polite" className="login-help" style={{ color: "#b42318", background: "#fff1f0", padding: 12, borderRadius: 10 }}>{error}</p>}
          <button className="primary-btn login-submit" type="submit" disabled={busy} style={{ opacity: busy ? .7 : 1, cursor: busy ? "wait" : "pointer" }}>{busy ? "Login होत आहे..." : "Login करा"}</button>
        </form>
        <p className="login-help">तुमचा नोंदणीकृत मोबाईल नंबर आणि पासवर्ड वापरा. चुकीच्या login प्रयत्नांना सुरक्षितपणे नकार दिला जाईल.</p>
        <p className="login-help"><Link href="/">← Dashboard कडे परत</Link></p>
      </section>
    </main>
  );
}
