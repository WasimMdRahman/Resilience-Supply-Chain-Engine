"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface GeoMarker {
  id: string;
  kind: "factory" | "backup_factory" | "port" | "warehouse" | "alert";
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  status: "safe" | "warning" | "danger";
  details: string;
}

export interface GeoRoute {
  id: string;
  from: [number, number];
  to: [number, number];
  status: "safe" | "warning" | "danger";
  label: string;
  mode: string;
}

const KIND_STYLE: Record<
  string,
  { color: string; fill: string; label: string; radius: number }
> = {
  factory: { color: "#2dd4bf", fill: "#14b8a6", label: "Factory", radius: 8 },
  backup_factory: { color: "#a78bfa", fill: "#8b5cf6", label: "Backup Factory", radius: 7 },
  port: { color: "#38bdf8", fill: "#0284c7", label: "Shipping Port", radius: 8 },
  warehouse: { color: "#34d399", fill: "#10b981", label: "Warehouse / Hub", radius: 9 },
  alert: { color: "#f87171", fill: "#ef4444", label: "Live Alert", radius: 10 },
};

export default function WorldSupplyMap({
  markers,
  routes,
  viewport,
}: {
  markers: GeoMarker[];
  routes: GeoRoute[];
  viewport?: { center: [number, number]; zoom: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: viewport?.center || [22, 30],
      zoom: viewport?.zoom || 2,
      minZoom: 2,
      maxZoom: 12,
      worldCopyJump: true,
    });
    mapRef.current = map;

    // Free OpenStreetMap tiles styled with dark-mode CSS filter (no API key required)
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
      className: "dark-world-tiles",
    }).addTo(map);

    // Draw color-coded markers (no connecting lines)
    const boundsPoints: [number, number][] = [];

    markers.forEach((m) => {
      const style = KIND_STYLE[m.kind] || KIND_STYLE.factory;
      boundsPoints.push([m.lat, m.lng]);

      // Outer pulse ring for danger alerts
      if (m.kind === "alert" || m.status === "danger") {
        L.circleMarker([m.lat, m.lng], {
          radius: style.radius + 7,
          color: m.kind === "alert" ? "#ef4444" : "#f59e0b",
          weight: 1.5,
          fillColor: m.kind === "alert" ? "#ef4444" : "#f59e0b",
          fillOpacity: 0.18,
        }).addTo(map);
      }

      const circle = L.circleMarker([m.lat, m.lng], {
        radius: style.radius,
        color: "#070B12",
        weight: 2,
        fillColor: style.fill,
        fillOpacity: 0.95,
      }).addTo(map);

      const statusColor =
        m.status === "danger" ? "#f87171" : m.status === "warning" ? "#fbbf24" : "#34d399";

      circle.bindPopup(
        `<div style="min-width:210px;font-family:Inter,sans-serif;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <span style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:${style.color};font-weight:700;">${style.label}</span>
            <span style="font-size:10px;text-transform:uppercase;color:${statusColor};font-weight:600;">● ${m.status}</span>
          </div>
          <div style="font-size:13px;font-weight:600;color:#ffffff;margin-bottom:2px;">${m.label}</div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${m.subtitle}</div>
          <div style="font-size:11px;color:#cbd5e1;border-top:1px solid #1e293b;padding-top:6px;line-height:1.4;">${m.details}</div>
        </div>`,
        { className: "dark-map-popup" }
      );
    });

    if (viewport?.center) {
      map.setView(viewport.center, viewport.zoom || 5);
    } else if (boundsPoints.length > 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 5 });
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [markers, routes, viewport]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Color-coded Map Legend */}
      <div className="absolute bottom-3 left-3 z-[400] px-3 py-2 rounded-md bg-[#0A0A0A]/95 border border-zinc-800 backdrop-blur flex flex-wrap items-center gap-3.5 text-[11px] font-mono text-zinc-300">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-400" /> Factory
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-violet-400" /> Backup Factory
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Shipping Port
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Warehouse
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-red-500/40" /> Live Alert
        </span>
      </div>
    </div>
  );
}
