"use client";

import React, { useEffect, useRef, useState } from "react";

interface Hub {
  lat: number;
  lon: number;
  label: string;
  port: string;
  corridor: string;
  ping?: boolean;
}

const HUBS: Hub[] = [
  { lat: 22.5, lon: 114.1, label: "Shenzhen", port: "Yantian Port", corridor: "18d Ocean → Los Angeles", ping: true },
  { lat: 13.1, lon: 80.3, label: "Chennai", port: "Chennai Port", corridor: "26d Ocean → Newark", ping: true },
  { lat: 19.1, lon: 72.9, label: "Mumbai", port: "Nhava Sheva", corridor: "22d Ocean → Rotterdam" },
  { lat: 1.3, lon: 103.8, label: "Singapore", port: "Port of Singapore", corridor: "Transshipment Hub" },
  { lat: 34.0, lon: -118.2, label: "Los Angeles", port: "Port of LA", corridor: "US West 3PL Hub" },
  { lat: 51.9, lon: 4.5, label: "Rotterdam", port: "Port of Rotterdam", corridor: "EU Gateway Hub", ping: true },
  { lat: 10.8, lon: 106.6, label: "Ho Chi Minh", port: "Cat Lai Port", corridor: "21d Ocean → Los Angeles" },
  { lat: 40.7, lon: -74.0, label: "Newark", port: "Port Newark", corridor: "US East 3PL Hub" },
];

const ARCS: [number, number][] = [
  [0, 4], // Shenzhen -> Los Angeles
  [1, 5], // Chennai -> Rotterdam
  [2, 7], // Mumbai -> Newark
  [3, 0], // Singapore -> Shenzhen
  [6, 4], // Ho Chi Minh -> Los Angeles
  [5, 7], // Rotterdam -> Newark
];

// Simplified real-world continent polygons [lon, lat] for accurate 3D dotted landmass rendering
const LAND_POLYGONS: [number, number][][] = [
  // North America
  [
    [-168, 65], [-162, 55], [-140, 60], [-130, 54], [-125, 48], [-124, 40],
    [-117, 32], [-109, 24], [-105, 20], [-95, 16], [-84, 10], [-78, 8],
    [-82, 15], [-88, 21], [-97, 22], [-97, 28], [-90, 29], [-82, 25],
    [-80, 32], [-75, 36], [-70, 42], [-64, 45], [-55, 52], [-64, 60],
    [-78, 63], [-95, 68], [-125, 70], [-156, 71],
  ],
  // Greenland
  [[-52, 60], [-42, 60], [-22, 70], [-20, 81], [-45, 83], [-68, 76], [-56, 68]],
  // South America
  [
    [-78, 9], [-72, 11], [-62, 10], [-50, 1], [-35, -6], [-38, -14],
    [-42, -23], [-52, -33], [-65, -42], [-68, -55], [-74, -52],
    [-72, -36], [-71, -18], [-81, -5], [-79, 2],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [15, 69], [28, 71], [42, 67], [58, 68], [60, 56], [48, 47],
    [38, 45], [29, 41], [23, 37], [15, 38], [12, 44], [5, 43], [-5, 36],
  ],
  // UK & Ireland
  [[-6, 50], [2, 51], [0, 58], [-6, 58], [-8, 53]],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [25, 32], [33, 31],
    [43, 12], [51, 11], [41, -2], [40, -15], [33, -26], [20, -35],
    [15, -26], [12, -12], [9, 4], [-5, 5], [-16, 11],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -13], [44, -16]],
  // Asia (including Middle East, India, China, SE Asia, Siberia)
  [
    [27, 40], [36, 36], [35, 30], [43, 13], [55, 22], [60, 25],
    [68, 24], [72, 20], [77, 8], [80, 13], [88, 22], [94, 21],
    [98, 15], [102, 4], [104, 1], [104, 10], [109, 12], [108, 20],
    [114, 22], [121, 25], [122, 31], [120, 37], [126, 35], [129, 40],
    [135, 44], [141, 53], [160, 60], [176, 66], [160, 70], [120, 73],
    [85, 73], [60, 68], [58, 52], [48, 46], [38, 42],
  ],
  // Japan
  [[130, 31], [136, 34], [141, 38], [145, 44], [140, 43], [135, 36], [130, 33]],
  // Indonesia / Borneo / Philippines
  [[96, 5], [105, -6], [116, -8], [118, -2], [108, 2]],
  [[110, 1], [118, 5], [118, -3], [111, -3]],
  [[120, 18], [126, 12], [125, 6], [120, 12]],
  // Australia
  [
    [114, -22], [122, -17], [131, -12], [136, -12], [142, -11],
    [150, -22], [153, -28], [150, -37], [140, -38], [130, -32],
    [115, -34], [113, -26],
  ],
  // New Zealand
  [[167, -46], [173, -41], [178, -37], [174, -35], [170, -43]],
];

