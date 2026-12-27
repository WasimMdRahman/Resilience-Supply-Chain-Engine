import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Terms of Service — Resilience OS",
  description: "Terms of Service for using the Resilience OS supply chain platform.",
};

export default function TermsOfServicePage() {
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
              Terms of Service
            </h1>
            <p className="text-xs font-mono text-zinc-500 mt-3">
              Last updated: December 2026
            </p>
          </div>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">1. Acceptance of Terms</h2>
            <p>
              By accessing or using Resilience OS, you agree to these Terms of Service. If you are
              using the platform on behalf of a company or store, you represent that you have the
              authority to bind that organization to these terms.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">2. Workspace Accounts &amp; Demo Environment</h2>
            <p>
              You are responsible for maintaining the confidentiality of your account credentials
              and any read-only API tokens connected to your workspace. The public Demo Console is
              provided strictly on a read-only basis for product evaluation.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">3. Forecasting &amp; Decision-Support Disclaimer</h2>
            <p>
              Resilience OS provides machine learning delay forecasts, SHAP feature attributions,
              stockout date estimates, and recovery playbooks strictly as operational
              decision-support tools. Real-world freight transit times, port congestion, weather
              events, customs clearances, and supplier lead times are inherently unpredictable.
              Resilience OS does not guarantee specific logistics outcomes, transit durations, or
              financial results, and you remain solely responsible for purchasing, freight booking,
              and pricing decisions.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">4. Acceptable Use</h2>
            <p>
              You agree not to misuse the platform, attempt unauthorized access to other
              workspaces, upload malicious files, bypass rate limits, or probe internal endpoints.
              We reserve the right to suspend accounts that abuse platform infrastructure.
            </p>
          </section>

          <section className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <h2 className="text-base font-medium text-white">5. Data Ownership &amp; Limitation of Liability</h2>
            <p>
              You retain all rights to the inventory, supplier, and catalog data you import into
              Resilience OS. The service is provided &quot;as is&quot; without warranties of any
              kind, and to the maximum extent permitted by law, Resilience OS shall not be liable
              for indirect, incidental, or consequential damages including lost profits or
              inventory stockouts.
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
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="text-zinc-200">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
