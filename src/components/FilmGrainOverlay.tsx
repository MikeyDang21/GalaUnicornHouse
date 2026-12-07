import React, { useEffect, useState } from 'react';

/**
 * Generates a crisp, fine-grained monochrome analog film-grain data URL
 * once on mount and overlays it across the viewport at opacity 0.11.
 */
export const FilmGrainOverlay: React.FC<{ opacity?: number }> = ({ opacity = 0.11 }) => {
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

    // Fine monochrome silver-halide noise distribution
    for (let i = 0; i < data.length; i += 4) {
      // Quasi-Gaussian approximation via sum of two uniforms
      const n = ((Math.random() + Math.random()) * 0.5) * 255;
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
      className="pointer-events-none fixed inset-0 z-40 select-none"
      style={{
        opacity,
        backgroundImage: `url(${grainUrl})`,
        backgroundRepeat: 'repeat',
        backgroundSize: '180px 180px',
        mixBlendMode: 'overlay',
      }}
    />
  );
};
