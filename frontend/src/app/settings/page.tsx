"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Lock, Shield, Trash2, User as UserIcon } from "lucide-react";
import AppShell, { pushToast } from "@/components/AppShell";
import {
  apiFetch,
  getStoredUser,
  isDemoUser,
  updateStoredUser,
  User,
} from "@/lib/api";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [isDemo, setIsDemo] = useState(false);

  // Workspace Profile
  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Danger Zone — Wipe All Data Modal
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState("");
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    const stored = getStoredUser();
    setUser(stored);
    setIsDemo(isDemoUser(stored));
    if (stored) {
      setFullName(stored.full_name || "");
      setStoreName(stored.store_name || "");
    }
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) return;
    setSavingProfile(true);
    try {
      const updated = await apiFetch<User>("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName.trim(),
          store_name: storeName.trim(),
        }),
      });
      setUser(updated);
      updateStoredUser(updated);
      window.dispatchEvent(new Event("resilience-user-updated"));
      pushToast("Workspace profile updated.", "success");
    } catch (err: any) {
      pushToast(err.message || "Could not update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) return;
    if (newPassword.length < 8) {
      pushToast("New password must be at least 8 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast("New passwords do not match.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch("/api/account/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      pushToast("Password updated successfully.", "success");
    } catch (err: any) {
      pushToast(err.message || "Could not change password.", "error");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleWipeData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo || wipeConfirmText.trim() !== "DELETE DATA") return;
    setWiping(true);
    try {
      const res = await apiFetch("/api/account/wipe-data", {
        method: "POST",
        body: JSON.stringify({ confirmation: wipeConfirmText.trim() }),
      });
      setShowWipeModal(false);
      setWipeConfirmText("");
      pushToast(res.message || "All workspace data cleared.", "success");
      router.push("/dashboard");
    } catch (err: any) {
      pushToast(err.message || "Could not wipe account data.", "error");
    } finally {
      setWiping(false);
    }
  };

  const canConfirmWipe = wipeConfirmText.trim() === "DELETE DATA" && !wiping;

  return (
    <AppShell
      title="Settings"
      subtitle="Manage workspace identity, password security, and account data."
    >
      <div className="max-w-3xl space-y-5">
        {isDemo && (
          <div className="px-4 py-3 rounded-lg bg-[#0A0A0A] border border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-zinc-300">
              <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <span>
                Demo account settings are locked. Create a free account to customize your workspace or clear data.
              </span>
            </div>
            <Link
              href="/login?mode=register"
              className="px-3 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-[11px] shrink-0"
            >
              Create Free Account
            </Link>
          </div>
        )}

        {/* Workspace Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center gap-2">
            <UserIcon className="w-3.5 h-3.5 text-zinc-400" />
            <h2 className="text-xs font-semibold text-white">Workspace Profile</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  disabled={isDemo}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-500 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1.5">
                  Store / Company Name
                </label>
                <input
                  type="text"
                  required
                  disabled={isDemo}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-500 disabled:cursor-not-allowed"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">Account Email</label>
              <input
                type="email"
                disabled
                value={user?.email || ""}
                className="w-full px-3 py-2 rounded-md bg-black/60 border border-zinc-900 text-xs text-zinc-500 font-mono cursor-not-allowed"
              />
            </div>
            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={isDemo || savingProfile}
                className="px-4 py-2 rounded-md bg-white hover:bg-zinc-200 disabled:bg-zinc-900 disabled:text-zinc-600 disabled:border disabled:border-zinc-800 text-black font-semibold text-xs transition-colors"
              >
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </div>
        </form>

        {/* Password & Security */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-zinc-400" />
            <h2 className="text-xs font-semibold text-white">Security &amp; Password</h2>
          </div>
          <div className="p-5 space-y-4">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">Current Password</label>
              <input
                type="password"
                required
                disabled={isDemo}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-500 disabled:cursor-not-allowed"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1.5">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  disabled={isDemo}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-500 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  disabled={isDemo}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-500 disabled:cursor-not-allowed"
                />
              </div>
            </div>
            <div className="pt-1 flex justify-end">
              <button
                type="submit"
                disabled={isDemo || savingPassword}
                className="px-4 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 disabled:text-zinc-600 text-zinc-100 font-medium text-xs transition-colors"
              >
                {savingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </div>
        </form>

        {/* Danger Zone — Clear All Account Data */}
        <section className="rounded-lg bg-[#0A0A0A] border border-red-950/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-red-950/60 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            <h2 className="text-xs font-semibold text-white">Danger Zone</h2>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-white">Clear All Workspace Data</div>
              <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed max-w-lg">
                Permanently delete all products, suppliers, shipping routes, disruption alerts,
                simulation history, approved playbooks, and connected integrations. Your login
                account will remain active.
              </p>
            </div>
            <button
              type="button"
              disabled={isDemo}
              onClick={() => {
                setWipeConfirmText("");
                setShowWipeModal(true);
              }}
              className="px-4 py-2 rounded-md bg-red-950/60 hover:bg-red-900/70 border border-red-900/70 disabled:bg-zinc-950 disabled:border-zinc-800 disabled:text-zinc-600 text-red-200 font-medium text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Data
            </button>
          </div>
        </section>
      </div>

      {/* Typed Confirmation Modal ("DELETE DATA") */}
      {showWipeModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleWipeData}
            className="w-full max-w-md rounded-lg bg-[#0A0A0A] border border-zinc-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-md bg-red-950/60 border border-red-900/60 text-red-400 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Clear all workspace data?</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  This action cannot be undone. All inventory SKUs, suppliers, routes, alerts,
                  simulations, playbooks, and sync connections will be permanently wiped.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-2">
                Type <span className="font-mono text-white font-semibold">DELETE DATA</span> below
                and press Enter to confirm:
              </label>
              <input
                type="text"
                autoFocus
                value={wipeConfirmText}
                onChange={(e) => setWipeConfirmText(e.target.value)}
                placeholder="DELETE DATA"
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-700 text-xs font-mono text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowWipeModal(false);
                  setWipeConfirmText("");
                }}
                className="px-3.5 py-2 rounded-md bg-black border border-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canConfirmWipe}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-500 disabled:bg-zinc-900 disabled:text-zinc-600 disabled:border disabled:border-zinc-800 text-white font-semibold text-xs transition-colors"
              >
                {wiping ? "Clearing Data..." : "Confirm & Clear Data"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
