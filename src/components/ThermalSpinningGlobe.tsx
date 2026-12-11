import React, { useEffect, useRef } from 'react';

const MAP_W = 1024;
const MAP_H = 512;
const SPHERE_SIZE = 400;
const SPHERE_RADIUS = 194;
const ROTATION_PERIOD_SEC = 22;

type LonLat = [number, number];

const CONTINENT_POLYGONS: LonLat[][] = [
  // North & Central America
  [
    [-168, 66],
    [-160, 71],
    [-138, 70],
    [-122, 73],
    [-100, 74],
    [-84, 71],
    [-75, 62],
    [-58, 53],
    [-54, 47],
    [-66, 44],
    [-75, 36],
    [-81, 25],
    [-84, 30],
    [-90, 29],
    [-97, 26],
    [-96, 19],
    [-88, 21],
    [-83, 10],
    [-78, 8],
    [-85, 11],
    [-94, 15],
    [-105, 20],
    [-112, 24],
    [-118, 32],
    [-124, 41],
    [-125, 49],
    [-136, 58],
    [-152, 60],
    [-164, 55],
  ],
  // Caribbean Islands (Cuba / Hispaniola)
  [
    [-84, 22],
    [-76, 20],
    [-74, 20],
    [-78, 22],
  ],
  // Greenland
  [
    [-52, 60],
    [-42, 60],
    [-22, 70],
    [-18, 78],
    [-32, 83],
    [-56, 82],
    [-70, 77],
    [-54, 70],
  ],
  // South America
  [
    [-78, 10],
    [-70, 12],
    [-61, 10],
    [-50, 1],
    [-35, -6],
    [-38, -14],
    [-41, -22],
    [-48, -28],
    [-54, -34],
    [-63, -40],
    [-67, -52],
    [-72, -55],
    [-75, -46],
    [-72, -33],
    [-71, -18],
    [-81, -5],
    [-79, 2],
  ],
  // Europe
  [
    [-9, 37],
    [-9, 43],
    [-2, 43],
    [-5, 48],
    [2, 51],
    [8, 54],
    [5, 60],
    [12, 66],
    [22, 70],
    [32, 70],
    [42, 67],
    [58, 68],
    [60, 55],
    [46, 48],
    [38, 45],
    [29, 41],
    [23, 37],
    [16, 38],
    [12, 44],
    [6, 43],
    [0, 38],
    [-5, 36],
  ],
  // UK & Ireland
  [
    [-6, 50],
    [-5, 58],
    [-1, 58],
    [1, 52],
    [-2, 50],
  ],
  // Africa
  [
    [-17, 15],
    [-13, 28],
    [-6, 36],
    [10, 37],
    [12, 33],
    [24, 32],
    [33, 31],
    [38, 22],
    [43, 12],
    [51, 12],
    [47, 2],
    [40, -10],
    [35, -24],
    [28, -33],
    [19, -35],
    [15, -24],
    [12, -12],
    [9, 4],
    [2, 6],
    [-8, 5],
    [-15, 11],
  ],
  // Madagascar
  [
    [44, -25],
    [47, -25],
    [50, -13],
    [48, -12],
    [44, -18],
  ],
  // Asia & Middle East
  [
    [27, 41],
    [36, 36],
    [35, 30],
    [44, 13],
    [59, 22],
    [56, 27],
    [62, 25],
    [68, 23],
    [77, 8],
    [82, 16],
    [89, 22],
    [97, 16],
    [103, 2],
    [109, 12],
    [108, 21],
    [121, 24],
    [122, 32],
    [119, 39],
    [126, 36],
    [129, 42],
    [140, 52],
    [141, 60],
    [162, 60],
    [175, 65],
    [168, 70],
    [138, 72],
    [104, 77],
    [78, 73],
    [60, 70],
    [58, 55],
    [46, 46],
    [38, 44],
  ],
  // Japan
  [
    [130, 32],
    [134, 34],
    [140, 36],
    [144, 44],
    [141, 45],
    [138, 38],
    [132, 35],
  ],
  // Maritime SE Asia
  [
    [96, 5],
    [104, -5],
    [114, -8],
    [118, -3],
    [110, 1],
    [102, 1],
  ],
  // New Guinea
  [
    [131, -2],
    [141, -3],
    [150, -10],
    [144, -9],
    [134, -5],
  ],
  // Australia
  [
    [114, -22],
    [122, -17],
    [131, -12],
    [136, -15],
    [142, -11],
    [146, -18],
    [153, -27],
    [150, -37],
    [140, -38],
    [131, -32],
    [122, -34],
    [115, -34],
    [114, -27],
  ],
  // New Zealand
  [
    [167, -46],
    [172, -43],
    [178, -37],
    [175, -35],
    [171, -41],
  ],
];

function lonToX(lon: number): number {
  return ((lon + 180) / 360) * MAP_W;
}

function latToY(lat: number): number {
  return ((90 - lat) / 180) * MAP_H;
}

