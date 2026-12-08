import React, { useEffect, useState } from 'react';

/**
 * Generates a crisp analog silver-halide noise texture tile once on mount
 * and animates it via GPU-composited stepped translate3d jumps to create a
 * soft, authentic vintage CRT / old-TV static shimmer without JS frame overhead.
 */
export const FilmGrainOverlay: React.FC<{ opacity?: number }> = ({ opacity = 0.18 }) => {
  const [grainUrl, setGrainUrl] = useState<string>('');

  useEffect(() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    // Higher-contrast monochrome CRT static / analog TV snow distribution
    for (let i = 0; i < data.length; i += 4) {
      const base = Math.random();
      const n = base > 0.72 ? 215 + Math.random() * 40 : base < 0.28 ? Math.random() * 45 : 100 + Math.random() * 55;
      data[i] = n;
      data[i + 1] = n;
      data[i + 2] = n;
      data[i + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
    setGrainUrl(canvas.toDataURL('image/png'));
  }, []);

  if (!grainUrl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      style={{ opacity, mixBlendMode: 'overlay' }}
    >
      {/* Oversized static grain layer shifting continuously like vintage CRT snow */}
      <div
        className="tv-static-grain absolute -inset-[96px]"
        style={{
          backgroundImage: `url(${grainUrl})`,
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />
      {/* Ultra-faint horizontal CRT scanline texture */}
      <div
        className="absolute inset-0 opacity-[0.28]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 1px, transparent 1px, transparent 3px)',
        }}
      />
    </div>
  );
};