function pointInPolygon(lon: number, lat: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isLand(lon: number, lat: number): boolean {
  for (const poly of LAND_POLYGONS) {
    if (pointInPolygon(lon, lat, poly)) return true;
  }
  return false;
}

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
  const [hoveredHub, setHoveredHub] = useState<{ hub: Hub; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const interactionRef = useRef({
    rotY: -1.45,
    rotX: 0.28,
    velY: 0,
    velX: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    mouseX: -999,
    mouseY: -999,
    hoveredIndex: -1,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 640;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const radius = 264;

    // Generate ultra-dense Fibonacci sphere (~1px gap between adjacent continent dots)
    const totalSamples = 24000;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const landPoints: { x: number; y: number; z: number }[] = [];

    for (let i = 0; i < totalSamples; i++) {
      const yNorm = 1 - (i / (totalSamples - 1)) * 2;
      const latDeg = Math.asin(yNorm) * (180 / Math.PI);
      const theta = goldenAngle * i;
      const lonRad = ((theta % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const lonDeg = lonRad * (180 / Math.PI);

      if (isLand(lonDeg, latDeg)) {
        landPoints.push(latLonTo3D(latDeg, lonDeg, radius));
      }
    }

    const project = (pt: { x: number; y: number; z: number }, rotY: number, rotX: number) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const x1 = pt.x * cosY - pt.z * sinY;
      const z1 = pt.x * sinY + pt.z * cosY;
      const y2 = pt.y * cosX - z1 * sinX;
      const z2 = pt.y * sinX + z1 * cosX;
      return { x: cx + x1, y: cy + y2, z: z2 };
    };

    let animId = 0;
    let time = 0;

    const draw = () => {
      time += 0.016;
      const state = interactionRef.current;

      // Smooth physics momentum + gentle auto-rotation when idle
      if (!state.isDragging) {
        state.rotY += state.velY;
        state.rotX = Math.max(-0.85, Math.min(0.85, state.rotX + state.velX));
        state.velY *= 0.94;
        state.velX *= 0.92;
        if (state.hoveredIndex === -1 && Math.abs(state.velY) < 0.0025) {
          state.rotY += 0.0024;
        }
      }

      ctx.clearRect(0, 0, size, size);

      // Deep dark globe body fill + subtle rim
      const grad = ctx.createRadialGradient(cx - 55, cy - 55, 25, cx, cy, radius);
      grad.addColorStop(0, "rgba(24, 24, 27, 0.55)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0.95)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle latitude & longitude wireframe graticule
      [-45, 0, 45].forEach((latDeg) => {
        ctx.beginPath();
        let started = false;
        for (let lon = -180; lon <= 180; lon += 6) {
          const p = project(latLonTo3D(latDeg, lon, radius), state.rotY, state.rotX);
          if (p.z > 0) {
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
        ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });

      // Real continent micro-dots (~1px radius crisp halftone)
      for (const pt of landPoints) {
        const p = project(pt, state.rotY, state.rotX);
        if (p.z < -15) continue;
        const depth = Math.max(0, (p.z + 15) / (radius + 15));
        const alpha = 0.16 + depth * 0.74;
        const r = 0.65 + depth * 0.45;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(228, 228, 231, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // 3D Shipping Arcs + Animated Moving Cargo Pulses
      ARCS.forEach(([iA, iB], arcIdx) => {
        const a = latLonTo3D(HUBS[iA].lat, HUBS[iA].lon, radius);
        const b = latLonTo3D(HUBS[iB].lat, HUBS[iB].lon, radius);
        const steps = 36;
        const arcPts: { x: number; y: number; z: number }[] = [];

        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const lift = 1 + 0.15 * Math.sin(Math.PI * t);
          const ix = a.x + (b.x - a.x) * t;
          const iy = a.y + (b.y - a.y) * t;
          const iz = a.z + (b.z - a.z) * t;
          const len = Math.sqrt(ix * ix + iy * iy + iz * iz) || 1;
          arcPts.push(
            project(
              {
                x: (ix / len) * radius * lift,
                y: (iy / len) * radius * lift,
                z: (iz / len) * radius * lift,
              },
              state.rotY,
              state.rotX
            )
          );
        }

        // Base arc line
        ctx.beginPath();
        let started = false;
        for (const p of arcPts) {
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
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Moving cargo light pulse along the arc
        const pulsePos = ((time * 0.32 + arcIdx * 0.19) % 1) * steps;
        const idx = Math.floor(pulsePos);
        const pPulse = arcPts[idx];
        if (pPulse && pPulse.z > 0) {
          // Short bright trail
          ctx.beginPath();
          for (let k = Math.max(0, idx - 4); k <= idx; k++) {
            const tp = arcPts[k];
            if (tp && tp.z > 0) {
              if (k === Math.max(0, idx - 4)) ctx.moveTo(tp.x, tp.y);
              else ctx.lineTo(tp.x, tp.y);
            }
          }
          ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pPulse.x, pPulse.y, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }
      });

      // Hub nodes + Radar ping rings + Hover hit-detection
      let closestIdx = -1;
      let closestDist = 16;
      let closestPos = { x: 0, y: 0 };

      HUBS.forEach((hub, idx) => {
        const p = project(latLonTo3D(hub.lat, hub.lon, radius), state.rotY, state.rotX);
        if (p.z < 5) return;

        const dx = state.mouseX - p.x;
        const dy = state.mouseY - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
          closestPos = { x: p.x, y: p.y };
        }

        const isHovered = state.hoveredIndex === idx;

        // Expanding monochrome radar ping ring
        if (hub.ping || isHovered) {
          const phase = (time * 0.75 + idx * 0.35) % 1;
          const pingR = 4 + phase * 16;
          const pingAlpha = (1 - phase) * (isHovered ? 0.55 : 0.32);
          ctx.beginPath();
          ctx.arc(p.x, p.y, pingR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${pingAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Hub core dot
        ctx.beginPath();
        ctx.arc(p.x, p.y, isHovered ? 4 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        // Crisp hub label
        ctx.font = isHovered ? "600 11px monospace" : "10px monospace";
        ctx.fillStyle = isHovered ? "#ffffff" : "rgba(161, 161, 170, 0.85)";
        ctx.fillText(hub.label, p.x + 8, p.y + 3);
      });

      if (closestIdx !== state.hoveredIndex) {
        state.hoveredIndex = closestIdx;
        if (closestIdx >= 0) {
          setHoveredHub({ hub: HUBS[closestIdx], x: closestPos.x, y: closestPos.y });
        } else {
          setHoveredHub(null);
        }
      } else if (closestIdx >= 0) {
        setHoveredHub({ hub: HUBS[closestIdx], x: closestPos.x, y: closestPos.y });
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = 640 / rect.width;
    const scaleY = 640 / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const s = interactionRef.current;
    s.isDragging = true;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.velY = 0;
    s.velX = 0;
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = interactionRef.current;
    const pt = toCanvasCoords(e);
    s.mouseX = pt.x;
    s.mouseY = pt.y;

    if (s.isDragging) {
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.rotY += dx * 0.0065;
      s.rotX = Math.max(-0.85, Math.min(0.85, s.rotX + dy * 0.005));
      s.velY = dx * 0.0022;
      s.velX = dy * 0.0015;
    }
  };

  const handlePointerUp = () => {
    interactionRef.current.isDragging = false;
    setDragging(false);
  };

  const handlePointerLeave = () => {
    const s = interactionRef.current;
    s.isDragging = false;
    s.mouseX = -999;
    s.mouseY = -999;
    s.hoveredIndex = -1;
    setDragging(false);
    setHoveredHub(null);
  };

  return (
    <div className="relative flex items-center justify-center w-full max-w-[640px] aspect-square select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={`w-full h-full touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      />

      {/* Interactive Hub Hover Tooltip */}
      {hoveredHub && !dragging && (
        <div
          className="pointer-events-none absolute z-20 px-3 py-2 rounded-md bg-[#0A0A0A]/95 border border-zinc-800 shadow-2xl text-[11px] whitespace-nowrap"
          style={{
            left: `${Math.min(72, Math.max(12, (hoveredHub.x / 640) * 100))}%`,
            top: `${Math.max(8, (hoveredHub.y / 640) * 100 - 12)}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="font-semibold text-white">{hoveredHub.hub.port}</div>
          <div className="font-mono text-zinc-400 text-[10px] mt-0.5">
            {hoveredHub.hub.corridor}
          </div>
        </div>
      )}
    </div>
  );
}
