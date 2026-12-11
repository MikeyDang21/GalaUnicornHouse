import React, { useEffect, useState } from 'react';

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  );
}

/**
 * Generates a crisp analog silver-halide noise texture tile once on mount
 * and animates it via GPU-composited stepped translate3d jumps.
 * Uses mix-blend-mode: overlay so pure white/dark UI typography stays crisp.
 * On mobile, bakes the faint 3px scanline directly into the 180px grayscale tile
 * to eliminate the extra full-screen DOM layer and reduce compositor passes.
 */
export const FilmGrainOverlay: React.FC<{ opacity?: number }> = ({ opacity = 0.18 }) => {
  const [grainUrl, setGrainUrl] = useState<string>('');
  const [isMobile] = useState<boolean>(() => isMobileViewport());

  useEffect(() => {
    const size = isMobile ? 180 : 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    // Higher-contrast monochrome CRT static / analog TV snow distribution
    for (let y = 0; y < size; y++) {
      const scanlineBoost = isMobile && y % 3 === 0 ? 10 : 0;
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const base = Math.random();
        const n =
          base > 0.72
            ? 215 + Math.random() * 40
            : base < 0.28
              ? Math.random() * 45
              : 100 + Math.random() * 55;
        const finalN = scanlineBoost ? Math.min(255, n + scanlineBoost) : n;
        data[i] = finalN;
        data[i + 1] = finalN;
        data[i + 2] = finalN;
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    setGrainUrl(canvas.toDataURL('image/png'));
  }, [isMobile]);

  if (!grainUrl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      style={{ opacity, mixBlendMode: 'overlay', contain: 'strict' }}
    >
      {/* Oversized static grain layer shifting continuously via GPU translate3d */}
      <div
        className="tv-static-grain absolute -inset-[96px]"
        style={{
          backgroundImage: `url(${grainUrl})`,
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />
      {/* Ultra-faint horizontal CRT scanline texture (desktop only; baked into mobile tile) */}
      {!isMobile && (
        <div
          className="absolute inset-0 opacity-[0.28]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 1px, transparent 1px, transparent 3px)',
          }}
        />
      )}
    </div>
  );
};
