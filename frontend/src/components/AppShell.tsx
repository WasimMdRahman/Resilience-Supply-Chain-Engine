"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Database,
  Globe2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Radar,
  Settings,
  Sliders,
  X,
} from "lucide-react";
import {
  apiFetch,
  clearAuth,
  getStoredUser,
  getToken,
  isDemoUser,
  updateStoredUser,
  User,
} from "@/lib/api";
import OperationsCopilotWidget from "@/components/OperationsCopilotWidget";

const SUPPORTED_COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "Germany",
  "China",
  "Vietnam",
  "Mexico",
  "Japan",
  "UAE",
];

export function pushToast(message: string, variant: "success" | "info" | "error" = "info") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("resilience-toast", { detail: { message, variant } }));
}

export default function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [scope, setScope] = useState<"global" | "country">("global");
  const [country, setCountry] = useState<string>("India");
  const [savingScope, setSavingScope] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: string } | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    const stored = getStoredUser();
    setUser(stored);
    if (stored?.operation_scope) setScope(stored.operation_scope);
    if (stored?.operation_country) setCountry(stored.operation_country);

    const onUserUpdate = () => {
      const refreshed = getStoredUser();
      setUser(refreshed);
    };
    window.addEventListener("resilience-user-updated", onUserUpdate);
    return () => window.removeEventListener("resilience-user-updated", onUserUpdate);
  }, [router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setToast(detail);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 4000);
    };
    window.addEventListener("resilience-toast", handler);
    return () => {
      window.removeEventListener("resilience-toast", handler);
      clearTimeout(timer);
    };
  }, []);

  const applyOperationMode = async (newScope: "global" | "country", newCountry?: string) => {
    setSavingScope(true);
    try {
      const targetCountry = newScope === "country" ? newCountry || country || "India" : null;
      const updated = await apiFetch<User>("/api/store/operation-mode", {
        method: "PATCH",
        body: JSON.stringify({
          operation_scope: newScope,
          operation_country: targetCountry,
        }),
      });
      setScope(newScope);
      if (targetCountry) setCountry(targetCountry);
      setUser(updated);
      updateStoredUser(updated);
      window.dispatchEvent(new Event("resilience-scope-changed"));
      pushToast(
        newScope === "country" ? `Scope set to ${targetCountry}` : "Scope set to Global",
        "info"
      );
    } catch (err: any) {
      pushToast(err.message || "Could not update operations scope.", "error");
    } finally {
      setSavingScope(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    router.push("/");
  };

  const navLinkClass = (href: string) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors border ${
      pathname === href
        ? "bg-zinc-900 border-zinc-800 text-white"
        : "border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-950"
    }`;

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-black">
      <div className="overflow-y-auto">
        {/* Console Brand Lockup */}
        <div className="px-5 py-5 border-b border-zinc-900 flex items-center justify-between">
          <Link href="/" className="block">
            <div className="text-xs font-semibold tracking-[0.08em] uppercase text-white">
              RESILIENCE OS
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[170px]">
              {user?.store_name || "Operations Console"}
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-zinc-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Navigation (Keldan Central style) */}
        <div className="px-3 py-5 space-y-6">
          <div>
            <div className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-600">
              Overview
            </div>
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass("/dashboard")}
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-zinc-400" />
              Overview Dashboard
            </Link>
          </div>

          <div>
            <div className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-600">
              Operations
            </div>
            <div className="space-y-1">
              <Link
                href="/radar"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass("/radar")}
              >
                <Radar className="w-3.5 h-3.5 text-zinc-400" />
                Disruption Radar
              </Link>
              <Link
                href="/simulator"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass("/simulator")}
              >
                <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                What-If Simulator
              </Link>
              <Link
                href="/store"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass("/store")}
              >
                <Database className="w-3.5 h-3.5 text-zinc-400" />
                Inventory &amp; Sync
              </Link>
            </div>
          </div>

          <div>
            <div className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-600">
              Operations Scope
            </div>
            <div className="px-1 space-y-2">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0A0A0A] border border-zinc-800">
                <button
                  type="button"
                  disabled={savingScope}
                  onClick={() => applyOperationMode("global")}
                  className={`py-1.5 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                    scope === "global"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <Globe2 className="w-3 h-3" /> Global
                </button>
                <button
                  type="button"
                  disabled={savingScope}
                  onClick={() => applyOperationMode("country", country)}
                  className={`py-1.5 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                    scope === "country"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <MapPin className="w-3 h-3" /> Country
                </button>
              </div>
              {scope === "country" && (
                <select
                  value={country}
                  disabled={savingScope}
                  onChange={(e) => applyOperationMode("country", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#0A0A0A] border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div>
            <div className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-zinc-600">
              Administration
            </div>
            <Link
              href="/settings"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass("/settings")}
            >
              <Settings className="w-3.5 h-3.5 text-zinc-400" />
              Settings
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom User & Full-Width Outlined Sign Out */}
      <div className="p-4 border-t border-zinc-900 space-y-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-white truncate">
            {user?.full_name || "Account"}
          </div>
          <div className="text-[11px] text-zinc-500 truncate">{user?.email || ""}</div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-600 mt-1">
            {isDemoUser(user) ? "DEMO MODE (READ-ONLY)" : "WORKSPACE ADMIN"}
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full py-2 px-3 rounded-md bg-[#0A0A0A] hover:bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 hover:text-white font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-black text-zinc-200">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-56 shrink-0 border-r border-zinc-900 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-60 border-r border-zinc-900 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-black/75" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-black">
        <header className="px-6 lg:px-8 py-5 border-b border-zinc-900 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden mt-0.5 p-1.5 rounded border border-zinc-800 text-zinc-400 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-white tracking-tight leading-tight">
                {title}
                {scope === "country" && country && (
                  <span className="ml-2.5 text-xs font-mono font-normal text-zinc-500">
                    / {country}
                  </span>
                )}
              </h1>
              {subtitle && <p className="text-xs text-zinc-500 mt-1">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>

        <main className="flex-1 px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Floating Monochrome Toast */}
      {toast && (
        <div className="fixed bottom-20 right-6 z-50 max-w-sm px-4 py-2.5 rounded-md bg-[#0A0A0A] border border-zinc-800 shadow-2xl text-xs text-zinc-100 flex items-center gap-3">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              toast.variant === "error"
                ? "bg-red-400"
                : toast.variant === "success"
                ? "bg-emerald-400"
                : "bg-zinc-300"
            }`}
          />
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-zinc-500 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom-Right Floating Operations Copilot */}
      <OperationsCopilotWidget />
    </div>
  );
}
