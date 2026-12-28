"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Download, Mail, Play, X } from "lucide-react";
import AppShell, { pushToast } from "@/components/AppShell";
import { apiFetch, formatMoney } from "@/lib/api";

const PRESET_SCENARIOS = [
  { label: "Port Congestion (8.5)", category: "port_congestion", severity: 8.5, demand: 1.0, extra: 0 },
  { label: "Peak 2x Demand", category: "port_congestion", severity: 6.5, demand: 2.0, extra: 0 },
  { label: "Severe Storm / Monsoon", category: "weather", severity: 8.0, demand: 1.0, extra: 2 },
  { label: "Factory Outage", category: "supplier_failure", severity: 9.0, demand: 1.0, extra: 4 },
];

function SimulatorContent() {
  const searchParams = useSearchParams();
  const alertIdParam = searchParams.get("alertId");

  const [category, setCategory] = useState("port_congestion");
  const [region, setRegion] = useState("All");
  const [locationOptions, setLocationOptions] = useState<{ value: string; label: string }[]>([]);
  const [severity, setSeverity] = useState(8.0);
  const [demandMultiplier, setDemandMultiplier] = useState(1.0);
  const [extraDelay, setExtraDelay] = useState(0);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedPlaybooks, setSavedPlaybooks] = useState<any[]>([]);
  const [draftingStrategy, setDraftingStrategy] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<{ subject: string; body: string; engine: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const loadPlaybooks = async () => {
    try {
      const [pbs, sups, me] = await Promise.all([
        apiFetch("/api/playbooks"),
        apiFetch("/api/store/suppliers"),
        apiFetch("/api/auth/me"),
      ]);
      setSavedPlaybooks(pbs);

      const isCountry = me?.operation_scope === "country" && me?.operation_country;
      const filteredSups = isCountry
        ? sups.filter((s: any) =>
            (s.country || "").toLowerCase().includes(me.operation_country.toLowerCase())
          )
        : sups;

      const opts: { value: string; label: string }[] = [
        {
          value: isCountry ? me.operation_country : "All",
          label: isCountry ? `All ${me.operation_country} Hubs` : "All Regions",
        },
      ];
      const seen = new Set<string>([(isCountry ? me.operation_country : "All").toLowerCase()]);
      for (const s of filteredSups) {
        if (s.city && !seen.has(s.city.toLowerCase())) {
          seen.add(s.city.toLowerCase());
          opts.push({ value: s.city, label: `${s.city} (${s.country})` });
        }
        if (s.port_name && !seen.has(s.port_name.toLowerCase())) {
          seen.add(s.port_name.toLowerCase());
          opts.push({ value: s.port_name, label: s.port_name });
        }
        if (!isCountry && s.country && !seen.has(s.country.toLowerCase())) {
          seen.add(s.country.toLowerCase());
          opts.push({ value: s.country, label: s.country });
        }
      }
      setLocationOptions(opts);
      if (filteredSups.length > 0) {
        setRegion(filteredSups[0].city);
      } else if (isCountry) {
        setRegion(me.operation_country);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadPlaybooks();
    const onScopeChange = () => loadPlaybooks();
    window.addEventListener("resilience-scope-changed", onScopeChange);
    return () => window.removeEventListener("resilience-scope-changed", onScopeChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (alertIdParam) {
      runScenario({ alert_id: Number(alertIdParam), trigger_type: "live_alert" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertIdParam]);

  const runScenario = async (overridePayload?: any) => {
    setRunning(true);
    setApprovedIds({});
    try {
      const payload = overridePayload || {
        trigger_type: "what_if",
        disruption_category: category,
        affected_region: region,
        severity: Number(severity),
        demand_multiplier: Number(demandMultiplier),
        extra_manual_delay_days: Number(extraDelay),
      };
      const res = await apiFetch("/api/simulations/run", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setResult(res);
    } catch (err: any) {
      pushToast(err.message || "Simulation failed.", "error");
    } finally {
      setRunning(false);
    }
  };

  const applyPreset = (p: (typeof PRESET_SCENARIOS)[number]) => {
    setCategory(p.category);
    setSeverity(p.severity);
    setDemandMultiplier(p.demand);
    setExtraDelay(p.extra);
    runScenario({
      trigger_type: "what_if",
      disruption_category: p.category,
      affected_region: region,
      severity: p.severity,
      demand_multiplier: p.demand,
      extra_manual_delay_days: p.extra,
    });
  };

  const handleApprove = async (pb: any) => {
    try {
      await apiFetch("/api/playbooks/approve", {
        method: "POST",
        body: JSON.stringify({
          simulation_id: result?.id,
          playbook_title: pb.title,
          strategy_type: pb.strategy_type,
          extra_cost: pb.extra_cost,
          days_saved: pb.days_saved,
          profit_protected: pb.profit_protected,
          action_steps: pb.action_steps,
        }),
      });
      setApprovedIds((prev) => ({ ...prev, [pb.strategy_type]: true }));
      pushToast(`Approved: ${pb.title}`, "success");
      await loadPlaybooks();
    } catch (err: any) {
      pushToast(err.message || "Could not approve plan.", "error");
    }
  };

  const buildBriefMarkdown = (pb: any) => {
    return [
      `# Recovery Brief: ${pb.title}`,
      `- **Scenario:** ${result?.name || "Supply Chain Disruption"}`,
      `- **Mitigation Cost:** ${formatMoney(pb.extra_cost)}`,
      `- **Days Saved:** ${pb.days_saved} days`,
      `- **Profit Protected:** ${formatMoney(pb.profit_protected)}`,
      ``,
      `## Action Checklist`,
      ...pb.action_steps.map((s: string, i: number) => `${i + 1}. [ ] ${s}`),
      ``,
      `## Exposed SKUs`,
      ...(result?.details?.affected_skus || []).map(
        (sku: any) =>
          `- **${sku.sku}** (${sku.name}): ${sku.days_of_stock_left}d runway, stockout ${sku.stockout_date}, ${formatMoney(
            sku.revenue_at_risk
          )} exposed`
      ),
    ].join("\n");
  };

  const copyBrief = async (pb: any) => {
    try {
      await navigator.clipboard.writeText(buildBriefMarkdown(pb));
      setCopiedId(pb.strategy_type);
      pushToast("Recovery brief copied to clipboard.", "info");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      pushToast("Could not copy to clipboard.", "error");
    }
  };

  const downloadBrief = (pb: any) => {
    const blob = new Blob([buildBriefMarkdown(pb)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recovery-brief-${pb.strategy_type}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDraftEmail = async (pb: any) => {
    if (!result?.id) return;
    setDraftingStrategy(pb.strategy_type);
    setCopiedEmail(false);
    try {
      const res = await apiFetch<{ subject: string; body: string; engine: string }>(
        "/api/ai/draft-email",
        {
          method: "POST",
          body: JSON.stringify({
            simulation_id: result.id,
            strategy_type: pb.strategy_type,
          }),
        }
      );
      setEmailDraft(res);
    } catch (err: any) {
      pushToast(err.message || "Could not generate supplier email.", "error");
    } finally {
      setDraftingStrategy(null);
    }
  };

  const copyEmailDraft = async () => {
    if (!emailDraft) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${emailDraft.subject}\n\n${emailDraft.body}`);
      setCopiedEmail(true);
      pushToast("Supplier email copied to clipboard.", "success");
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      pushToast("Could not copy email.", "error");
    }
  };

  return (
    <AppShell
      title="What-If Simulator"
      subtitle="Forecast delay days, SHAP drivers, SKU stockout dates, and margin-ranked recovery plans."
    >
      <div className="space-y-5">
        {/* Controls Panel */}
        <section className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-white">Scenario Parameters</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_SCENARIOS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  disabled={running}
                  className="px-2.5 py-1 rounded bg-black border border-zinc-800 hover:border-zinc-600 text-[11px] text-zinc-400 hover:text-white transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 items-end">
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1.5">Disruption Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500"
              >
                <option value="port_congestion">Port Congestion</option>
                <option value="weather">Extreme Weather</option>
                <option value="tariff_geopolitics">Tariff / Trade</option>
                <option value="labor_strike">Labor Strike</option>
                <option value="supplier_failure">Factory Shutdown</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 mb-1.5">Region / Hub</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500"
              >
                {locationOptions.length === 0 ? (
                  <option value="All">All Regions</option>
                ) : (
                  locationOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 mb-2">
                Severity <span className="font-mono text-white ml-1 tabular-nums">{severity}/10</span>
              </label>
              <input
                type="range"
                min={2}
                max={10}
                step={0.5}
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 mb-2">
                Demand <span className="font-mono text-white ml-1 tabular-nums">{demandMultiplier}x</span>
              </label>
              <input
                type="range"
                min={0.8}
                max={2.5}
                step={0.1}
                value={demandMultiplier}
                onChange={(e) => setDemandMultiplier(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-500 mb-1.5">Manual Delay (Days)</label>
              <input
                type="number"
                min={0}
                max={40}
                value={extraDelay}
                onChange={(e) => setExtraDelay(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white font-mono focus:outline-none focus:border-zinc-500 tabular-nums"
              />
            </div>

            <button
              onClick={() => runScenario()}
              disabled={running}
              className="px-4 py-2 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {running ? "Running..." : "Run Simulation"}
            </button>
          </div>
        </section>

        {/* Empty State */}
        {!result && !running && (
          <div className="p-14 rounded-lg bg-[#0A0A0A] border border-dashed border-zinc-800 text-center">
            <p className="text-xs font-medium text-zinc-300">No simulation executed yet</p>
            <p className="text-[11px] text-zinc-500 mt-1">
              Choose a preset above or run custom parameters to calculate stockout impact and recovery options.
            </p>
          </div>
        )}

        {/* Simulation Output */}
        {result && (
          <div className="space-y-5">
            {/* KPI Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                  Predicted Delay
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-2 tabular-nums">
                  +{result.predicted_delay_days}d
                </div>
              </div>
              <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                  Revenue Exposed
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-2 tabular-nums">
                  {formatMoney(result.total_revenue_at_risk)}
                </div>
              </div>
              <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                  Profit Exposed
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-2 tabular-nums">
                  {formatMoney(result.total_profit_at_risk)}
                </div>
              </div>
              <div className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                  Affected SKUs
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-2 tabular-nums">
                  {result.affected_skus_count}
                </div>
              </div>
            </div>

            {/* SHAP Delay Drivers */}
            {result.details?.ai_explanations?.length > 0 && (
              <section className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90">
                <div className="text-xs font-semibold text-white mb-4">
                  Delay Attribution (SHAP Feature Impact)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {result.details.ai_explanations.map((exp: any, i: number) => (
                    <div key={i} className="p-3.5 rounded-md bg-black border border-zinc-900">
                      <div className="text-sm font-mono font-semibold text-white tabular-nums">
                        {exp.impact_days > 0 ? `+${exp.impact_days}` : exp.impact_days} days
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-1">{exp.label}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Ranked Recovery Plans */}
            <section className="space-y-3">
              <div className="text-xs font-semibold text-white">
                Recovery Plans (Ranked by Net Margin Protected)
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(result.details?.playbooks || []).map((pb: any) => {
                  const isApproved = approvedIds[pb.strategy_type];
                  const maxVal = Math.max(pb.profit_protected, pb.extra_cost, 1);
                  const profitPct = Math.round((pb.profit_protected / maxVal) * 100);
                  const costPct = Math.round((pb.extra_cost / maxVal) * 100);

                  return (
                    <div
                      key={pb.strategy_type}
                      className={`p-5 rounded-lg border flex flex-col justify-between ${
                        pb.recommended
                          ? "bg-[#0D0D0F] border-zinc-700"
                          : "bg-[#0A0A0A] border-zinc-800/90"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-zinc-500">OPTION 0{pb.rank}</span>
                          {pb.recommended && (
                            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-200">
                              RECOMMENDED
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-white mt-2">{pb.title}</h3>
                        <p className="text-xs text-zinc-500 mt-1">{pb.tagline}</p>

                        {/* Monochrome Comparison Bars */}
                        <div className="my-4 space-y-2.5 text-xs font-mono tabular-nums">
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-zinc-400">Profit Protected</span>
                              <span className="text-white">{formatMoney(pb.profit_protected)}</span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-zinc-900 overflow-hidden">
                              <div className="h-full bg-zinc-200" style={{ width: `${profitPct}%` }} />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between mb-1">
                              <span className="text-zinc-500">Mitigation Cost · Saves {pb.days_saved}d</span>
                              <span className="text-zinc-300">{formatMoney(pb.extra_cost)}</span>
                            </div>
                            <div className="h-1.5 rounded-[2px] bg-zinc-900 overflow-hidden">
                              <div className="h-full bg-zinc-600" style={{ width: `${costPct}%` }} />
                            </div>
                          </div>
                        </div>

                        <ol className="space-y-1.5 text-xs text-zinc-300 mb-5 list-decimal list-inside">
                          {pb.action_steps.map((step: string, idx: number) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-zinc-900">
                        <button
                          onClick={() => handleApprove(pb)}
                          disabled={isApproved}
                          className={`flex-1 py-2 rounded-md font-semibold text-xs transition-colors ${
                            isApproved
                              ? "bg-emerald-950/60 text-emerald-400 border border-emerald-800/60"
                              : pb.recommended
                              ? "bg-white hover:bg-zinc-200 text-black"
                              : "bg-black border border-zinc-800 hover:border-zinc-600 text-zinc-200"
                          }`}
                        >
                          {isApproved ? "Approved" : "Approve Plan"}
                        </button>
                        <button
                          onClick={() => handleDraftEmail(pb)}
                          disabled={draftingStrategy === pb.strategy_type}
                          title="Draft supplier email using Hybrid XGBoost + SLM"
                          className="px-3 py-2 rounded-md bg-black border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white text-xs inline-flex items-center gap-1.5"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {draftingStrategy === pb.strategy_type ? "Drafting..." : "Draft Email"}
                        </button>
                        <button
                          onClick={() => copyBrief(pb)}
                          title="Copy Markdown brief"
                          className="px-3 py-2 rounded-md bg-black border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white text-xs inline-flex items-center gap-1"
                        >
                          {copiedId === pb.strategy_type ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copy
                        </button>
                        <button
                          onClick={() => downloadBrief(pb)}
                          title="Download Markdown brief"
                          className="px-2.5 py-2 rounded-md bg-black border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white text-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* SKU Stockout Table */}
            <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800/90">
                <h2 className="text-xs font-semibold text-white">SKU Stockout Forecast</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black text-zinc-500 font-mono uppercase border-b border-zinc-900">
                    <tr>
                      <th className="px-5 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Supplier / Hub</th>
                      <th className="px-4 py-2.5">Runway</th>
                      <th className="px-4 py-2.5">Stockout Date</th>
                      <th className="px-4 py-2.5">Lost Units</th>
                      <th className="px-5 py-2.5 text-right">Revenue Exposed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900 tabular-nums">
                    {(result.details?.affected_skus || []).map((s: any) => (
                      <tr key={s.product_id} className="hover:bg-zinc-950">
                        <td className="px-5 py-3">
                          <div className="font-medium text-white">{s.name}</div>
                          <div className="text-zinc-500 font-mono">{s.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-zinc-300">
                          <div>{s.supplier_name}</div>
                          <div className="text-zinc-500">{s.port_name}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-200">
                          {s.days_of_stock_left}d ({s.current_stock})
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{s.stockout_date}</td>
                        <td className="px-4 py-3 font-mono text-zinc-200">{s.lost_units}</td>
                        <td className="px-5 py-3 font-mono font-semibold text-white text-right">
                          {formatMoney(s.revenue_at_risk)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* Approved Plans History */}
        {savedPlaybooks.length > 0 && (
          <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-800/90">
              <h2 className="text-xs font-semibold text-white">
                Approved Plans ({savedPlaybooks.length})
              </h2>
            </div>
            <div className="divide-y divide-zinc-900">
              {savedPlaybooks.map((pb) => (
                <div key={pb.id} className="px-5 py-3 flex items-center justify-between text-xs gap-4">
                  <div>
                    <div className="font-medium text-zinc-200">{pb.playbook_title}</div>
                    <div className="text-zinc-500 mt-0.5 tabular-nums">
                      Cost {formatMoney(pb.extra_cost)} · Saved {pb.days_saved}d
                    </div>
                  </div>
                  <div className="font-mono font-medium text-emerald-400 tabular-nums shrink-0">
                    +{formatMoney(pb.profit_protected)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Supplier Email Draft Modal (Hybrid XGBoost + Cloudflare Workers AI SLM) */}
      {emailDraft && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-lg bg-[#0A0A0A] border border-zinc-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-zinc-800/90 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Supplier Action Email Draft</h3>
                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                  Grounded in XGBoost numbers · {emailDraft.engine}
                </div>
              </div>
              <button
                onClick={() => setEmailDraft(null)}
                className="p-1 text-zinc-500 hover:text-white"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">Subject</div>
                <div className="px-3 py-2 rounded-md bg-black border border-zinc-900 text-xs text-white font-medium">
                  {emailDraft.subject}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">Message Body</div>
                <pre className="p-3.5 rounded-md bg-black border border-zinc-900 text-xs text-zinc-200 whitespace-pre-wrap font-sans leading-relaxed max-h-72 overflow-y-auto">
                  {emailDraft.body}
                </pre>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-900 flex items-center justify-end gap-2">
              <button
                onClick={() => setEmailDraft(null)}
                className="px-3.5 py-2 rounded-md bg-black border border-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                Close
              </button>
              <button
                onClick={copyEmailDraft}
                className="px-4 py-2 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs inline-flex items-center gap-1.5"
              >
                {copiedEmail ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedEmail ? "Copied" : "Copy Email"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function SimulatorPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="What-If Simulator">
          <div className="text-xs font-mono text-zinc-500">Loading simulator...</div>
        </AppShell>
      }
    >
      <SimulatorContent />
    </Suspense>
  );
}
