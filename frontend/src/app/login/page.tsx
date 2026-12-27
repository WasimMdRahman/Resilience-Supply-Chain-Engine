"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiFetch, clearAuth, getStoredUser, getToken, isDemoUser, setAuth } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getToken()) {
      // Allow Demo users clicking "Create Free Account" (/login?mode=register) to switch smoothly
      if (initialMode === "register" && isDemoUser(getStoredUser())) {
        clearAuth();
        return;
      }
      router.replace("/dashboard");
    }
  }, [router, initialMode]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setSlowHint(false);
    const timer = setTimeout(() => setSlowHint(true), 4000);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, full_name: fullName, store_name: storeName || "My Store" };
      const data = await apiFetch(path, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuth(data.access_token, data.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Authentication failed.");
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setSlowHint(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-200 flex flex-col">
      <header className="w-full px-6 lg:px-12 h-14 flex items-center justify-between border-b border-zinc-900">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </Link>
        <span className="text-xs font-semibold tracking-[0.1em] uppercase text-white">
          RESILIENCE OS
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 pb-16">
        <div className="w-full max-w-sm">
          <h1 className="text-xl font-semibold text-white tracking-tight">
            {mode === "login" ? "Sign in" : "Create workspace"}
          </h1>

          <div className="flex gap-1 p-0.5 rounded-md bg-[#0A0A0A] border border-zinc-800 mt-6 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === "login" ? "bg-zinc-800 text-white" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === "register"
                  ? "bg-zinc-800 text-white"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 text-white text-sm focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Store Name</label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="PeakGear Goods"
                    className="w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 text-white text-sm focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@yourstore.com"
                className="w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 text-white text-sm focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 text-white text-sm focus:outline-none focus:border-zinc-500"
              />
            </div>

            {error && <div className="text-xs text-red-400 font-mono">{error}</div>}
            {slowHint && (
              <div className="text-xs text-zinc-400 font-mono">
                Waking cloud server (first request after idle takes ~30s)...
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-sm transition-colors"
            >
              {loading ? "Signing in..." : mode === "login" ? "Sign In" : "Create Workspace"}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-zinc-900">
            <button
              type="button"
              onClick={handleDemo}
              disabled={demoLoading}
              className="w-full py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white text-xs font-medium transition-colors"
            >
              {demoLoading ? "Launching..." : "Explore Demo Console"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <LoginForm />
    </Suspense>
  );
}
