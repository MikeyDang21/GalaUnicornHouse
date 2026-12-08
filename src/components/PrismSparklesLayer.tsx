import React, { useId } from 'react';

export interface PrismStarSpec {
  id: string;
  /** Left position in % */
  x: number;
  /** Top position in % */
  y: number;
  /** Visual width in px (rendered height is 1.64x for tall, sleek non-flaring Spotify 2026 cross-star rays) */
  width: number;
  dx: number;
  dy: number;
  duration: number;
  delay: number;
}

/**
 * Sleek, elongated 4-point cross-star curve (viewBox 0 0 100 164, center 50,82)
 * Tight pinched waist so arms stay narrow and needle-sharp instead of flaring wide.
 */
export const PRISM_STAR_SVG_PATH =
  'M50 0 C51.4 64, 57.5 80, 100 82 C57.5 84, 51.4 100, 50 164 C48.6 100, 42.5 84, 0 82 C42.5 80, 48.6 64, 50 0 Z';

/** 5 smaller elongated Foil-Prism stars drifting in dark backdrop around heading & thermal corners */
export const PRISM_BG_STARS: PrismStarSpec[] = [
  { id: 'bg-1', x: 14, y: 21, width: 17, dx: 5, dy: -8, duration: 4.1, delay: -0.6 },
  { id: 'bg-2', x: 89, y: 15, width: 20, dx: -6, dy: 7, duration: 4.6, delay: -1.8 },
  { id: 'bg-3', x: 91, y: 31, width: 15, dx: 4, dy: -9, duration: 3.8, delay: -2.4 },
  { id: 'bg-4', x: 9, y: 63, width: 18, dx: 6, dy: 8, duration: 4.4, delay: -3.1 },
  { id: 'bg-5', x: 20, y: 81, width: 21, dx: -4, dy: -6, duration: 4.9, delay: -0.3 },
];

/** 3 large elongated 3D Foil-Prism stars overlapping Foil Pack & Card edges (top-right, left edge, bottom-right) */
export const PRISM_FG_CARD_STARS: PrismStarSpec[] = [
  { id: 'card-tr', x: 96, y: 12, width: 44, dx: 4, dy: -7, duration: 4.1, delay: -0.7 },
  { id: 'card-lm', x: 2, y: 49, width: 48, dx: -5, dy: 8, duration: 4.7, delay: -2.0 },
  { id: 'card-br', x: 94, y: 88, width: 52, dx: -5, dy: -7, duration: 5.2, delay: -2.8 },
];

/** 3 large elongated 3D Foil-Prism stars framing Slide 4 projects list container */
export const PRISM_FG_LIST_STARS: PrismStarSpec[] = [
  { id: 'list-tr', x: 89, y: 22, width: 42, dx: -5, dy: 7, duration: 4.6, delay: -1.7 },
  { id: 'list-lm', x: 5, y: 56, width: 46, dx: 4, dy: -8, duration: 4.1, delay: -2.4 },
  { id: 'list-br', x: 90, y: 81, width: 50, dx: -6, dy: -7, duration: 5.2, delay: -1.1 },
];

interface PrismSparklesLayerProps {
  layer: 'background' | 'foreground';
  variant?: 'card' | 'list';
  className?: string;
}

