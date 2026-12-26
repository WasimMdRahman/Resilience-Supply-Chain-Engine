"use client";

import React, { useEffect, useRef } from "react";

interface Hub {
  lat: number;
  lon: number;
  label: string;
}

const HUBS: Hub[] = [
  { lat: 22.5, lon: 114.1, label: "Shenzhen" },
  { lat: 13.1, lon: 80.3, label: "Chennai" },
  { lat: 19.1, lon: 72.9, label: "Mumbai" },
  { lat: 1.3, lon: 103.8, label: "Singapore" },
  { lat: 34.0, lon: -118.2, label: "Los Angeles" },
  { lat: 51.9, lon: 4.5, label: "Rotterdam" },
  { lat: 10.8, lon: 106.6, label: "Ho Chi Minh" },
  { lat: 40.7, lon: -74.0, label: "Newark" },
];

const ARCS: [number, number][] = [
  [0, 4], // Shenzhen -> LA
  [1, 5], // Chennai -> Rotterdam
  [2, 7], // Mumbai -> Newark
  [3, 0], // Singapore -> Shenzhen
  [6, 4], // Ho Chi Minh -> LA
];

function latLonTo3D(latDeg: number, lonDeg: number, r: number) {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return {
    x: r * Math.cos(lat) * Math.sin(lon),
    y: -r * Math.sin(lat),
    z: r * Math.cos(lat) * Math.cos(lon),
  };
}

export default function MonochromeGlobe() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let rotation = -1.2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 500;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const radius = 195;

    // Precompute Fibonacci sphere lattice dots
    const dotCount = 560;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const spherePoints: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2;
      const rAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      spherePoints.push({
        x: Math.cos(theta) * rAtY * radius,
        y: y * radius,
        z: Math.sin(theta) * rAtY * radius,
      });
    }

    const tiltX = 0.24;
    const cosTilt = Math.cos(tiltX);
    const sinTilt = Math.sin(tiltX);

    const project = (pt: { x: number; y: number; z: number }, rotY: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = pt.x * cosY - pt.z * sinY;
      const z1 = pt.x * sinY + pt.z * cosY;
      const y2 = pt.y * cosTilt - z1 * sinTilt;
      const z2 = pt.y * sinTilt + z1 * cosTilt;
      return { x: cx + x1, y: cy + y2, z: z2 };
    };

    const draw = () => {
      ctx.clearRect(0, 0, size, size);

      // Subtle outer sphere rim
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle latitude rings
      [-45, 0, 45].forEach((latDeg) => {
        ctx.beginPath();
        let started = false;
        for (let lon = 0; lon <= 360; lon += 6) {
          const p = project(latLonTo3D(latDeg, lon, radius), rotation);
          if (p.z > -10) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });

      // Sphere lattice dots
      for (const pt of spherePoints) {
        const p = project(pt, rotation);
        if (p.z < -radius * 0.2) continue;
        const depth = (p.z + radius) / (2 * radius);
        const alpha = 0.08 + depth * 0.42;
        const r = 0.9 + depth * 1.1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(228, 228, 231, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Great-circle shipping arcs between supply chain hubs
      for (const [iA, iB] of ARCS) {
        const a = latLonTo3D(HUBS[iA].lat, HUBS[iA].lon, radius);
        const b = latLonTo3D(HUBS[iB].lat, HUBS[iB].lon, radius);
        ctx.beginPath();
        let started = false;
        const steps = 28;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const lift = 1 + 0.14 * Math.sin(Math.PI * t);
          const ix = a.x + (b.x - a.x) * t;
          const iy = a.y + (b.y - a.y) * t;
          const iz = a.z + (b.z - a.z) * t;
          const len = Math.sqrt(ix * ix + iy * iy + iz * iz) || 1;
          const p = project(
            {
              x: (ix / len) * radius * lift,
              y: (iy / len) * radius * lift,
              z: (iz / len) * radius * lift,
            },
            rotation
          );
          if (p.z > -15) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      // Hub nodes + subtle labels on front hemisphere
      for (const hub of HUBS) {
        const p = project(latLonTo3D(hub.lat, hub.lon, radius), rotation);
        if (p.z < 10) continue;
        const depth = (p.z + radius) / (2 * radius);

        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 * depth).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        ctx.font = "10px monospace";
        ctx.fillStyle = `rgba(161, 161, 170, ${(0.4 + depth * 0.55).toFixed(2)})`;
        ctx.fillText(hub.label, p.x + 8, p.y + 3);
      }

      rotation += 0.0032;
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative flex items-center justify-center w-full max-w-[500px] aspect-square select-none">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
}
