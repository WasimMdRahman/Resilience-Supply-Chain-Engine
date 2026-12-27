"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Lock, Plus, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import AppShell, { pushToast } from "@/components/AppShell";
import { apiFetch, formatMoney, getStoredUser, isDemoUser } from "@/lib/api";

export default function StoreDataPage() {
  const [isDemo, setIsDemo] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"runway" | "name">("runway");
  const [editingStockId, setEditingStockId] = useState<number | null>(null);
  const [editingStockVal, setEditingStockVal] = useState<string>("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [showDemoModal, setShowDemoModal] = useState(false);

  const [shopDomain, setShopDomain] = useState("");
  const [shopToken, setShopToken] = useState("");
  const [shopCity, setShopCity] = useState("");
  const [shopCountry, setShopCountry] = useState("");
  const [shopPort, setShopPort] = useState("");
  const [syncingShopify, setSyncingShopify] = useState(false);

  const [sheetUrl, setSheetUrl] = useState("");
  const [syncingSheet, setSyncingSheet] = useState(false);

  const [showAddProd, setShowAddProd] = useState(false);
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newStock, setNewStock] = useState(400);
  const [newDailySales, setNewDailySales] = useState(20);
  const [newCost, setNewCost] = useState(12);
  const [newPrice, setNewPrice] = useState(45);
  const [newSupplierId, setNewSupplierId] = useState<number>(0);

  const loadStore = async () => {
    setLoading(true);
    try {
      const [prods, sups, integs] = await Promise.all([
        apiFetch("/api/store/products"),
        apiFetch("/api/store/suppliers"),
        apiFetch("/api/integrations"),
      ]);
      setProducts(prods);
      setSuppliers(sups);
      setIntegrations(integs || []);
      const shopInteg = (integs || []).find((i: any) => i.provider === "shopify");
      if (shopInteg && !shopDomain) {
        setShopDomain(shopInteg.source_url || "");
        if (shopInteg.default_city) setShopCity(shopInteg.default_city);
        if (shopInteg.default_country) setShopCountry(shopInteg.default_country);
        if (shopInteg.default_port) setShopPort(shopInteg.default_port);
      }
      const sheetInteg = (integs || []).find((i: any) => i.provider === "google_sheets");
      if (sheetInteg && !sheetUrl) {
        setSheetUrl(sheetInteg.source_url || "");
      }
      if (sups.length > 0 && newSupplierId === 0) {
        setNewSupplierId(sups[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setIsDemo(isDemoUser(getStoredUser()));
    loadStore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notifyDemoLocked = (action: string) => {
    pushToast(`${action} is disabled in Demo mode. Create a free account to manage your own store.`, "info");
  };

  const handleShopifySync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncingShopify(true);
    try {
      const res = await apiFetch("/api/integrations/shopify/sync", {
        method: "POST",
        body: JSON.stringify({
          shop_domain: shopDomain,
          access_token: shopToken || null,
          default_city: shopCity,
          default_country: shopCountry,
          default_port: shopPort,
          replace_existing: false,
        }),
      });
      setShopToken("");
      pushToast(res.message, "success");
      await loadStore();
    } catch (err: any) {
      pushToast(err.message || "Shopify sync failed.", "error");
    } finally {
      setSyncingShopify(false);
    }
  };

  const handleGoogleSheetsSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncingSheet(true);
    try {
      const res = await apiFetch("/api/integrations/google-sheets/sync", {
        method: "POST",
        body: JSON.stringify({ sheet_url: sheetUrl, replace_existing: true }),
      });
      pushToast(res.message, "success");
      await loadStore();
    } catch (err: any) {
      pushToast(err.message || "Google Sheets sync failed.", "error");
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleDisconnect = async (provider: string) => {
    await apiFetch(`/api/integrations/${provider}`, { method: "DELETE" });
    pushToast(`Disconnected ${provider === "shopify" ? "Shopify" : "Google Sheets"}.`, "info");
    await loadStore();
  };

  const executeLoadDemo = async (force: boolean) => {
    setShowDemoModal(false);
    setBusy(true);
    try {
      await apiFetch(`/api/store/load-demo?force=${force}`, { method: "POST" });
      pushToast("Sample store loaded.", "success");
      await loadStore();
    } catch (err: any) {
      pushToast(err.message || "Could not load sample store.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = async (scope: "global" | "india") => {
    const csvText = await apiFetch<string>(`/api/store/csv-template?scope=${scope}`);
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      scope === "india" ? "resilience-india-template.csv" : "resilience-global-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiFetch("/api/store/import-csv?replace_existing=true", {
        method: "POST",
        body: formData,
      });
      pushToast(
        `Imported ${res.imported_products} SKUs and ${res.imported_suppliers} suppliers.`,
        "success"
      );
      await loadStore();
    } catch (err: any) {
      pushToast(err.message || "CSV import failed.", "error");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplierId) {
      pushToast("Import a CSV with at least one supplier first.", "error");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/store/products", {
        method: "POST",
        body: JSON.stringify({
          sku: newSku,
          name: newName,
          current_stock: Number(newStock),
          daily_sales_rate: Number(newDailySales),
          unit_cost: Number(newCost),
          selling_price: Number(newPrice),
          primary_supplier_id: Number(newSupplierId),
        }),
      });
      setNewSku("");
      setNewName("");
      setShowAddProd(false);
      pushToast("Product added.", "success");
      await loadStore();
    } catch (err: any) {
      pushToast(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const saveInlineStock = async (id: number) => {
    const parsed = Number(editingStockVal);
    if (Number.isNaN(parsed) || parsed < 0) {
      setEditingStockId(null);
      return;
    }
    await apiFetch(`/api/store/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ current_stock: Math.round(parsed) }),
    });
    setEditingStockId(null);
    pushToast("Inventory count updated.", "success");
    await loadStore();
  };

  const handleDeleteProduct = async (id: number) => {
    await apiFetch(`/api/store/products/${id}`, { method: "DELETE" });
    setConfirmDeleteId(null);
    pushToast("Product removed.", "info");
    await loadStore();
  };

  const supplierMap = Object.fromEntries(suppliers.map((s) => [s.id, s]));

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (supplierMap[p.primary_supplier_id]?.name || "").toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      const rA = a.current_stock / Math.max(0.1, a.daily_sales_rate);
      const rB = b.current_stock / Math.max(0.1, b.daily_sales_rate);
      return rA - rB;
    });
  }, [products, query, sortBy, supplierMap]);

  const shopInteg = integrations.find((i) => i.provider === "shopify");
  const sheetInteg = integrations.find((i) => i.provider === "google_sheets");

  return (
    <AppShell
      title="Inventory & Sync"
      subtitle="Connect Shopify or Google Sheets, import CSV files, and edit SKU stock inline."
      action={
        <div className="flex items-center gap-2">
          {isDemo ? (
            <button
              type="button"
              onClick={() => notifyDemoLocked("CSV upload")}
              className="px-3.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-500 font-medium text-xs inline-flex items-center gap-1.5 cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" />
              Import CSV
            </button>
          ) : (
            <label className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              Import CSV
              <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
            </label>
          )}
          {!isDemo && (
            <button
              onClick={() => (products.length > 0 ? setShowDemoModal(true) : executeLoadDemo(false))}
              disabled={busy}
              className="px-3 py-1.5 rounded-md bg-[#0A0A0A] border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white text-xs font-medium transition-colors"
            >
              Sample Store
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {isDemo && (
          <div className="px-4 py-3 rounded-lg bg-[#0A0A0A] border border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-zinc-300">
              <Lock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <span>
                Demo workspace is read-only. File uploads, store integrations, and inventory edits are disabled.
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
        {/* Integrations Row */}
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Shopify */}
          <form
            onSubmit={handleShopifySync}
            className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-white">Shopify Admin Sync</div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                  shopInteg
                    ? "bg-emerald-950/60 border-emerald-800/60 text-emerald-400"
                    : "bg-zinc-900 border-zinc-800 text-zinc-500"
                }`}
              >
                {shopInteg ? "Operational" : "Not Configured"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                disabled={isDemo}
                value={shopDomain}
                onChange={(e) => setShopDomain(e.target.value)}
                placeholder="store.myshopify.com"
                className="px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
              <input
                type="password"
                required={!shopInteg}
                disabled={isDemo}
                value={shopToken}
                onChange={(e) => setShopToken(e.target.value)}
                placeholder={
                  isDemo
                    ? "Locked in Demo mode"
                    : shopInteg?.masked_token
                    ? `Token saved (${shopInteg.masked_token})`
                    : "Read-only Admin Token (shpat_...)"
                }
                className="px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                disabled={isDemo}
                value={shopCity}
                onChange={(e) => setShopCity(e.target.value)}
                placeholder="Factory City"
                className="px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
              <input
                type="text"
                disabled={isDemo}
                value={shopCountry}
                onChange={(e) => setShopCountry(e.target.value)}
                placeholder="Country"
                className="px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
              <input
                type="text"
                disabled={isDemo}
                value={shopPort}
                onChange={(e) => setShopPort(e.target.value)}
                placeholder="Origin Port / Hub"
                className="px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-zinc-500 truncate pr-2">
                {isDemo
                  ? "Disabled in Demo mode"
                  : shopInteg
                  ? shopInteg.last_status
                  : "Read-only products & inventory"}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {shopInteg && !isDemo && (
                  <button
                    type="button"
                    onClick={() => handleDisconnect("shopify")}
                    className="text-xs text-zinc-500 hover:text-red-400 px-2 py-1"
                  >
                    Disconnect
                  </button>
                )}
                <button
                  type={isDemo ? "button" : "submit"}
                  onClick={isDemo ? () => notifyDemoLocked("Shopify sync") : undefined}
                  disabled={syncingShopify}
                  className={`px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 ${
                    isDemo
                      ? "bg-zinc-950 text-zinc-600 cursor-not-allowed"
                      : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                  }`}
                >
                  {isDemo ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <RefreshCw className={`w-3 h-3 ${syncingShopify ? "animate-spin" : ""}`} />
                  )}
                  {syncingShopify ? "Syncing..." : "Sync Shopify"}
                </button>
              </div>
            </div>
          </form>

          {/* Google Sheets */}
          <form
            onSubmit={handleGoogleSheetsSync}
            className="p-5 rounded-lg bg-[#0A0A0A] border border-zinc-800/90 flex flex-col justify-between space-y-3"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-white">Google Sheets Sync</div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                    sheetInteg
                      ? "bg-emerald-950/60 border-emerald-800/60 text-emerald-400"
                      : "bg-zinc-900 border-zinc-800 text-zinc-500"
                  }`}
                >
                  {sheetInteg ? "Operational" : "Not Configured"}
                </span>
              </div>
              <input
                type="url"
                required
                disabled={isDemo}
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder={isDemo ? "Locked in Demo mode" : "https://docs.google.com/spreadsheets/d/..."}
                className="w-full px-3 py-2 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 disabled:text-zinc-600 disabled:cursor-not-allowed"
              />
              <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate("global")}
                  className="hover:text-white inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> Global CSV Template
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTemplate("india")}
                  className="hover:text-white inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> India CSV Template
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-zinc-500 truncate pr-2">
                {isDemo
                  ? "Disabled in Demo mode"
                  : sheetInteg
                  ? sheetInteg.last_status
                  : "Requires Viewer link sharing"}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {sheetInteg && !isDemo && (
                  <button
                    type="button"
                    onClick={() => handleDisconnect("google_sheets")}
                    className="text-xs text-zinc-500 hover:text-red-400 px-2 py-1"
                  >
                    Disconnect
                  </button>
                )}
                <button
                  type={isDemo ? "button" : "submit"}
                  onClick={isDemo ? () => notifyDemoLocked("Google Sheets sync") : undefined}
                  disabled={syncingSheet}
                  className={`px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 ${
                    isDemo
                      ? "bg-zinc-950 text-zinc-600 cursor-not-allowed"
                      : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                  }`}
                >
                  {isDemo ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <RefreshCw className={`w-3 h-3 ${syncingSheet ? "animate-spin" : ""}`} />
                  )}
                  {syncingSheet ? "Syncing..." : "Sync Sheet"}
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* Products Table */}
        <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-800/90 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-semibold text-white">
              Products ({filteredProducts.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter SKU or supplier..."
                  className="pl-8 pr-3 py-1.5 rounded-md bg-black border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500 w-48"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "runway" | "name")}
                className="px-2.5 py-1.5 rounded-md bg-black border border-zinc-800 text-xs text-zinc-300"
              >
                <option value="runway">Sort: Lowest Runway</option>
                <option value="name">Sort: Name</option>
              </select>
              <button
                onClick={() => (isDemo ? notifyDemoLocked("Adding SKUs") : setShowAddProd((v) => !v))}
                className={`px-3 py-1.5 rounded-md border border-zinc-800 text-xs inline-flex items-center gap-1 ${
                  isDemo
                    ? "bg-zinc-950 text-zinc-600 cursor-not-allowed"
                    : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                }`}
              >
                {isDemo ? <Lock className="w-3 h-3" /> : <Plus className="w-3.5 h-3.5" />} Add SKU
              </button>
            </div>
          </div>

          {showAddProd && (
            <form
              onSubmit={handleAddProduct}
              className="p-4 bg-black border-b border-zinc-900 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] text-zinc-500 mb-1">SKU</label>
                <input
                  required
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="SKU-109"
                  className="w-full px-2.5 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-zinc-500 mb-1">Name</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Product Name"
                  className="w-full px-2.5 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-1">Stock</label>
                <input
                  type="number"
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-1">Sales/Day</label>
                <input
                  type="number"
                  required
                  value={newDailySales}
                  onChange={(e) => setNewDailySales(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-1">Cost / Price</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    required
                    value={newCost}
                    onChange={(e) => setNewCost(Number(e.target.value))}
                    className="w-1/2 px-2 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white font-mono"
                  />
                  <input
                    type="number"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-1/2 px-2 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 mb-1">Supplier</label>
                <select
                  value={newSupplierId}
                  onChange={(e) => setNewSupplierId(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded bg-[#0A0A0A] border border-zinc-800 text-xs text-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-white hover:bg-zinc-200 text-black font-semibold text-xs"
              >
                Save
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black text-zinc-500 font-mono uppercase border-b border-zinc-900">
                <tr>
                  <th className="px-5 py-2.5">SKU / Product</th>
                  <th className="px-4 py-2.5">Stock (Click to Edit)</th>
                  <th className="px-4 py-2.5">Sales/Day</th>
                  <th className="px-4 py-2.5">Runway</th>
                  <th className="px-4 py-2.5">Cost / Price</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-5 py-2.5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-6 text-zinc-500 font-mono">
                      Loading inventory...
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-zinc-500">
                      No matching products.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const daysLeft = (p.current_stock / Math.max(0.1, p.daily_sales_rate)).toFixed(1);
                    const sup = supplierMap[p.primary_supplier_id];
                    return (
                      <tr key={p.id} className="hover:bg-zinc-950">
                        <td className="px-5 py-3">
                          <div className="font-medium text-white">{p.name}</div>
                          <div className="text-zinc-500 font-mono">{p.sku}</div>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {isDemo ? (
                            <span className="text-zinc-300">{p.current_stock}</span>
                          ) : editingStockId === p.id ? (
                            <input
                              type="number"
                              autoFocus
                              value={editingStockVal}
                              onChange={(e) => setEditingStockVal(e.target.value)}
                              onBlur={() => saveInlineStock(p.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") saveInlineStock(p.id);
                                if (e.key === "Escape") setEditingStockId(null);
                              }}
                              className="w-20 px-2 py-0.5 rounded bg-black border border-zinc-400 text-white text-xs"
                            />
                          ) : (
                            <button
                              onClick={() => {
                                setEditingStockId(p.id);
                                setEditingStockVal(String(p.current_stock));
                              }}
                              className="text-zinc-200 hover:text-white underline decoration-zinc-700 underline-offset-4"
                              title="Click to update stock"
                            >
                              {p.current_stock}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{p.daily_sales_rate}/d</td>
                        <td className="px-4 py-3 font-mono text-zinc-200">{daysLeft}d</td>
                        <td className="px-4 py-3 font-mono text-zinc-300">
                          {formatMoney(p.unit_cost)} / {formatMoney(p.selling_price)}
                        </td>
                        <td className="px-4 py-3 text-zinc-300">
                          {sup ? `${sup.name} (${sup.city})` : "—"}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {isDemo ? (
                            <span className="text-[11px] text-zinc-700 font-mono">—</span>
                          ) : confirmDeleteId === p.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => handleDeleteProduct(p.id)}
                                className="text-[11px] font-medium text-red-400 hover:text-red-300"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] text-zinc-500 hover:text-zinc-300"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="p-1 rounded text-zinc-500 hover:text-red-400"
                              title="Remove product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Suppliers Panel */}
        <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-800/90">
            <h2 className="text-xs font-semibold text-white">
              Suppliers &amp; Backup Plants ({suppliers.length})
            </h2>
          </div>
          <div className="divide-y divide-zinc-900">
            {suppliers.map((s) => (
              <div
                key={s.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-zinc-950"
              >
                <div className="flex items-center gap-3">
                  <span className="font-medium text-white">{s.name}</span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400 uppercase">
                    {s.is_backup ? "Backup" : "Primary"}
                  </span>
                </div>
                <div className="flex items-center gap-5 text-zinc-400 font-mono tabular-nums">
                  <span>
                    {s.city}, {s.country} · {s.port_name}
                  </span>
                  <span>{s.lead_time_days}d lead</span>
                  <span className="text-zinc-200">{s.reliability_score}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Monochrome Confirmation Modal */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-lg bg-[#0A0A0A] border border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-sm font-semibold text-white">Replace current store data?</h3>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                Loading the sample store will overwrite your existing products and suppliers in this workspace.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowDemoModal(false)}
                className="px-3 py-1.5 rounded-md bg-black border border-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => executeLoadDemo(true)}
                className="px-3 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black font-semibold text-xs"
              >
                Replace with Sample Store
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
