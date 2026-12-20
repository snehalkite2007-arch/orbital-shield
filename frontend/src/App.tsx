import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchCurrentOperator,
  fetchTleGroup,
  setStoredToken,
  type OperatorUser,
  type TleResponse,
} from "./api";
import { AuthModal } from "./components/AuthModal";
import { ProvenanceBanner } from "./components/ProvenanceBanner";

interface OrbitalRecord {
  OBJECT_NAME?: string;
  NORAD_CAT_ID?: number;
  INCLINATION?: number;
  RA_OF_ASC_NODE?: number;
  ARG_OF_PERICENTER?: number;
  ECCENTRICITY?: number;
  MEAN_MOTION?: number;
  EPOCH?: string;
}

function computeShortTermPc(missKm: number, sigmaKm: number, hbrKm: number): number {
  const safeSigma = Math.max(sigmaKm, 0.05);
  const exponent = -0.5 * (missKm / safeSigma) ** 2;
  const areaRatio = (hbrKm ** 2) / (2 * safeSigma ** 2);
  return Math.min(1, Math.max(0, areaRatio * Math.exp(exponent)));
}

function BPlaneScope({
  missKm,
  sigmaKm,
  hbrKm,
  pc,
}: {
  missKm: number;
  sigmaKm: number;
  hbrKm: number;
  pc: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const cx = w / 2;
    const cy = h / 2;

    // Adaptive range so miss distance and 2-sigma ellipse stay readable
    const maxSpanKm = Math.max(6.5, missKm * 1.45, sigmaKm * 2.8);
    const pxPerKm = (Math.min(w, h) * 0.44) / maxSpanKm;

    ctx.clearRect(0, 0, w, h);

    // Range rings & labels
    const ringStep = maxSpanKm > 12 ? 5 : maxSpanKm > 7 ? 2 : 1;
    ctx.font = "10px ui-monospace, SFMono-Regular, monospace";
    for (let rKm = ringStep; rKm <= maxSpanKm; rKm += ringStep) {
      const rad = rKm * pxPerKm;
      ctx.strokeStyle = "rgba(71, 85, 105, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#64748b";
      ctx.fillText(`${rKm}km`, cx + 4, cy - rad + 11);
    }

    // B-plane axes (zeta / xi)
    ctx.strokeStyle = "rgba(71, 85, 105, 0.30)";
    ctx.beginPath();
    ctx.moveTo(12, cy);
    ctx.lineTo(w - 12, cy);
    ctx.moveTo(cx, 12);
    ctx.lineTo(cx, h - 12);
    ctx.stroke();

    // Aspect-ratioed 1-sigma & 2-sigma covariance ellipses
    const rx = Math.max(6, sigmaKm * pxPerKm);
    const ry = Math.max(4, sigmaKm * 0.62 * pxPerKm);
    const ellipseAngle = -0.32;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ellipseAngle);

    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "rgba(2, 132, 199, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 2, ry * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#0284c7";
    ctx.fillStyle = "rgba(2, 132, 199, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Secondary position along miss vector + true-ish HBR ring (with min visibility floor)
    const vecAngle = -0.28;
    const sx = cx + Math.cos(vecAngle) * missKm * pxPerKm;
    const sy = cy + Math.sin(vecAngle) * missKm * pxPerKm;

    // Miss vector line
    ctx.strokeStyle = "rgba(30, 41, 59, 0.55)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.setLineDash([]);

    const hbrPx = Math.max(4, hbrKm * pxPerKm * 12);
    const alertColor = pc >= 1e-4 ? "#e11d48" : pc >= 1e-5 ? "#d97706" : "#059669";
    ctx.strokeStyle = "#e11d48";
    ctx.fillStyle = "rgba(225, 29, 72, 0.24)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, hbrPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e11d48";
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Primary origin reticle
    ctx.strokeStyle = "#059669";
    ctx.fillStyle = "#059669";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();

    // HUD readout corner
    ctx.fillStyle = "#0f172a";
    ctx.font = "600 11px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(`b=${missKm.toFixed(2)}km  ?=${sigmaKm.toFixed(2)}km`, 12, 20);
    ctx.fillStyle = alertColor;
    ctx.fillText(`Pc=${pc.toExponential(2)}`, 12, 35);
  }, [missKm, sigmaKm, hbrKm, pc]);

  return <canvas ref={canvasRef} className="scope-canvas" />;
}

