import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Privacy Policy — Resilience OS",
  description: "How Resilience OS handles workspace inventory data, integrations, and security.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-black text-zinc-200 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-900 bg-black/90 backdrop-blur-md">
        <div className="w-full px-6 md:px-16 xl:px-[200px] h-14 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Overview
          </Link>
          <Link href="/" className="text-xs font-semibold tracking-[0.1em] uppercase text-white">
            RESILIENCE OS
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full px-6 md:px-16 xl:px-[200px] py-16">
        <div className="max-w-3xl space-y-10">
          <div className="border-b border-zinc-900 pb-8">
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-[0.12em]">
              Legal
            </div>
            <h1 className="text-3xl font-semibold text-white tracking-tight mt-2">
              Privacy Policy
            </h1>
            <p className="text-xs font-mono text-zinc-500 mt-3">
              Last updated: December 2026
            </p>
          </div>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">1. Zero End-Customer PII Collected</h2>
            <p>
              Resilience OS is a B2B supply chain operations platform. We never collect, ingest,
              store, or process your end-customers&apos; personal information (no customer names,
              shipping addresses, phone numbers, email addresses, or payment details).
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">2. Information We Collect</h2>
            <ul className="list-disc list-inside space-y-1.5">
              <li>
                <span className="text-zinc-200">Account Information:</span> Work email address,
                full name, store/company name, and a salted PBKDF2-SHA256 hash of your password.
              </li>
              <li>
                <span className="text-zinc-200">Operational Supply Chain Data:</span> Product SKUs,
                inventory counts, daily unit sales velocity, unit costs, selling prices, factory
                cities, origin ports, and warehouse hub names provided via CSV, Google Sheets, or
                read-only Shopify API sync.
              </li>
              <li>
                <span className="text-zinc-200">Integration Credentials:</span> If you connect a
                read-only Shopify Admin API token, it is encrypted at rest using symmetric Fernet
                encryption and used solely to sync catalog inventory and aggregate 30-day SKU sales
                counts.
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">3. How We Use Your Data</h2>
            <p>
              Your operational data is strictly isolated to your workspace tenant and used only to
              generate supply chain maps, match live public weather (Open-Meteo) and logistics news
              feeds to your hubs, run local machine learning delay forecasts (XGBoost + SHAP), and
              compute recovery playbooks. We do not sell, rent, or share your inventory or supplier
              data with third parties or external LLM APIs.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">4. Security &amp; Data Isolation</h2>
            <p>
              All workspaces are tenant-isolated at the database query layer, protected by signed
              JWT authentication, encrypted integration credentials, HTTPS transport encryption,
              and rate-limited authentication endpoints.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">5. Data Retention &amp; Self-Serve Deletion</h2>
            <p>
              You retain full ownership of your operational data. At any time, you can disconnect
              integrations from the Inventory &amp; Sync page or permanently wipe all products,
              suppliers, routes, alerts, simulations, playbooks, and integrations from{" "}
              <Link href="/settings" className="text-white underline underline-offset-4">
                Settings → Danger Zone
              </Link>
              .
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t border-zinc-900">
        <div className="w-full px-6 md:px-16 xl:px-[200px] py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span className="font-semibold tracking-[0.08em] uppercase text-zinc-400">
            RESILIENCE OS
          </span>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="text-zinc-200">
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