function traceSmoothPolygon(ctx: CanvasRenderingContext2D, poly: LonLat[]): void {
  if (poly.length < 3) return;
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const [lon, lat] = poly[i];
    const [nextLon, nextLat] = poly[(i + 1) % poly.length];
    const x0 = lonToX(lon);
    const y0 = latToY(lat);
    const mx = (x0 + lonToX(nextLon)) * 0.5;
    const my = (y0 + latToY(nextLat)) * 0.5;
    if (i === 0) {
      const [prevLon, prevLat] = poly[poly.length - 1];
      ctx.moveTo((lonToX(prevLon) + x0) * 0.5, (latToY(prevLat) + y0) * 0.5);
    }
    ctx.quadraticCurveTo(x0, y0, mx, my);
  }
  ctx.closePath();
}

function buildThermalWorldBuffer(): Uint8ClampedArray {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = MAP_W;
  mapCanvas.height = MAP_H;
  const ctx = mapCanvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(MAP_W * MAP_H * 4);

  // Match #141414 stage background cleanly so oceans blend seamlessly with no hard black block
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // Build crisp full-spectrum thermal continents on a separate canvas
  const landCanvas = document.createElement('canvas');
  landCanvas.width = MAP_W;
  landCanvas.height = MAP_H;
  const lctx = landCanvas.getContext('2d');

  if (lctx) {
    // 1. Solid white continent silhouettes
    for (const poly of CONTINENT_POLYGONS) {
      traceSmoothPolygon(lctx, poly);
      lctx.fillStyle = '#FFFFFF';
      lctx.fill();
    }

    // 2. Clip and fill full thermal spectrum across ALL continents (top to bottom)
    lctx.globalCompositeOperation = 'source-in';
    const baseGrad = lctx.createLinearGradient(0, 0, MAP_W, MAP_H);
    baseGrad.addColorStop(0, '#C084FC');
    baseGrad.addColorStop(0.25, '#2DD4BF');
    baseGrad.addColorStop(0.5, '#FB7185');
    baseGrad.addColorStop(0.75, '#D9F99D');
    baseGrad.addColorStop(1, '#C084FC');
    lctx.fillStyle = baseGrad;
    lctx.fillRect(0, 0, MAP_W, MAP_H);

    // 3. Multi-center thermal heat blobs distributed across North & South hemispheres
    const thermalBlobs: Array<{ x: number; y: number; r: number; inner: string; mid: string }> = [
      { x: 224, y: 148, r: 120, inner: '#D9F99D', mid: '#FB7185' }, // N. America
      { x: 168, y: 96, r: 90, inner: '#2DD4BF', mid: '#C084FC' }, // Canada
      { x: 320, y: 318, r: 112, inner: '#FB7185', mid: '#C084FC' }, // S. America
      { x: 300, y: 392, r: 80, inner: '#D9F99D', mid: '#2DD4BF' }, // Patagonia / Andes
      { x: 392, y: 66, r: 72, inner: '#2DD4BF', mid: '#A5B4FC' }, // Greenland
      { x: 556, y: 132, r: 88, inner: '#C084FC', mid: '#2DD4BF' }, // Europe
      { x: 572, y: 288, r: 124, inner: '#FB7185', mid: '#D9F99D' }, // Africa
      { x: 578, y: 368, r: 86, inner: '#2DD4BF', mid: '#C084FC' }, // Southern Africa
      { x: 716, y: 144, r: 150, inner: '#D9F99D', mid: '#FB7185' }, // Central Asia
      { x: 816, y: 112, r: 116, inner: '#C084FC', mid: '#2DD4BF' }, // East Asia
      { x: 784, y: 220, r: 92, inner: '#FB7185', mid: '#D9F99D' }, // India / SE Asia
      { x: 892, y: 332, r: 96, inner: '#2DD4BF', mid: '#D9F99D' }, // Australia
      { x: 966, y: 390, r: 60, inner: '#FB7185', mid: '#C084FC' }, // New Zealand
    ];

    lctx.globalCompositeOperation = 'source-atop';
    for (const b of thermalBlobs) {
      const g = lctx.createRadialGradient(b.x, b.y, 8, b.x, b.y, b.r);
      g.addColorStop(0, b.inner);
      g.addColorStop(0.52, b.mid);
      g.addColorStop(1, 'rgba(192, 132, 252, 0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      lctx.fill();
    }

    // 4. Luminous bright thermal coastline inner highlight
    lctx.globalCompositeOperation = 'source-atop';
    for (const poly of CONTINENT_POLYGONS) {
      traceSmoothPolygon(lctx, poly);
      lctx.strokeStyle = 'rgba(238, 242, 255, 0.78)';
      lctx.lineWidth = 5;
      lctx.stroke();
    }

    // Draw subtle coastline aura + full-luminance thermal continents onto main world map
    ctx.save();
    ctx.filter = 'blur(4px)';
    for (const poly of CONTINENT_POLYGONS) {
      traceSmoothPolygon(ctx, poly);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();

    ctx.drawImage(landCanvas, 0, 0);

    // Crisp neon coral-orange perimeter line
    ctx.save();
    for (const poly of CONTINENT_POLYGONS) {
      traceSmoothPolygon(ctx, poly);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  return ctx.getImageData(0, 0, MAP_W, MAP_H).data;
}

interface SphereLut {
  count: number;
  pixelOffset: Int32Array;
  uBase: Int32Array;
  vRow: Int32Array;
  shade: Float32Array;
  edgeAlpha: Float32Array;
}

function buildSphereLut(): SphereLut {
  const maxPixels = SPHERE_SIZE * SPHERE_SIZE;
  const pixelOffset = new Int32Array(maxPixels);
  const uBase = new Int32Array(maxPixels);
  const vRow = new Int32Array(maxPixels);
  const shade = new Float32Array(maxPixels);
  const edgeAlpha = new Float32Array(maxPixels);

  const cx = SPHERE_SIZE * 0.5;
  const cy = SPHERE_SIZE * 0.5;
  const tilt = 0.24;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  let count = 0;
  for (let py = 0; py < SPHERE_SIZE; py++) {
    const ny = (py - cy) / SPHERE_RADIUS;
    for (let px = 0; px < SPHERE_SIZE; px++) {
      const nx = (px - cx) / SPHERE_RADIUS;
      const rSq = nx * nx + ny * ny;
      if (rSq > 1.0) continue;

      const r = Math.sqrt(rSq);
      const nz = Math.sqrt(Math.max(0, 1.0 - rSq));
      const ty = ny * cosT - nz * sinT;
      const tz = ny * sinT + nz * cosT;

      const lat = Math.asin(Math.max(-1, Math.min(1, ty)));
      const lon = Math.atan2(nx, tz);
      const u = Math.floor(((lon / (Math.PI * 2) + 0.5) * MAP_W) % MAP_W);
      const v = Math.max(0, Math.min(MAP_H - 1, Math.floor((0.5 + lat / Math.PI) * (MAP_H - 1))));

      // Full-globe bright illumination with gentle 3D spherical curvature
      const s = 0.82 + 0.18 * Math.pow(nz, 0.5);
      const alpha = Math.max(0, Math.min(1, (1.0 - r) * 68));

      pixelOffset[count] = (py * SPHERE_SIZE + px) * 4;
      uBase[count] = (u + MAP_W) % MAP_W;
      vRow[count] = v * MAP_W;
      shade[count] = s;
      edgeAlpha[count] = alpha;
      count++;
    }
  }

  return { count, pixelOffset, uBase, vRow, shade, edgeAlpha };
}

export const ThermalSpinningGlobe: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Strictly cap render buffer at dpr <= 1.0 for smooth 30fps mobile performance
    canvas.width = SPHERE_SIZE;
    canvas.height = SPHERE_SIZE;

    const worldData = buildThermalWorldBuffer();
    const lut = buildSphereLut();
    const outImg = ctx.createImageData(SPHERE_SIZE, SPHERE_SIZE);
    const out = outImg.data;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawSphereAtTime = (elapsedSec: number) => {
      // Smooth continuous 360deg rotation from left to right (22s per cycle)
      const rotU = Math.floor(((elapsedSec % ROTATION_PERIOD_SEC) / ROTATION_PERIOD_SEC) * MAP_W);

      for (let i = 0; i < lut.count; i++) {
        const dest = lut.pixelOffset[i];
        const u = (lut.uBase[i] - rotU + MAP_W) & (MAP_W - 1);
        const src = (lut.vRow[i] + u) * 4;

        const wr = worldData[src];
        const wg = worldData[src + 1];
        const wb = worldData[src + 2];

        // Keep ocean matching #141414 seamlessly; brighten all continents fully across the sphere
        const isOcean = wr <= 24 && wg <= 24 && wb <= 24;
        if (isOcean) {
          out[dest] = 20;
          out[dest + 1] = 20;
          out[dest + 2] = 20;
        } else {
          const s = lut.shade[i];
          out[dest] = Math.min(255, wr * s);
          out[dest + 1] = Math.min(255, wg * s);
          out[dest + 2] = Math.min(255, wb * s);
        }
        out[dest + 3] = Math.round(255 * lut.edgeAlpha[i]);
      }

      ctx.putImageData(outImg, 0, 0);
    };

    let elapsedSec = 4.2;
    drawSphereAtTime(elapsedSec);

    if (prefersReduced) return;

    let rafId = 0;
    let lastRenderNow = 0;
    let lastTickNow = performance.now();
    const isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        window.innerWidth <= 768 ||
        /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    const frameIntervalMs = isMobile ? 1000 / 18 : 1000 / 28;

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (lastRenderNow === 0 || now - lastRenderNow >= frameIntervalMs) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickNow) * 0.001));
        elapsedSec += dt;
        lastTickNow = now;
        lastRenderNow =
          lastRenderNow === 0 ? now : now - ((now - lastRenderNow) % frameIntervalMs);
        drawSphereAtTime(elapsedSec);
      }
      rafId = requestAnimationFrame(tick);
    };

    const syncVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      if (!rafId) {
        lastRenderNow = 0;
        lastTickNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', syncVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[36%] w-[124%] aspect-square select-none"
    >
      <canvas ref={canvasRef} className="relative h-full w-full rounded-full" />
    </div>
  );
};
