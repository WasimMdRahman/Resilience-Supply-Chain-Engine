"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Background,
  Controls,
  Edge,
  Handle,
  Node,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlertTriangle, Anchor, Box, Factory, Warehouse } from "lucide-react";
import { apiFetch, formatMoney } from "@/lib/api";

const WorldSupplyMap = dynamic(() => import("@/components/WorldSupplyMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full flex items-center justify-center text-xs font-mono text-zinc-500">
      Loading map...
    </div>
  ),
});

function SupplyNode({ data }: { data: any }) {
  const dotColor: Record<string, string> = {
    danger: "bg-red-400",
    warning: "bg-amber-400",
    safe: "bg-emerald-400",
  };

  const Icon =
    data.nodeType === "supplier"
      ? Factory
      : data.nodeType === "port"
      ? Anchor
      : data.nodeType === "warehouse"
      ? Warehouse
      : Box;

  return (
    <div className="w-60 rounded-md border border-zinc-800 bg-[#0A0A0A] px-3.5 py-2.5">
      <Handle type="target" position={Position.Left} className="!bg-zinc-600 !w-1.5 !h-1.5 !border-0" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <div className="text-xs font-medium text-white truncate">{data.label}</div>
        </div>
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor[data.status] || dotColor.safe}`} />
      </div>
      <div className="text-[11px] text-zinc-500 mt-1 truncate">{data.subtitle}</div>
      {data.badge && (
        <div className="mt-2 pt-1.5 border-t border-zinc-900 text-[11px] font-mono text-zinc-400 flex items-center justify-between tabular-nums">
          <span>{data.badgeLeft}</span>
          <span className="text-zinc-200">{data.badge}</span>
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!bg-zinc-300 !w-1.5 !h-1.5 !border-0" />
    </div>
  );
}

const nodeTypes = { supplyNode: SupplyNode };

export default function SupplyChainVisuals({ refreshKey = 0 }: { refreshKey?: number }) {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [geoMarkers, setGeoMarkers] = useState<any[]>([]);
  const [geoRoutes, setGeoRoutes] = useState<any[]>([]);
  const [geoViewport, setGeoViewport] = useState<any>(null);
  const [opScope, setOpScope] = useState<string>("global");
  const [opCountry, setOpCountry] = useState<string | null>(null);
  const [weakSpots, setWeakSpots] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadGraph = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/graph");
      const rfNodes: Node[] = (res.nodes || []).map((n: any) => {
        let badgeLeft = "";
        let badge = "";
        if (n.type === "supplier") {
          badgeLeft = `${n.metrics.lead_time_days}d lead`;
          badge = `${n.metrics.revenue_share_pct}% rev`;
        } else if (n.type === "port") {
          badgeLeft = `${n.metrics.congestion_index}% cong`;
          badge = `${n.metrics.revenue_share_pct}% rev`;
        } else if (n.type === "warehouse") {
          badgeLeft = "Fulfillment";
          badge = `${n.metrics.revenue_share_pct}% rev`;
        } else if (n.type === "product") {
          badgeLeft = `${n.metrics.current_stock} units`;
          badge = `${formatMoney(n.metrics.monthly_revenue)}/mo`;
        }
        return {
          id: n.id,
          type: "supplyNode",
          position: n.position,
          data: {
            label: n.label,
            subtitle: n.subtitle,
            status: n.status,
            nodeType: n.type,
            badgeLeft,
            badge,
          },
        };
      });

      const rfEdges: Edge[] = (res.edges || []).map((e: any) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        animated: e.animated,
        style: {
          stroke:
            e.status === "danger" ? "#ef4444" : e.status === "warning" ? "#a1a1aa" : "#3f3f46",
          strokeWidth: e.status === "danger" ? 2 : 1.4,
        },
        labelStyle: { fill: "#71717a", fontSize: 10, fontFamily: "monospace" },
        labelBgStyle: { fill: "#000000", fillOpacity: 0.9 },
      }));

      setNodes(rfNodes);
      setEdges(rfEdges);
      setGeoMarkers(res.geo_map?.markers || []);
      setGeoRoutes(res.geo_map?.routes || []);
      setGeoViewport(res.geo_map?.viewport || null);
      setOpScope(res.operation_scope || "global");
      setOpCountry(res.operation_country || null);
      setWeakSpots(res.weak_spots || []);
      setStats(res.stats || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, [refreshKey]);

  return (
    <div id="supply-map" className="space-y-5">
      {/* Bottleneck Flags */}
      {weakSpots.length > 0 && (
        <div className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 divide-y divide-zinc-900">
          {weakSpots.map((w, idx) => (
            <div
              key={idx}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 font-medium text-zinc-200">
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    w.level === "danger" ? "text-red-400" : "text-amber-400"
                  }`}
                />
                <span>{w.title}</span>
              </div>
              <span className="text-zinc-500">{w.detail}</span>
            </div>
          ))}
        </div>
      )}

      {/* 1. Geographic Map */}
      <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-white">
            Geographic Network
            {opScope === "country" && opCountry ? ` (${opCountry})` : " (Global)"}
          </h2>
          {stats && (
            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
              {stats.total_nodes} nodes · {formatMoney(stats.monthly_revenue)}/mo
            </span>
          )}
        </div>
        <div className="h-[440px] bg-[#050505] relative">
          {loading ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-zinc-500">
              Loading map...
            </div>
          ) : (
            <WorldSupplyMap markers={geoMarkers} routes={geoRoutes} viewport={geoViewport} />
          )}
        </div>
      </section>

      {/* 2. Dependency Graph */}
      <section className="rounded-lg bg-[#0A0A0A] border border-zinc-800/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800/90 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-white">Supply Chain Dependency Graph</h2>
          <span className="text-[11px] font-mono text-zinc-500">
            Factories → Ports / Hubs → Warehouses → SKUs
          </span>
        </div>
        <div className="h-[480px] bg-[#050505] relative">
          {loading ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-zinc-500">
              Loading dependency graph...
            </div>
          ) : nodes.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-500 px-6 text-center">
              {opScope === "country" && opCountry
                ? `No suppliers mapped in ${opCountry}. Upload a ${opCountry} CSV or switch to Global scope.`
                : "No supply chain nodes yet. Import a CSV in Inventory & Sync."}
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.18 }}
              minZoom={0.4}
              maxZoom={1.5}
            >
              <Background color="#18181b" gap={24} size={1} />
              <Controls />
            </ReactFlow>
          )}
        </div>
      </section>
    </div>
  );
}
