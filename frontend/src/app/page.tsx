"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, Check } from "lucide-react";
import MonochromeGlobe from "@/components/MonochromeGlobe";
import { apiFetch, getToken, setAuth } from "@/lib/api";

const WORKFLOW_STEPS = [
  {
    step: "01",
    tag: "INGESTION",
    title: "Connect Your Store & Suppliers",
    desc: "Sync live inventory and 30-day sales velocity from Shopify using a read-only Admin API token, link a shared Google Sheet, or import a CSV. Zero customer personal data is ever collected.",
    points: [
      "Read-only Shopify product & inventory sync",
      "1-click Google Sheets live CSV import",
      "Global & India Domestic CSV templates included",
    ],
  },
  {
    step: "02",
    tag: "TOPOLOGY",
    title: "Map Your Live Supply Chain Network",
    desc: "Automatically plot every factory, backup plant, shipping port, and warehouse on a monochrome geographic map and multi-tier dependency graph. Surface single-port bottlenecks before disruptions occur.",
    points: [
      "Interactive geographic map with color-coded nodes",
      "Directed dependency graph from factory to SKU",
      "Automatic single-point-of-failure revenue warnings",
    ],
  },
  {
    step: "03",
    tag: "INTELLIGENCE",
    title: "Monitor Threats & Simulate Delays",
    desc: "Scan live 3-day Open-Meteo weather forecasts and global logistics news feeds matched strictly to your active hubs. Run What-If stress tests powered by XGBoost delay forecasting and SHAP attribution.",
    points: [
      "Country-Wide & Global operational scope filtering",
      "Per-SKU stockout dates and exact revenue exposure",
      "Additive SHAP breakdown explaining every delay day",
    ],
  },
  {
    step: "04",
    tag: "EXECUTION",
    title: "Approve Margin-Ranked Recovery Plans",
    desc: "Stop guessing in spreadsheets. Compare express air bridge stock, backup factory splits, hybrid routing, and zero-cost demand control side by side ranked by net profit protected.",
    points: [
      "Cost vs. profit protected visual comparison",
      "1-click approval logged to workspace history",
      "Copyable & downloadable Markdown action brief",
    ],
  },
];