function OrbitGraphicScope({
  primary,
  secondary,
}: {
  primary?: OrbitalRecord;
  secondary?: OrbitalRecord;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const mu = 398600.4418; // km^3/s^2
    const earthKm = 6378.137;

    const orbitMetrics = (rec: OrbitalRecord | undefined, fallbackN: number) => {
      const nRevPerDay = Math.max(0.5, rec?.MEAN_MOTION ?? fallbackN);
      const nRadPerSec = (nRevPerDay * 2 * Math.PI) / 86400;
      const aKm = Math.cbrt(mu / (nRadPerSec * nRadPerSec));
      const ecc = Math.min(0.45, Math.max(0, rec?.ECCENTRICITY ?? 0.001));
      const incRad = ((rec?.INCLINATION ?? 51.6) * Math.PI) / 180;
      const raanRad = ((rec?.RA_OF_ASC_NODE ?? 0) * Math.PI) / 180;
      const argpRad = ((rec?.ARG_OF_PERICENTER ?? 0) * Math.PI) / 180;
      return { nRevPerDay, aKm, ecc, incRad, raanRad, argpRad };
    };

    const projectPoint = (
      cx: number,
      cy: number,
      earthPx: number,
      aKm: number,
      ecc: number,
      incRad: number,
      raanRad: number,
      argpRad: number,
      nu: number
    ) => {
      const p = aKm * (1 - ecc * ecc);
      const rKm = p / (1 + ecc * Math.cos(nu));
      const rPx = (rKm / earthKm) * earthPx;

      // Perifocal -> ECI-like projected coordinates
      const u = argpRad + nu;
      const xOrb = rPx * Math.cos(u);
      const yOrb = rPx * Math.sin(u);

      const cosO = Math.cos(raanRad);
      const sinO = Math.sin(raanRad);
      const cosI = Math.cos(incRad);
      const sinI = Math.sin(incRad);

      const x = xOrb * cosO - yOrb * cosI * sinO;
      const yDepth = xOrb * sinO + yOrb * cosI * cosO;
      const z = yOrb * sinI;

      // Slight perspective foreshortening
      const persp = 1 / (1 - yDepth * 0.0012);
      return {
        px: cx + x * persp,
        py: cy - z * persp,
        depth: yDepth,
      };
    };

    const drawOrbitTrack = (
      cx: number,
      cy: number,
      earthPx: number,
      rec: OrbitalRecord | undefined,
      color: string,
      phaseOffset: number,
      nowSec: number,
      fallbackN: number
    ) => {
      const { nRevPerDay, aKm, ecc, incRad, raanRad, argpRad } = orbitMetrics(rec, fallbackN);
      const samples = 128;
      const pts = [];
      for (let i = 0; i <= samples; i++) {
        const nu = (i / samples) * Math.PI * 2;
        pts.push(projectPoint(cx, cy, earthPx, aKm, ecc, incRad, raanRad, argpRad, nu));
      }

      // Draw back arc (dimmer) then front arc (brighter) for real 3D overlap
      for (const isFront of [false, true]) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = isFront ? 0.92 : 0.28;
        ctx.lineWidth = isFront ? 2.1 : 1.3;
        ctx.beginPath();
        let drawing = false;
        for (let i = 0; i < pts.length - 1; i++) {
          const midDepth = (pts[i].depth + pts[i + 1].depth) * 0.5;
          const match = isFront ? midDepth >= 0 : midDepth < 0;
          if (match) {
            if (!drawing) {
              ctx.moveTo(pts[i].px, pts[i].py);
              drawing = true;
            }
            ctx.lineTo(pts[i + 1].px, pts[i + 1].py);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      // Ascending / descending node markers (nu = 0 and pi)
      const asc = projectPoint(cx, cy, earthPx, aKm, ecc, incRad, raanRad, argpRad, 0);
      const desc = projectPoint(cx, cy, earthPx, aKm, ecc, incRad, raanRad, argpRad, Math.PI);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(asc.px, asc.py, 2.5, 0, Math.PI * 2);
      ctx.moveTo(desc.px + 2.5, desc.py);
      ctx.arc(desc.px, desc.py, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Animated satellite + wake
      const speed = (nRevPerDay / 15.5) * 0.55;
      const nuNow = nowSec * speed + phaseOffset;
      const sat = projectPoint(cx, cy, earthPx, aKm, ecc, incRad, raanRad, argpRad, nuNow);

      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 1; k <= 12; k++) {
        const pt = projectPoint(cx, cy, earthPx, aKm, ecc, incRad, raanRad, argpRad, nuNow - k * 0.07);
        if (k === 1) ctx.moveTo(pt.px, pt.py);
        else ctx.lineTo(pt.px, pt.py);
      }
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sat.px, sat.py, 5, 0, Math.PI * 2);
      ctx.fill();

      return { aKm, nRevPerDay };
    };

    const render = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const nowSec = (now - start) / 1000;

      const m1 = orbitMetrics(primary, 15.5);
      const m2 = orbitMetrics(secondary, 15.2);
      const maxApogeeKm = Math.max(m1.aKm * (1 + m1.ecc), m2.aKm * (1 + m2.ecc), earthKm * 1.4);
      const earthPx = Math.max(18, (Math.min(w, h) * 0.42) * (earthKm / maxApogeeKm));

      ctx.clearRect(0, 0, w, h);

      // Earth body + equator
      ctx.fillStyle = "#cbd5e1";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, earthPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "rgba(71, 85, 105, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, earthPx, earthPx * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();

      const info1 = drawOrbitTrack(cx, cy, earthPx, primary, "#0284c7", 0.4, nowSec, 15.5);
      const info2 = drawOrbitTrack(cx, cy, earthPx, secondary, "#e11d48", 2.2, nowSec, 15.2);

      // Compact telemetry overlay
      ctx.fillStyle = "#0f172a";
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(`PRI a=${Math.round(info1.aKm)}km  i=${(primary?.INCLINATION ?? 51.6).toFixed(1)}?`, 12, 18);
      ctx.fillStyle = "#be123c";
      ctx.fillText(`SEC a=${Math.round(info2.aKm)}km  i=${(secondary?.INCLINATION ?? 51.6).toFixed(1)}?`, 12, 32);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [primary, secondary]);

  return <canvas ref={canvasRef} className="scope-canvas" />;
}

export default function App() {
  const [group, setGroup] = useState("stations");
  const [meta, setMeta] = useState<TleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [user, setUser] = useState<OperatorUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [primaryIdx, setPrimaryIdx] = useState(0);
  const [secondaryIdx, setSecondaryIdx] = useState(1);
  const [missKm, setMissKm] = useState(1.8);
  const [sigmaKm, setSigmaKm] = useState(1.2);
  const [hbrKm, setHbrKm] = useState(0.02);

  const load = async (force = false) => {
    try {
      setError(null);
      const data = await fetchTleGroup(group, force);
      setMeta(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Telemetry link failed");
    }
  };

  useEffect(() => {
    fetchCurrentOperator()
      .then((u) => setUser(u))
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    load(false);
  }, [user, group]);

  const records = (meta?.records ?? []) as OrbitalRecord[];
  const primary = records[primaryIdx];
  const secondary = records[secondaryIdx] ?? records[0];

  const pc = useMemo(() => computeShortTermPc(missKm, sigmaKm, hbrKm), [missKm, sigmaKm, hbrKm]);
  const stateClass = pc >= 1e-4 ? "state-high" : pc >= 1e-5 ? "state-med" : "state-low";
  const threatCode = pc >= 1e-4 ? "RED — Maneuver Trade" : pc >= 1e-5 ? "AMBER — Track Close" : "GREEN — Nominal";

  const cdmPayload = useMemo(
    () =>
      JSON.stringify(
        {
          CCSDS_CDM_VERS: "1.0",
          PROVENANCE_SOURCE: meta?.source ?? "UNKNOWN",
          PROVENANCE_UTC: meta?.fetched_at ?? null,
          PRIMARY_OBJECT: primary?.OBJECT_NAME ?? "UNKNOWN",
          PRIMARY_NORAD_ID: primary?.NORAD_CAT_ID ?? null,
          SECONDARY_OBJECT: secondary?.OBJECT_NAME ?? "UNKNOWN",
          SECONDARY_NORAD_ID: secondary?.NORAD_CAT_ID ?? null,
          MISS_DISTANCE_KM: missKm,
          COVARIANCE_SIGMA_KM: sigmaKm,
          HARD_BODY_RADIUS_KM: hbrKm,
          COLLISION_PROBABILITY: Number(pc.toExponential(4)),
        },
        null,
        2
      ),
    [meta, primary, secondary, missKm, sigmaKm, hbrKm, pc]
  );

  const copyCdm = async () => {
    await navigator.clipboard.writeText(cdmPayload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setMeta(null);
    setAuthOpen(true);
  };

  return (
    <div>
      <ProvenanceBanner
        meta={meta}
        user={user}
        onRefresh={() => load(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      {authChecking ? (
        <main className="neu-shell">
          <div className="neu-panel neu-raised mono-dim">Verifying operator clearance...</div>
        </main>
      ) : !user ? (
        <main className="neu-shell">
          <div className="neu-panel neu-raised mono-dim">Operator authentication required.</div>
        </main>
      ) : (
        <main className="neu-shell">
          <header className="neu-header neu-raised">
            <div>
              <h1 className="neu-title">OrbitalShield</h1>
              <p className="neu-sub">CelesTrak GP Proxy · Orbital Plane Scope · Short-Term P<sub>c</sub> Triage</p>
            </div>
            <label className="neu-field" style={{ minWidth: 190 }}>
              <span>Catalog Sector</span>
              <select
                className="neu-select"
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setPrimaryIdx(0);
                  setSecondaryIdx(1);
                }}
              >
                <option value="stations">stations</option>
                <option value="active">active</option>
                <option value="starlink">starlink</option>
              </select>
            </label>
          </header>

          {error && <div className="neu-error">LINK ERR: {error}</div>}

          <section className="neu-panel neu-raised grid-2">
            <label className="neu-field">
              <span>Primary Asset</span>
              <select className="neu-select" value={primaryIdx} onChange={(e) => setPrimaryIdx(Number(e.target.value))}>
                {records.map((r, i) => (
                  <option key={`${r.NORAD_CAT_ID ?? i}-${i}`} value={i}>
                    {r.OBJECT_NAME ?? "UNKNOWN"} [{r.NORAD_CAT_ID ?? "N/A"}]
                  </option>
                ))}
              </select>
            </label>

            <label className="neu-field">
              <span>Secondary / Debris Asset</span>
              <select className="neu-select" value={secondaryIdx} onChange={(e) => setSecondaryIdx(Number(e.target.value))}>
                {records.map((r, i) => (
                  <option key={`${r.NORAD_CAT_ID ?? i}-${i}`} value={i}>
                    {r.OBJECT_NAME ?? "UNKNOWN"} [{r.NORAD_CAT_ID ?? "N/A"}]
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="neu-panel neu-raised grid-3">
            <label className="neu-field">
              <span>Miss Distance · {missKm.toFixed(2)} km</span>
              <input className="neu-range" type="range" min={0.1} max={6} step={0.1} value={missKm} onChange={(e) => setMissKm(Number(e.target.value))} />
            </label>
            <label className="neu-field">
              <span>Covariance σ · {sigmaKm.toFixed(2)} km</span>
              <input className="neu-range" type="range" min={0.2} max={3.5} step={0.1} value={sigmaKm} onChange={(e) => setSigmaKm(Number(e.target.value))} />
            </label>
            <label className="neu-field">
              <span>Hard-Body Radius · {hbrKm.toFixed(3)} km</span>
              <input className="neu-range" type="range" min={0.005} max={0.08} step={0.005} value={hbrKm} onChange={(e) => setHbrKm(Number(e.target.value))} />
            </label>
          </section>

          <section className="grid-3">
            <div className="neu-panel neu-raised">
              <div className="metric-label">Encounter P<sub>c</sub></div>
              <div className={`metric-val ${stateClass}`}>{pc.toExponential(3)}</div>
              <div className="mono-dim" style={{ marginTop: 6 }}>{threatCode}</div>
            </div>
            <div className="neu-panel neu-raised">
              <div className="metric-label">Primary Inclination</div>
              <div className="metric-val">
                {primary?.INCLINATION !== undefined ? `${primary.INCLINATION.toFixed(2)}°` : "—"}
              </div>
              <div className="mono-dim" style={{ marginTop: 6 }}>
                {primary?.OBJECT_NAME ?? "—"} · {primary?.MEAN_MOTION?.toFixed(2) ?? "—"} rev/d
              </div>
            </div>
            <div className="neu-panel neu-raised">
              <div className="metric-label">Secondary Inclination</div>
              <div className="metric-val">
                {secondary?.INCLINATION !== undefined ? `${secondary.INCLINATION.toFixed(2)}°` : "—"}
              </div>
              <div className="mono-dim" style={{ marginTop: 6 }}>
                {secondary?.OBJECT_NAME ?? "—"} · {secondary?.MEAN_MOTION?.toFixed(2) ?? "—"} rev/d
              </div>
            </div>
          </section>

          <section className="grid-scopes">
            <div className="neu-panel neu-raised">
              <div className="metric-label" style={{ marginBottom: 10 }}>Orbital Plane & Track Scope</div>
              <OrbitGraphicScope primary={primary} secondary={secondary} />
              <div className="legend-row mono-dim">
                <span>Blue: Primary (a, i, ?)</span>
                <span>Rose: Secondary</span>
                <span>Dots: Nodes</span>
              </div>
            </div>

            <div className="neu-panel neu-raised">
              <div className="metric-label" style={{ marginBottom: 10 }}>B-Plane Conjunction Scope</div>
              <BPlaneScope missKm={missKm} sigmaKm={sigmaKm} hbrKm={hbrKm} pc={pc} />
              <div className="legend-row mono-dim">
                <span>Green: Primary</span>
                <span>Blue: 1σ / 2σ Covariance</span>
                <span>Rose: Combined HBR</span>
              </div>
            </div>
          </section>

          <section className="neu-panel neu-raised">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className="metric-label">CDM Telemetry Packet</span>
              <button onClick={copyCdm} className="neu-btn">{copied ? "Copied" : "Copy JSON"}</button>
            </div>
            <pre className="cdm-box">{cdmPayload}</pre>
          </section>
        </main>
      )}

      <AuthModal
        open={authOpen || (!authChecking && !user)}
        blocking={!user}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          setAuthOpen(false);
          load(false);
        }}
      />
    </div>
  );
}
