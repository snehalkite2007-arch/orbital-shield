import { useState, type FormEvent } from "react";
import { loginOperator, registerOperator, type OperatorUser } from "../api";

export function AuthModal({
  open,
  blocking = false,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  blocking?: boolean;
  onClose: () => void;
  onAuthenticated: (user: OperatorUser) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [callsign, setCallsign] = useState("ORBIT-01");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === "login"
          ? await loginOperator(email, password)
          : await registerOperator(email, callsign, password);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="auth-backdrop"
      onClick={blocking ? undefined : onClose}
    >
      <div className="neu-raised auth-card" onClick={(e) => e.stopPropagation()}>
        {blocking && (
          <div style={{ display: "grid", gap: 4 }}>
            <span className="neu-pill" style={{ width: "fit-content" }}>OPERATOR CLEARANCE REQUIRED</span>
            <h2 style={{ margin: "4px 0 0", fontSize: 22 }}>OrbitalShield Entry Gate</h2>
            <p className="mono-dim" style={{ margin: 0 }}>
              Authenticate to unlock telemetry scopes, B-plane triage, and CDM export.
            </p>
          </div>
        )}

        <div className="auth-tabs">
          <button
            type="button"
            className={`neu-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => setMode("login")}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`neu-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => setMode("register")}
          >
            Register
          </button>
        </div>

        <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
          {mode === "register" && (
            <label className="neu-field">
              <span>Operator Callsign</span>
              <input
                className="neu-input"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                required
              />
            </label>
          )}
          <label className="neu-field">
            <span>Email</span>
            <input
              className="neu-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="neu-field">
            <span>Password (min 8 chars)</span>
            <input
              className="neu-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </label>

          {error && <div className="neu-error">{error}</div>}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
            {!blocking && (
              <button type="button" className="neu-btn" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="neu-btn" disabled={busy}>
              {busy ? "Verifying..." : mode === "login" ? "Authorize" : "Create Operator"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
