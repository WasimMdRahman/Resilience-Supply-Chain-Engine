"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { apiFetch, getToken, setAuth } from "@/lib/api";

export default function LandingPage() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSignedIn(Boolean(getToken()));
  }, []);

  const handleDemo = async () => {
    setError("");
    setDemoLoading(true);
    setSlowHint(false);
    const timer = setTimeout(() => setSlowHint(true), 4000);
    try {
      const data = await apiFetch("/api/auth/demo-login", { method: "POST" });
      setAuth(data.access_token, data.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Could not start demo workspace.");
    } finally {
      clearTimeout(timer);
      setDemoLoading(false);
      setSlowHint(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-200 selection:bg-zinc-700 selection:text-white">
      {/* Full-Width Monochrome Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-black/90 backdrop-blur-md">
        <div className="w-full px-6 lg:px-12 h-14 flex items-center justify-between">
          <Link href="/" className="text-xs font-semibold tracking-[0.1em] uppercase text-white">
            RESILIENCE OS
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-zinc-400">
            <a href="#workflow" className="hover:text-white transition-colors">
              Workflow
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors">
              Capabilities
            </a>
            <a href="#use-cases" className="hover:text-white transition-colors">
              Use Cases
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {signedIn ? (
              <Link
                href="/dashboard"
                className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs transition-colors"
              >
                Open Console
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-xs font-medium text-zinc-400 hover:text-white px-2.5 py-1.5 transition-colors"
                >
                  Sign In
                </Link>
                <button
                  onClick={handleDemo}
                  disabled={demoLoading}
                  className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs transition-colors"
                >
                  {demoLoading ? "Starting..." : "Live Demo"}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6">
        {/* Hero */}
        <section className="pt-24 pb-20 border-b border-zinc-900">
          <div className="max-w-3xl">
            <div className="text-[11px] font-mono text-zinc-500 tracking-[0.12em] uppercase mb-5">
              Supply Chain Operations Console
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold text-white tracking-[-0.03em] leading-[1.06] md:whitespace-nowrap">
              Stop stockouts before they hit.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl">
              Connect Shopify, Google Sheets, or CSV. Map factories and shipping hubs, forecast
              delays with XGBoost and SHAP, and rank recovery plans by net margin protected.
            </p>

            {error && <p className="mt-4 text-xs text-red-400 font-mono">{error}</p>}
            {slowHint && (
              <p className="mt-4 text-xs text-zinc-400 font-mono">
                Waking cloud server (first request after idle takes ~30s)...
              </p>
            )}

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <button
                onClick={handleDemo}
                disabled={demoLoading}
                className="px-5 py-2.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-sm transition-colors inline-flex items-center gap-2"
              >
                {demoLoading ? "Launching..." : "Launch Demo Console"}
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                href="/login?mode=register"
                className="px-5 py-2.5 rounded-md bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-200 hover:text-white font-medium text-sm transition-colors"
              >
                Create Account
              </Link>
            </div>
          </div>

          {/* Monochrome Architectural Spec Row */}
          <div className="mt-16 pt-8 border-t border-zinc-900 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-600">
                Data Ingestion
              </div>
              <div className="text-sm font-medium text-zinc-200 mt-1.5">
                Shopify, Google Sheets, CSV
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-600">
                External Telemetry
              </div>
              <div className="text-sm font-medium text-zinc-200 mt-1.5">
                Open-Meteo &amp; Trade RSS
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-600">
                Delay Engine
              </div>
              <div className="text-sm font-medium text-zinc-200 mt-1.5">
                XGBoost + SHAP Attribution
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-600">
                Operating Scope
              </div>
              <div className="text-sm font-medium text-zinc-200 mt-1.5">
                Global &amp; Country-Wide
              </div>
            </div>
          </div>
        </section>

        {/* Problem Statement */}
        <section className="py-20 border-b border-zinc-900">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-10">
            The Problem
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            <div>
              <div className="text-xs font-mono text-zinc-600 mb-3">01</div>
              <h2 className="text-base font-medium text-white">Late disruption detection</h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                Port congestion, storms, and factory halts usually surface only after warehouse
                stock is days from zero.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono text-zinc-600 mb-3">02</div>
              <h2 className="text-base font-medium text-white">Missing SKU blast radius</h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                Headlines never tell you which products will stock out, on what date, or how much
                gross margin is exposed.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono text-zinc-600 mb-3">03</div>
              <h2 className="text-base font-medium text-white">Manual spreadsheet triage</h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                Weighing air freight, backup suppliers, and price adjustments by hand takes days
                when decisions need minutes.
              </p>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="py-20 border-b border-zinc-900">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            Workflow
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-12">
            From inventory sync to an approved recovery plan.
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            {[
              {
                step: "01",
                title: "Connect Inventory",
                desc: "Sync Shopify with a read-only token, link a Google Sheet, or upload a CSV.",
              },
              {
                step: "02",
                title: "Inspect Topology",
                desc: "View factories, ports, and warehouses on a geographic map and dependency graph.",
              },
              {
                step: "03",
                title: "Simulate Delays",
                desc: "Scan live weather and trade news or run custom What-If stress tests per region.",
              },
              {
                step: "04",
                title: "Execute Plan",
                desc: "Compare recovery strategies by cost and margin saved, then export the brief.",
              },
            ].map((item) => (
              <div key={item.step} className="pt-5 border-t border-zinc-900">
                <div className="text-xs font-mono text-zinc-600 mb-3">{item.step}</div>
                <h3 className="text-sm font-medium text-white">{item.title}</h3>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="py-20 border-b border-zinc-900">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-12">
            Engineered for operational clarity.
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16">
            {[
              [
                "Geographic Map & Dependency Graph",
                "Color-coded locations for factories, backup plants, ports, warehouses, and alerts alongside single-port concentration checks.",
              ],
              [
                "Global & Country-Wide Modes",
                "Switch between international ocean imports and domestic country-wide networks (India, US, UK, Germany, and more).",
              ],
              [
                "Deterministic ML Delay Forecasting",
                "In-house NLP disruption classifier and XGBoost delay model with additive SHAP feature attributions.",
              ],
              [
                "What-If Stockout Simulator",
                "Model port congestion, severe weather, tariffs, strikes, or peak-season demand multipliers per SKU.",
              ],
              [
                "Margin-Ranked Recovery Playbooks",
                "Compare express air bridge, backup factory split, hybrid routing, and zero-cost demand control side by side.",
              ],
              [
                "Read-Only Store Integrations",
                "Pull live inventory and 30-day order velocity from Shopify or Google Sheets with zero customer PII collected.",
              ],
            ].map(([title, desc]) => (
              <div key={title} className="py-6 border-t border-zinc-900">
                <h3 className="text-sm font-medium text-white">{title}</h3>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Use Cases */}
        <section id="use-cases" className="py-20 border-b border-zinc-900">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            Use Cases
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-10">
            Built for lean supply chain teams.
          </h2>

          <div className="divide-y divide-zinc-900 border-t border-b border-zinc-900">
            {[
              {
                tag: "OVERSEAS D2C",
                title: "Shopify & Amazon FBA Importers",
                desc: "Brands sourcing from China, Vietnam, or India into US and EU 3PL hubs where a single port delay stalls top SKUs.",
              },
              {
                tag: "COUNTRY-WIDE",
                title: "Domestic Multi-City Networks",
                desc: "Operations manufacturing in Chennai, Tiruppur, or Surat shipping to Mumbai, Bengaluru, and Delhi warehouses.",
              },
              {
                tag: "WHOLESALE",
                title: "Distributors Replacing Spreadsheets",
                desc: "Teams syncing Google Sheets to track single-vendor exposure and evaluate backup factories ahead of disruptions.",
              },
            ].map((u) => (
              <div
                key={u.tag}
                className="py-7 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline"
              >
                <div className="md:col-span-3 text-xs font-mono text-zinc-500">{u.tag}</div>
                <div className="md:col-span-4 text-sm font-medium text-white">{u.title}</div>
                <div className="md:col-span-5 text-sm text-zinc-400 leading-relaxed">{u.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-20 border-b border-zinc-900">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            Pricing
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-12">
            Transparent plans as your catalog grows.
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 border border-zinc-800 rounded-lg overflow-hidden divide-y md:divide-y-0 md:divide-x divide-zinc-800">
            {[
              {
                name: "Starter",
                price: "$0",
                period: "/mo",
                cta: "Start Free",
                highlight: false,
                features: [
                  "Demo workspace + up to 10 SKUs",
                  "CSV import & geographic map",
                  "What-If stockout simulator",
                  "Global & Country-Wide modes",
                ],
              },
              {
                name: "Pro",
                price: "$49",
                period: "/mo",
                cta: "Get Started",
                highlight: true,
                features: [
                  "Unlimited SKUs & suppliers",
                  "Shopify & Google Sheets sync",
                  "Live weather & trade news radar",
                  "Ranked playbooks & action briefs",
                ],
              },
              {
                name: "Scale",
                price: "$149",
                period: "/mo",
                cta: "Contact Sales",
                highlight: false,
                features: [
                  "Multi-warehouse hub networks",
                  "Scheduled background alerts",
                  "Custom supplier risk weights",
                  "Dedicated onboarding support",
                ],
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`p-8 flex flex-col justify-between ${
                  tier.highlight ? "bg-[#0D0D0F]" : "bg-[#050505]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">{tier.name}</span>
                    {tier.highlight && (
                      <span className="text-[10px] font-mono text-zinc-300 uppercase tracking-wider px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
                        Recommended
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-mono font-semibold text-white tabular-nums">
                      {tier.price}
                    </span>
                    <span className="text-xs font-mono text-zinc-500">{tier.period}</span>
                  </div>

                  <ul className="mt-7 space-y-3 text-sm text-zinc-300">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/login?mode=register"
                  className={`mt-8 w-full py-2.5 rounded-md text-center text-xs font-semibold transition-colors ${
                    tier.highlight
                      ? "bg-white hover:bg-zinc-200 text-black"
                      : "bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-200"
                  }`}
                >
                  {tier.cta}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-20 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">
              Stress-test your supply chain today.
            </h2>
            <p className="text-sm text-zinc-400 mt-1.5">
              No credit card required. Zero customer personal data collected.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={handleDemo}
              disabled={demoLoading}
              className="px-5 py-2.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-sm transition-colors"
            >
              {demoLoading ? "Starting..." : "Launch Demo"}
            </button>
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-md bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-200 text-sm font-medium transition-colors"
            >
              Sign In
            </Link>
          </div>
        </section>
      </main>

      {/* Full-Width Monochrome Footer */}
      <footer className="border-t border-zinc-900">
        <div className="w-full px-6 lg:px-12 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span className="font-semibold tracking-[0.08em] uppercase text-zinc-400">
            RESILIENCE OS
          </span>
          <div className="font-mono text-[11px]">
            Supply Chain Resilience &amp; Stockout Forecasting
          </div>
        </div>
      </footer>
    </div>
  );
}
