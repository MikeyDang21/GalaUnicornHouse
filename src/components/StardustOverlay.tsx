import React from 'react';

export interface StardustParticleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  opLow: number;
  opHigh: number;
  dx: number;
  dy: number;
  duration: number;
  delay: number;
  color: string;
}

const DUST_COLORS = ['#FFFFFF', '#E0F2FE', '#FDE68A', '#FBCFE8', '#DDD6FE'];

/**
 * 30 deterministic drifting & twinkling stardust particles (1.5px - 3.5px)
 * floating softly in front of the diagonal thermal wave backdrop across all slides.
 */
export const STARDUST_PARTICLES: StardustParticleSpec[] = Array.from(
  { length: 30 },
  (_, i) => {
    const sx = ((i * 37 + 11) % 94) + 3;
    const sy = ((i * 53 + 17) % 92) + 4;
    const size = Number((1.5 + ((i * 7) % 5) * 0.5).toFixed(1)); // 1.5px .. 3.5px
    const opLow = Number((0.25 + (i % 3) * 0.06).toFixed(2));
    const opHigh = Number((0.62 + (i % 4) * 0.075).toFixed(2)); // up to 0.85
    const dx = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 5);
    const dy = -(12 + (i % 5) * 4);
    const duration = Number((4.6 + (i % 6) * 0.7).toFixed(1));
    const delay = Number((-(i % 7) * 0.85).toFixed(2));
    return {
      id: i,
      x: sx,
      y: sy,
      size,
      opLow,
      opHigh,
      dx,
      dy,
      duration,
      delay,
      color: DUST_COLORS[i % DUST_COLORS.length],
    };
  }
);

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  );
}

export const StardustOverlay: React.FC<{ className?: string }> = ({ className = '' }) => {
  const isMobile = isMobileViewport();
  const particles = isMobile ? STARDUST_PARTICLES.slice(0, 14) : STARDUST_PARTICLES;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[12] overflow-hidden select-none ${className}`}
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className="stardust-drift absolute rounded-full"
          style={
            {
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow:
                !isMobile && p.size >= 2.5 ? `0 0 ${Math.round(p.size * 2.2)}px ${p.color}` : 'none',
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--dust-op-low': String(p.opLow),
              '--dust-op-high': String(p.opHigh),
              '--dust-dx': `${p.dx}px`,
              '--dust-dy': `${p.dy}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