export default function LandingPage() {
  const router = useRouter();
  const heroRef = useRef<HTMLElement | null>(null);
  const nextSectionRef = useRef<HTMLElement | null>(null);
  const scrollLockRef = useRef(false);

  const [signedIn, setSignedIn] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSignedIn(Boolean(getToken()));
  }, []);

  // One-scroll smooth transition ONLY for the Welcome section
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const handleWheel = (e: WheelEvent) => {
      if (scrollLockRef.current) {
        e.preventDefault();
        return;
      }
      if (e.deltaY > 18 && window.scrollY < 40 && nextSectionRef.current) {
        e.preventDefault();
        scrollLockRef.current = true;
        nextSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        setTimeout(() => {
          scrollLockRef.current = false;
        }, 850);
      }
    };

    heroEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => heroEl.removeEventListener("wheel", handleWheel);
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
        <div className="w-full px-6 md:px-16 xl:px-[200px] h-14 flex items-center justify-between">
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

      {/* Full-Screen Welcome Section (200px side margins, 150px top padding, 100px bottom padding) */}
      <section
        ref={heroRef}
        className="relative w-full min-h-[calc(100vh-56px)] px-6 md:px-16 xl:px-[200px] pt-[150px] pb-[100px] border-b border-zinc-900 flex flex-col justify-between"
      >
        <div className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left Column: Oversized RESILIENCE OS at top, Heading/Subtext/CTAs anchored at bottom */}
          <div className="lg:col-span-6 flex flex-col justify-between">
            {/* Top: Oversized RESILIENCE OS Display Brand (larger than welcome heading) */}
            <div>
              <div className="inline-flex items-center gap-3.5">
                <span className="w-3.5 h-3.5 rotate-45 border border-white/80 bg-white/10 shrink-0" />
                <div className="text-5xl sm:text-6xl xl:text-[74px] font-bold tracking-[0.04em] uppercase leading-none bg-gradient-to-b from-white via-zinc-100 to-zinc-500 bg-clip-text text-transparent">
                  RESILIENCE OS
                </div>
              </div>
              <div className="mt-4 h-px w-28 bg-zinc-800" />
            </div>

            {/* Bottom: Welcome Heading, Subtext & Buttons */}
            <div className="mt-16 lg:mt-0">
              <h1 className="text-3xl sm:text-4xl xl:text-[46px] font-semibold text-white tracking-[-0.03em] leading-[1.08]">
                Stop stockouts before they hit.
              </h1>
              <p className="mt-4 text-base sm:text-lg text-zinc-400 leading-relaxed max-w-lg">
                Connect Shopify, Google Sheets, or CSV. Map factories and shipping hubs, forecast
                delays with XGBoost and SHAP, and rank recovery plans by net margin protected.
              </p>

              {error && <p className="mt-4 text-xs text-red-400 font-mono">{error}</p>}
              {slowHint && (
                <p className="mt-4 text-xs text-zinc-400 font-mono">
                  Waking cloud server (first request after idle takes ~30s)...
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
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
          </div>

          {/* Right: Enlarged High-Density Interactive Monochrome Globe */}
          <div className="lg:col-span-6 flex items-center justify-center lg:justify-end">
            <MonochromeGlobe />
          </div>
        </div>

        {/* Subtle Scroll Indicator pinned neatly inside the bottom margin */}
        <div className="absolute bottom-7 left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={() =>
              nextSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
            className="inline-flex items-center gap-2 text-[11px] font-mono text-zinc-500 hover:text-zinc-200 transition-colors"
          >
            <span>Scroll to explore</span>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Problem Statement (+150px top and +150px bottom padding = +300px height) */}
      <section ref={nextSectionRef} id="problem" className="w-full px-6 md:px-16 xl:px-[200px] py-[246px] border-b border-zinc-900">
        <div className="text-center mb-12">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            The Problem
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Why modern supply chains break silently.
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
          <div>
            <div className="text-xs font-mono text-zinc-600 mb-3">01</div>
            <h3 className="text-base font-medium text-white">Late disruption detection</h3>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              Port congestion, storms, and factory halts usually surface only after warehouse
              stock is days from zero.
            </p>
          </div>
          <div>
            <div className="text-xs font-mono text-zinc-600 mb-3">02</div>
            <h3 className="text-base font-medium text-white">Missing SKU blast radius</h3>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              Headlines never tell you which products will stock out, on what date, or how much
              gross margin is exposed.
            </p>
          </div>
          <div>
            <div className="text-xs font-mono text-zinc-600 mb-3">03</div>
            <h3 className="text-base font-medium text-white">Manual spreadsheet triage</h3>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              Weighing air freight, backup suppliers, and price adjustments by hand takes days
              when decisions need minutes.
            </p>
          </div>
        </div>
      </section>

      {/* Workflow — Alternating Vertical Timeline adjusted cleanly to 200px side margins */}
      <section id="workflow" className="w-full px-6 md:px-16 xl:px-[200px] py-24 border-b border-zinc-900 overflow-x-clip">
        <div className="text-center mb-16">
          <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
            Workflow
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            From inventory sync to an approved recovery plan.
          </h2>
        </div>

        <div className="relative">
          {/* Center Vertical Connecting Bar (desktop) */}
          <div className="hidden xl:block absolute left-1/2 top-0 bottom-0 w-px bg-zinc-800 -translate-x-1/2" />

          <div className="space-y-10 xl:space-y-14">
            {WORKFLOW_STEPS.map((item, idx) => {
              const isRight = idx % 2 === 0;
              return (
                <div
                  key={item.step}
                  className={`relative flex items-center ${
                    isRight ? "xl:justify-end" : "xl:justify-start"
                  }`}
                >
                  {/* Center Timeline Node + Horizontal Connector */}
                  <div className="hidden xl:flex absolute left-1/2 -translate-x-1/2 items-center justify-center z-10">
                    <div className="w-9 h-9 rounded-full bg-black border border-zinc-700 flex items-center justify-center text-[11px] font-mono text-white">
                      {item.step}
                    </div>
                  </div>
                  <div
                    className={`hidden xl:block absolute top-1/2 h-px w-6 bg-zinc-800 ${
                      isRight ? "left-[calc(50%+18px)]" : "right-[calc(50%+18px)]"
                    }`}
                  />

                  {/* Alternating Card sized proportionally to 200px side margins */}
                  <div
                    className={`w-full xl:w-[calc(50%-42px)] xl:min-h-[280px] p-7 rounded-lg bg-[#0A0A0A] border border-zinc-800 flex flex-col justify-between ${
                      isRight ? "xl:ml-auto" : "xl:mr-auto"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500">
                        <span>STEP {item.step}</span>
                        <span>{item.tag}</span>
                      </div>
                      <h3 className="text-lg font-semibold text-white tracking-tight mt-3">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>

                    <div className="pt-5 mt-5 border-t border-zinc-900 space-y-2 text-xs text-zinc-300">
                      {item.points.map((pt) => (
                        <div key={pt} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <span>{pt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <main className="w-full px-6 md:px-16 xl:px-[200px]">
        {/* Capabilities */}
        <section id="capabilities" className="py-20 border-b border-zinc-900">
          <div className="text-center mb-12">
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
              Capabilities
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Engineered for operational clarity.
            </h2>
          </div>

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
          <div className="text-center mb-10">
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
              Use Cases
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Built for lean supply chain teams.
            </h2>
          </div>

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
          <div className="text-center mb-12">
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em] mb-2">
              Pricing
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Transparent plans as your catalog grows.
            </h2>
          </div>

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
        <div className="w-full px-6 md:px-16 xl:px-[200px] py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-4">
            <span className="font-semibold tracking-[0.08em] uppercase text-zinc-400">
              RESILIENCE OS
            </span>
            <span className="hidden sm:inline text-zinc-700">|</span>
            <span className="font-mono text-[11px] text-zinc-500">
              Supply Chain Resilience &amp; Stockout Forecasting
            </span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
