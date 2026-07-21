"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"TRADER" | "GURU">("TRADER");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        await api.register({
          email,
          password,
          full_name: fullName,
          role,
        });
      }
      const { access_token } = await api.login({ email, password });
      localStorage.setItem("hft_token", access_token);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <div className="nav">
        <div className="brand">
          Broker<span>flow</span>
        </div>
      </div>

      <div className="landing">
        <section className="hero">
          <h1>Brokerflow</h1>
          <p>
            Connect your brokerage, subscribe to Trade Guru strategies, and let execution
            run automatically — you keep full account ownership.
          </p>
        </section>

        <div className="landing-auth">
          <div className="panel">
            <h2>{mode === "login" ? "Sign in" : "Create account"}</h2>
            <form className="form" onSubmit={onSubmit}>
              {mode === "register" && (
                <>
                  <label>
                    Full name
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      autoComplete="name"
                    />
                  </label>
                  <label>
                    Role
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as "TRADER" | "GURU")}
                    >
                      <option value="TRADER">Trader</option>
                      <option value="GURU">Trade Guru</option>
                    </select>
                  </label>
                </>
              )}
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </label>
              {error && <p className="error">{error}</p>}
              <div className="row">
                <button className="btn" type="submit" disabled={loading}>
                  {loading ? "Please wait…" : mode === "login" ? "Sign in" : "Register"}
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => {
                    setMode(mode === "login" ? "register" : "login");
                    setError(null);
                  }}
                >
                  {mode === "login" ? "Need an account?" : "Have an account?"}
                </button>
              </div>
            </form>
            <p className="muted" style={{ marginTop: "1rem", marginBottom: 0, fontSize: "0.85rem" }}>
              After <code>make seed</code>: trader@demo.com / guru@demo.com / admin@demo.com
              — password <code>demo12345</code>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
