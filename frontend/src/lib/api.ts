const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export interface User {
  id: number;
  email: string;
  full_name: string;
  store_name: string;
  operation_scope?: "global" | "country";
  operation_country?: string | null;
  is_demo?: boolean;
}

export function isDemoUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.is_demo || user.email?.toLowerCase() === "demo@resilienceos.app");
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("resilience_token");
}

export function setAuth(token: string, user: User) {
  localStorage.setItem("resilience_token", token);
  localStorage.setItem("resilience_user", JSON.stringify(user));
}

export function updateStoredUser(user: User) {
  if (typeof window === "undefined") return;
  localStorage.setItem("resilience_user", JSON.stringify(user));
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("resilience_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function clearAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("resilience_token");
  localStorage.removeItem("resilience_user");
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearAuth();
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/" &&
      window.location.pathname !== "/login"
    ) {
      window.location.href = "/login";
    }
    throw new Error("Please sign in again.");
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      detail = errData.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  return (await res.text()) as unknown as T;
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function categoryLabel(cat: string): string {
  const map: Record<string, string> = {
    weather: "Extreme Weather",
    port_congestion: "Port Congestion",
    tariff_geopolitics: "Tariff / Trade",
    labor_strike: "Labor Strike",
    supplier_failure: "Factory Issue",
  };
  return map[cat] || cat;
}
