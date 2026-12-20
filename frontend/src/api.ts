export interface TleResponse {
  group: string;
  source: "LIVE" | "CACHED" | "STALE_CACHE" | "FALLBACK_SNAPSHOT";
  fetched_at: string;
  age_seconds: number | null;
  records: Array<Record<string, unknown>>;
}

export interface OperatorUser {
  id: number;
  email: string;
  callsign: string;
  role: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: OperatorUser;
}

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";
const TOKEN_KEY = "orbital_shield_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function registerOperator(email: string, callsign: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, callsign, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail ?? `Registration failed: ${res.status}`);
  setStoredToken(data.access_token);
  return data;
}

export async function loginOperator(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail ?? `Login failed: ${res.status}`);
  setStoredToken(data.access_token);
  return data;
}

export async function fetchCurrentOperator(): Promise<OperatorUser | null> {
  const token = getStoredToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    setStoredToken(null);
    return null;
  }
  return res.json();
}

export async function fetchTleGroup(group: string, forceRefresh = false): Promise<TleResponse> {
  const url = `${API_BASE}/api/tle?group=${encodeURIComponent(group)}&force_refresh=${forceRefresh}`;
  const headers: Record<string, string> = {};
  const token = getStoredToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail ?? `Proxy error: ${res.status}`);
  return data;
}
