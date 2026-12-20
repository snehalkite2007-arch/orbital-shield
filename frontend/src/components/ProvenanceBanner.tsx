import type { OperatorUser, TleResponse } from "../api";

export function ProvenanceBanner({
  meta,
  user,
  onRefresh,
  onOpenAuth,
  onLogout,
}: {
  meta: TleResponse | null;
  user: OperatorUser | null;
  onRefresh: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}) {
  const isFallback = meta?.source === "FALLBACK_SNAPSHOT" || meta?.source === "STALE_CACHE";
  return (
    <div className="neu-banner">
      <div className="neu-banner-left">
        <span className={`pip ${isFallback ? "warn" : ""}`} />
        <span className={`neu-pill ${isFallback ? "warn" : ""}`}>
          {meta?.source ?? "SYNCING"}
        </span>
        {meta?.fetched_at && <span className="mono-dim">UTC {meta.fetched_at}</span>}
        {user ? (
          <span className="neu-pill">OP: {user.callsign}</span>
        ) : (
          <span className="mono-dim">READ-ONLY GUEST</span>
        )}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <button onClick={onRefresh} className="neu-btn">Force Refresh</button>
        {user ? (
          <button onClick={onLogout} className="neu-btn">Sign Out</button>
        ) : (
          <button onClick={onOpenAuth} className="neu-btn">Operator Login</button>
        )}
      </div>
    </div>
  );
}
