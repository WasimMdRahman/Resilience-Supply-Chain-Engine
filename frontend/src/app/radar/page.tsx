"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, RefreshCw } from "lucide-react";
import AppShell, { pushToast } from "@/components/AppShell";
import { apiFetch, categoryLabel, getStoredUser, isDemoUser } from "@/lib/api";

export default function LiveRadarPage() {
  const router = useRouter();
  const [isDemo, setIsDemo] = useState(false);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const [headline, setHeadline] = useState("");
  const [region, setRegion] = useState("");
  const [portName, setPortName] = useState("");
  const [classifying, setClassifying] = useState(false);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const [alertData, supData] = await Promise.all([
        apiFetch("/api/radar/alerts"),
        apiFetch("/api/store/suppliers"),
      ]);
      setAlerts(alertData);
      setSuppliers(supData);
      if (supData.length > 0 && !region) {
        setRegion(supData[0].city);
        setPortName(supData[0].port_name);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setIsDemo(isDemoUser(getStoredUser()));
    loadAlerts();
    const onScopeChange = () => loadAlerts();
    window.addEventListener("resilience-scope-changed", onScopeChange);
    return () => window.removeEventListener("resilience-scope-changed", onScopeChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLiveScan = async () => {
    setScanning(true);
    try {
      const res = await apiFetch("/api/radar/scan", { method: "POST" });
      pushToast(res.message || "Scan complete.", "success");
      await loadAlerts();
    } catch (err: any) {
      pushToast(err.message || "Scan failed.", "error");
    } finally {
      setScanning(false);
    }
  };

  const handleClassifyHeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      pushToast("Adding custom headlines is disabled in Demo mode. Create a free account to add custom signals.", "info");
      return;
    }
    if (!headline.trim()) return;
    setClassifying(true);
    try {
      await apiFetch("/api/radar/classify-headline", {
        method: "POST",
        body: JSON.stringify({ headline, region, port_name: portName }),
      });
      setHeadline("");
      pushToast("Headline scored and added to active alerts.", "success");
      await loadAlerts();
    } catch (err: any) {
      pushToast(err.message || "Classification failed.", "error");
    } finally {
      setClassifying(false);
    }
  };

  const handleDismiss = async (id: number) => {
    if (isDemo) {
      pushToast("Dismissing alerts is disabled in Demo mode.", "info");
      return;
    }
    try {
      await apiFetch(`/api/radar/alerts/${id}/dismiss`, { method: "PATCH" });
      pushToast("Alert dismissed.", "info");
      await loadAlerts();
    } catch (err: any) {
      pushToast(err.message || "Could not dismiss alert.", "error");
    }
  };

  const activeAlerts = alerts.filter((a) => a.is_active);

  return (
    <AppShell
      title="Disruption Radar"
      subtitle="Live weather forecasts and global logistics RSS feeds matched to your active hubs."
      action={
        <button
          onClick={handleLiveScan}
          disabled={scanning}
          className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
          {scanning ? "Scanning..." : "Scan Weather & News"}
        </button>
      }
    >
      <div className="space-y-5">
        {/* Custom Signal Scorer */}
        <form
          onSubmit={handleClassifyHeadline}
          className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 space-y-3"
        >
          <div className="text-xs font-semibold text-white">Score Custom Signal</div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              disabled={isDemo}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder={
                isDemo
                  ? "Custom headline scoring is locked in Demo mode"
                  : 'Paste a news headline (e.g. "Port workers strike slows terminal loading")'
              }
              className="lg:col-span-6 px-3 py-2 rounded-md bg-black border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
            />
            <select
              value={region}
              onChange={(e) => {
                const selectedCity = e.target.value;
                setRegion(selectedCity);
                const match = suppliers.find(
                  (s) => s.city === selectedCity || s.country === selectedCity
                );
                if (match) setPortName(match.port_name);
              }}
              className="lg:col-span-2 px-3 py-2 rounded-md bg-black border border-zinc-800 text-zinc-200 text-xs focus:outline-none focus:border-zinc-500"
            >
              {suppliers.length === 0 ? (
                <option value="">No regions</option>
              ) : (
                Array.from(new Set(suppliers.flatMap((s) => [s.city, s.country]))).map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))
              )}
            </select>
            <select
              value={portName}
              onChange={(e) => setPortName(e.target.value)}
              className="lg:col-span-2 px-3 py-2 rounded-md bg-black border border-zinc-800 text-zinc-200 text-xs focus:outline-none focus:border-zinc-500"
            >
              {suppliers.length === 0 ? (
                <option value="">No hubs</option>
              ) : (
                Array.from(new Set(suppliers.map((s) => s.port_name))).map((port) => (
                  <option key={port} value={port}>
                    {port}
                  </option>
                ))
              )}
            </select>
            <button
              type="submit"
              disabled={isDemo || classifying || suppliers.length === 0}
              className="lg:col-span-2 px-3.5 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white font-medium text-xs transition-colors disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              {isDemo && <Lock className="w-3 h-3" />}
              {classifying ? "Scoring..." : "Classify & Add"}
            </button>
          </div>
        </form>

        {/* Active Threats Panel */}
        <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-white">
              Active Threats ({activeAlerts.length})
            </h2>
          </div>

          {loading ? (
            <div className="p-6 text-xs font-mono text-zinc-500">Loading alerts...</div>
          ) : activeAlerts.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500">
              No active threats detected. Run a live weather &amp; news scan above.
            </div>
          ) : (
            <div className="divide-y divide-zinc-900">
              {activeAlerts.map((a) => (
                <div
                  key={a.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-950 transition-colors"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                          a.severity >= 7.5
                            ? "bg-red-950/50 border-red-800/60 text-red-400"
                            : a.severity >= 5.5
                            ? "bg-amber-950/50 border-amber-800/60 text-amber-300"
                            : "bg-zinc-900 border-zinc-800 text-zinc-300"
                        }`}
                      >
                        {categoryLabel(a.category)} · {a.severity}/10
                      </span>
                      <span className="text-zinc-400">
                        {a.region}
                        {a.port_name ? ` → ${a.port_name}` : ""}
                      </span>
                      <span className="text-zinc-600">
                        {a.source} · {Math.round((a.confidence || 0.85) * 100)}% conf
                      </span>
                    </div>
                    <h3 className="text-sm font-medium text-white">{a.title}</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed max-w-3xl">{a.summary}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => router.push(`/simulator?alertId=${a.id}`)}
                      className="px-3 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs transition-colors"
                    >
                      Simulate Impact
                    </button>
                    {!isDemo && (
                      <button
                        onClick={() => handleDismiss(a.id)}
                        className="px-3 py-1.5 rounded-md bg-black border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white text-xs transition-colors"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