export const PrismSparklesLayer: React.FC<PrismSparklesLayerProps> = ({
  layer,
  variant = 'card',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const isForeground = layer === 'foreground';
  const stars = isForeground
    ? variant === 'list'
      ? PRISM_FG_LIST_STARS
      : PRISM_FG_CARD_STARS
    : PRISM_BG_STARS;

  const rainbowBoldGradId = `prism-rainbow-bold-${uid}`;
  const rainbowInnerGradId = `prism-rainbow-inner-${uid}`;
  const foilBodyGradId = `prism-foil-body-${uid}`;
  const hubGlowId = `prism-hub-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none ${
        isForeground ? 'z-30 overflow-visible' : 'z-[2] overflow-hidden'
      } ${className}`}
      style={isForeground ? { transform: 'translateZ(28px)' } : undefined}
    >
      {/* Saturated 7-Color Rainbow Borders + Foil Pack Holographic Body Palette */}
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          {/* Deeply Saturated 7-Color Rainbow Border (Red-Magenta -> Orange -> Yellow -> Green -> Cyan -> Indigo -> Violet) */}
          <linearGradient id={rainbowBoldGradId} x1="6%" y1="4%" x2="94%" y2="96%">
            <stop offset="0%" stopColor="#FF0055" />
            <stop offset="17%" stopColor="#FF7A00" />
            <stop offset="33%" stopColor="#FFE600" />
            <stop offset="50%" stopColor="#00E676" />
            <stop offset="67%" stopColor="#00D4FF" />
            <stop offset="84%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#D946EF" />
          </linearGradient>

          {/* Counter-angled Saturated 7-Color Rainbow Inner Border */}
          <linearGradient id={rainbowInnerGradId} x1="94%" y1="6%" x2="6%" y2="94%">
            <stop offset="0%" stopColor="#00D4FF" />
            <stop offset="17%" stopColor="#00E676" />
            <stop offset="34%" stopColor="#FFE600" />
            <stop offset="52%" stopColor="#FF7A00" />
            <stop offset="68%" stopColor="#FF0055" />
            <stop offset="84%" stopColor="#D946EF" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>

          {/* Foil Pack Holographic Body (#FFFFFF -> #52E3F4 -> #73EED1 -> #F9DFB3 -> #F495DF -> #B4A7FB) */}
          <linearGradient id={foilBodyGradId} x1="15%" y1="8%" x2="85%" y2="92%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="22%" stopColor="#52E3F4" />
            <stop offset="45%" stopColor="#73EED1" />
            <stop offset="66%" stopColor="#F9DFB3" />
            <stop offset="84%" stopColor="#F495DF" />
            <stop offset="100%" stopColor="#B4A7FB" />
          </linearGradient>

          <radialGradient id={hubGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.98)" />
            <stop offset="55%" stopColor="rgba(228, 236, 245, 0.45)" />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
        </defs>
      </svg>

      {stars.map((star) => {
        const height = Math.round(star.width * 1.64);
        return (
          <svg
            key={star.id}
            viewBox="0 0 100 164"
            className="prism-star-float absolute"
            style={
              {
                left: `${star.x}%`,
                top: `${star.y}%`,
                width: `${star.width}px`,
                height: `${height}px`,
                marginLeft: `${-star.width / 2}px`,
                marginTop: `${-height / 2}px`,
                animationDuration: `${star.duration}s`,
                animationDelay: `${star.delay}s`,
                filter: isForeground
                  ? 'drop-shadow(0 4px 14px rgba(0, 212, 255, 0.58)) drop-shadow(0 0 8px rgba(255, 0, 85, 0.35))'
                  : 'drop-shadow(0 2px 8px rgba(0, 212, 255, 0.48))',
                '--star-dx': `${star.dx}px`,
                '--star-dy': `${star.dy}px`,
              } as React.CSSProperties
            }
          >
            {/* Outer Saturated 7-Color Rainbow Shell (thick razor-sharp outer rainbow frame) */}
            <path d={PRISM_STAR_SVG_PATH} fill={`url(#${rainbowBoldGradId})`} />

            {/* Inner 78% Foil Pack Holographic Body + Bold Inner Rainbow Border */}
            <g transform="translate(50 82) scale(0.78) translate(-50 -82)">
              <path
                d={PRISM_STAR_SVG_PATH}
                fill={`url(#${foilBodyGradId})`}
                stroke={`url(#${rainbowInnerGradId})`}
                strokeWidth="3.8"
                strokeLinejoin="miter"
                strokeMiterlimit="10"
              />
              {/* 4 Sculpted 3D Bevel Quadrants matching Mylar Foil Pack sheen */}
              <path
                d="M50 0 L50 82 L0 82 C42.5 80, 48.6 64, 50 0 Z"
                fill="rgba(255, 255, 255, 0.36)"
              />
              <path
                d="M50 0 C51.4 64, 57.5 80, 100 82 L50 82 Z"
                fill="rgba(249, 223, 179, 0.28)"
              />
              <path
                d="M0 82 L50 82 L50 164 C48.6 100, 42.5 84, 0 82 Z"
                fill="rgba(82, 227, 244, 0.24)"
              />
              <path
                d="M50 82 L100 82 C57.5 84, 51.4 100, 50 164 Z"
                fill="rgba(180, 167, 251, 0.36)"
              />

              {/* Bold Nested 54% Inner Rainbow Star Border inside the Foil Body */}
              <g transform="translate(50 82) scale(0.54) translate(-50 -82)">
                <path
                  d={PRISM_STAR_SVG_PATH}
                  fill="rgba(255, 255, 255, 0.26)"
                  stroke={`url(#${rainbowBoldGradId})`}
                  strokeWidth="5.2"
                  strokeLinejoin="miter"
                  strokeMiterlimit="10"
                />
              </g>

              {/* Crisp specular ridge spines along vertical & horizontal axes */}
              <path
                d="M50 6 L50 158 M5 82 L95 82"
                stroke="rgba(255, 255, 255, 0.94)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <ellipse cx="50" cy="82" rx="7" ry="11" fill={`url(#${hubGlowId})`} />
            </g>
          </svg>
        );
      })}
    </div>
  );
};
