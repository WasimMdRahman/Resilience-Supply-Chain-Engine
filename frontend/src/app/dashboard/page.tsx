"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, RefreshCw, Send, Terminal, Trash2 } from "lucide-react";
import AppShell, { pushToast } from "@/components/AppShell";
import SupplyChainVisuals from "@/components/SupplyChainVisuals";
import { apiFetch, categoryLabel, formatMoney, getStoredUser, isDemoUser } from "@/lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [copilotQuery, setCopilotQuery] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotReply, setCopilotReply] = useState<{ answer: string; engine: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await apiFetch("/api/dashboard/overview");
      setData(res);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      console.error(err);
      setLoadError(err?.message || "Could not reach the backend server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setIsDemo(isDemoUser(getStoredUser()));
    loadData();
    const onScopeChange = () => loadData();
    window.addEventListener("resilience-scope-changed", onScopeChange);
    return () => window.removeEventListener("resilience-scope-changed", onScopeChange);
  }, []);

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      await apiFetch("/api/store/load-demo", { method: "POST" });
      pushToast("Sample store loaded.", "success");
      await loadData();
    } catch (err: any) {
      pushToast(err.message || "Could not load sample store.", "error");
    } finally {
      setSeeding(false);
    }
  };

  const handleClearDemo = async () => {
    setClearing(true);
    try {
      const res = await apiFetch("/api/store/clear-demo", { method: "POST" });
      pushToast(
        res.message || (res.cleared ? "Demo data cleared." : "No demo data found."),
        res.cleared ? "success" : "info"
      );
      if (res.cleared) {
        await loadData();
      }
    } catch (err: any) {
      pushToast(err.message || "Could not clear demo data.", "error");
    } finally {
      setClearing(false);
    }
  };

  const askCopilot = async (customQuestion?: string) => {
    const q = (customQuestion ?? copilotQuery).trim();
    if (!q) return;
    if (customQuestion) setCopilotQuery(customQuestion);
    setCopilotLoading(true);
    try {
      const res = await apiFetch<{ answer: string; engine: string }>("/api/ai/copilot", {
        method: "POST",
        body: JSON.stringify({ question: q }),
      });
      setCopilotReply(res);
    } catch (err: any) {
      pushToast(err.message || "Operations Copilot could not respond.", "error");
    } finally {
      setCopilotLoading(false);
    }
  };

  const kpis = data?.kpis;
  const urgentProducts = data?.urgent_products || [];
  const maxRisk = Math.max(...urgentProducts.map((p: any) => p.estimated_revenue_at_risk || 0), 1);
  const maxRunway = Math.max(...urgentProducts.map((p: any) => p.days_left || 0), 30);

  return (
    <AppShell
      title="Overview Dashboard"
      subtitle="Operational supply chain telemetry, inventory exposure, and live model diagnostics."
      action={
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            className="px-3 py-1.5 rounded-md bg-[#0A0A0A] hover:bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {!isDemo && (
            <button
              onClick={handleClearDemo}
              disabled={clearing}
              className="px-3 py-1.5 rounded-md bg-[#0A0A0A] hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {clearing ? "Clearing..." : "Clear Demo"}
            </button>
          )}
          <Link
            href="/simulator"
            className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs transition-colors"
          >
            Run Simulation
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-lg bg-[#0A0A0A] border border-zinc-900" />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="h-64 rounded-lg bg-[#0A0A0A] border border-zinc-900" />
            <div className="h-64 rounded-lg bg-[#0A0A0A] border border-zinc-900" />
          </div>
        </div>
      ) : !kpis ? (
        <div className="py-20 text-center max-w-md mx-auto">
          <h2 className="text-sm font-semibold text-white">Unable to load dashboard telemetry</h2>
          <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
            {loadError || "The backend server may be waking up from idle (~30 seconds on free tier)."}
          </p>
          <button
            onClick={loadData}
            className="mt-5 px-4 py-2 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs"
          >
            Retry Connection
          </button>
        </div>
      ) : kpis.total_products === 0 ? (
        <div className="py-20 text-center max-w-md mx-auto">
          <Package className="w-7 h-7 text-zinc-600 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-white">No inventory telemetry recorded</h2>
          <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
            Connect Shopify, link a Google Sheet, upload a CSV, or load sample data to populate metrics.
          </p>
          <div className="flex items-center justify-center gap-2.5 mt-6">
            <Link
              href="/store"
              className="px-4 py-2 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs"
            >
              Connect Store Data
            </Link>
            <button
              onClick={handleLoadDemo}
              disabled={seeding}
              className="px-4 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-300 text-xs font-medium"
            >
              {seeding ? "Loading..." : "Load Sample Store"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Top KPI Grid (Keldan Central pure-black card grid, pure white numbers) */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                Revenue at Risk
              </div>
              <div className="text-2xl font-semibold text-white mt-2.5 font-mono tabular-nums">
                {formatMoney(kpis.estimated_revenue_at_risk)}
              </div>
              <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                of {formatMoney(kpis.monthly_revenue)}/mo
              </div>
            </div>

            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                Exposed SKUs
              </div>
              <div className="text-2xl font-semibold text-white mt-2.5 font-mono tabular-nums">
                {kpis.products_in_danger_count}
                <span className="text-sm text-zinc-600 font-normal"> / {kpis.total_products}</span>
              </div>
              <div className="text-[11px] text-zinc-500 mt-1">
                Alerted or &lt;15d runway
              </div>
            </div>

            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                Active Disruption Alerts
              </div>
              <div className="text-2xl font-semibold text-white mt-2.5 font-mono tabular-nums">
                {kpis.active_alerts_count}
              </div>
              <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                {kpis.total_suppliers} active suppliers
              </div>
            </div>

            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                Profit Protected
              </div>
              <div className="text-2xl font-semibold text-white mt-2.5 font-mono tabular-nums">
                {formatMoney(kpis.total_profit_protected)}
              </div>
              <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                {kpis.approved_playbooks_count} approved plan(s)
              </div>
            </div>
          </div>

          {/* 2-Column Monochrome Charts Row (Exact Keldan Central visual style) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Chart 1: Vertical Monochrome Bar Chart — SKU Revenue Exposure */}
            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-xs font-semibold text-white mb-4">
                SKU Revenue Exposure Breakdown
              </div>
              {urgentProducts.length === 0 ? (
                <div className="h-48 rounded-md border border-dashed border-zinc-800 flex flex-col items-center justify-center text-center px-6">
                  <div className="text-xs font-medium text-zinc-300">No SKU exposure recorded</div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Exposure bars populate when active alerts match your inventory.
                  </div>
                </div>
              ) : (
                <div className="h-48 flex flex-col justify-between">
                  <div className="flex-1 relative flex items-end gap-4 px-2 pt-4 pb-1 border-b border-zinc-800">
                    {/* Faint horizontal dashed gridlines */}
                    <div className="absolute inset-x-0 top-1/4 border-t border-dashed border-zinc-900 pointer-events-none" />
                    <div className="absolute inset-x-0 top-2/4 border-t border-dashed border-zinc-900 pointer-events-none" />
                    <div className="absolute inset-x-0 top-3/4 border-t border-dashed border-zinc-900 pointer-events-none" />

                    {urgentProducts.map((p: any) => {
                      const heightPct = Math.max(
                        8,
                        Math.round(((p.estimated_revenue_at_risk || 0) / maxRisk) * 100)
                      );
                      return (
                        <div
                          key={p.id}
                          className="flex-1 flex flex-col items-center justify-end h-full z-10 group"
                          title={`${p.name}: ${formatMoney(p.estimated_revenue_at_risk)}`}
                        >
                          <div className="text-[10px] font-mono text-zinc-400 mb-1 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                            {formatMoney(p.estimated_revenue_at_risk)}
                          </div>
                          <div className="w-full max-w-[44px] flex items-end gap-1 h-full">
                            <div
                              className="flex-1 bg-zinc-200 rounded-t-[2px] transition-all"
                              style={{ height: `${heightPct}%` }}
                            />
                            <div
                              className="flex-1 bg-zinc-700 rounded-t-[2px] transition-all"
                              style={{ height: `${Math.max(6, Math.round(heightPct * 0.65))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-4 px-2 pt-2">
                    {urgentProducts.map((p: any) => (
                      <div
                        key={p.id}
                        className="flex-1 text-center text-[10px] font-mono text-zinc-500 truncate"
                      >
                        {p.sku}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Chart 2: Horizontal Monochrome Bar Chart — Inventory Runway */}
            <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
              <div className="text-xs font-semibold text-white mb-4">
                Inventory Runway Distribution (Days)
              </div>
              {urgentProducts.length === 0 ? (
                <div className="h-48 rounded-md border border-dashed border-zinc-800 flex flex-col items-center justify-center text-center px-6">
                  <div className="text-xs font-medium text-zinc-300">No runway data recorded</div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    Import products to monitor stockout runway per SKU.
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {urgentProducts.map((p: any) => {
                    const widthPct = Math.min(
                      100,
                      Math.max(6, Math.round(((p.days_left || 0) / maxRunway) * 100))
                    );
                    return (
                      <div key={p.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-3 font-mono text-[11px] text-zinc-400 truncate">
                          {p.sku}
                        </div>
                        <div className="col-span-7 h-5 bg-zinc-950 border border-zinc-900 rounded-[2px] overflow-hidden relative">
                          <div
                            className="h-full bg-zinc-300 transition-all"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <div className="col-span-2 text-right font-mono text-[11px] text-zinc-300 tabular-nums">
                          {p.days_left}d
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Split: Breakdown Table + System Status (Exact Keldan Central pattern) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left: Active Alerts & Exposed SKU Breakdown */}
            <div className="xl:col-span-7 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-white">Active Disruption Alerts</h2>
                <Link href="/radar" className="text-[11px] text-zinc-400 hover:text-white">
                  Full radar →
                </Link>
              </div>
              <div className="divide-y divide-zinc-900">
                {(data.top_alerts || []).length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500">No active alerts in current scope.</div>
                ) : (
                  data.top_alerts.map((a: any) => (
                    <div
                      key={a.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-950 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">{a.title}</div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">
                          {categoryLabel(a.category)} · {a.region}
                          {a.port_name ? ` · ${a.port_name}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                          {a.severity}/10
                        </span>
                        <button
                          onClick={() => router.push(`/simulator?alertId=${a.id}`)}
                          className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-200 font-medium"
                        >
                          Simulate
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right: System Status Panel (Exact Keldan Central style) */}
            <div className="xl:col-span-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-white">System Status</h2>
                <Link href="/store" className="text-[11px] text-zinc-400 hover:text-white">
                  Configure →
                </Link>
              </div>
              <div className="divide-y divide-zinc-900 text-xs">
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-zinc-200">PostgreSQL Database</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      Tenant-isolated operational store
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
                    Operational
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-zinc-200">XGBoost Delay Engine</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
                      R²{" "}
                      {data.ml_metrics?.delay_xgb_r2
                        ? `${(data.ml_metrics.delay_xgb_r2 * 100).toFixed(1)}%`
                        : "—"}{" "}
                      · MAE{" "}
                      {data.ml_metrics?.delay_xgb_mae_days
                        ? `±${data.ml_metrics.delay_xgb_mae_days}d`
                        : "—"}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
                    Operational
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-zinc-200">NLP Disruption Classifier</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
                      Accuracy{" "}
                      {data.ml_metrics?.nlp_category_accuracy
                        ? `${Math.round(data.ml_metrics.nlp_category_accuracy * 100)}%`
                        : "—"}{" "}
                      · Open-Meteo + RSS
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
                    Operational
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Operations Copilot (Hybrid XGBoost + Cloudflare Workers AI SLM) */}
          <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                <h2 className="text-xs font-semibold text-white">Operations Copilot</h2>
                <span className="text-[10px] font-mono text-zinc-500">
                  XGBoost + SLM (Grounded in live telemetry)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  "Which SKU needs urgent action?",
                  "Summarize my biggest disruption risk",
                  "How do I protect margins this week?",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={copilotLoading}
                    onClick={() => askCopilot(preset)}
                    className="px-2.5 py-1 rounded bg-black border border-zinc-800 hover:border-zinc-600 text-[11px] text-zinc-400 hover:text-white transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askCopilot();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={copilotQuery}
                onChange={(e) => setCopilotQuery(e.target.value)}
                placeholder="Ask a question about your exposed SKUs, alerts, or recovery priorities..."
                className="flex-1 px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500"
              />
              <button
                type="submit"
                disabled={copilotLoading || !copilotQuery.trim()}
                className="px-3.5 py-2 rounded-md bg-white hover:bg-zinc-200 disabled:bg-zinc-900 disabled:text-zinc-600 disabled:border disabled:border-zinc-800 text-black font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Send className="w-3 h-3" />
                {copilotLoading ? "Analyzing..." : "Ask"}
              </button>
            </form>

            {copilotReply && (
              <div className="p-4 rounded-md bg-black border border-zinc-900 space-y-2">
                <div className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {copilotReply.answer}
                </div>
                <div className="text-[10px] font-mono text-zinc-600">
                  Engine: {copilotReply.engine}
                </div>
              </div>
            )}
          </section>

          {/* Embedded Geographic World Map + Dependency Topology */}
          <SupplyChainVisuals refreshKey={refreshKey} />
        </div>
      )}
    </AppShell>
  );
}
