import React, { useId } from 'react';

export interface PrismStarSpec {
  id: string;
  /** Left position in % */
  x: number;
  /** Top position in % */
  y: number;
  /** Sparkle horizontal span in px (rendered vertical height is 1.8x for tall razor-sharp Spotify Wrapped rays) */
  width: number;
  /** Subtle organic tilt angle in degrees */
  rotate: number;
  dx: number;
  dy: number;
  duration: number;
  delay: number;
  minOpacity: number;
}

/**
 * Custom SVG 4-point Spotify Wrapped Sparkle Path (star body coords 0..100 x 0..180, center 50,90):
 * - Top & bottom rays are long, slender, and razor-sharp
 * - Left & right rays are shorter and horizontally symmetrical
 * - Center waist curves smoothly inward (concave) with absolute zero rounded tips
 */
export const PRISM_STAR_SVG_PATH =
  'M50 0 C51.2 68, 56 87, 100 90 C56 93, 51.2 112, 50 180 C48.8 112, 44 93, 0 90 C44 87, 48.8 68, 50 0 Z';

/** Small & medium sparkle stars organically distributed in dark areas around heading & margins */
export const PRISM_BG_STARS: PrismStarSpec[] = [
  { id: 'bg-1', x: 17, y: 24, width: 22, rotate: -7, dx: 6, dy: -9, duration: 4.1, delay: -0.8, minOpacity: 0.72 },
  { id: 'bg-2', x: 89, y: 14, width: 17, rotate: 5, dx: -7, dy: 8, duration: 4.6, delay: -2.1, minOpacity: 0.68 },
  { id: 'bg-3', x: 92, y: 31, width: 23, rotate: -4, dx: 6, dy: -9, duration: 4.3, delay: -3.4, minOpacity: 0.75 },
  { id: 'bg-4', x: 9, y: 59, width: 15, rotate: 9, dx: 7, dy: 8, duration: 4.9, delay: -1.4, minOpacity: 0.68 },
  { id: 'bg-5', x: 23, y: 81, width: 19, rotate: -6, dx: -6, dy: -8, duration: 5.1, delay: -2.6, minOpacity: 0.72 },
  { id: 'bg-6', x: 79, y: 74, width: 13, rotate: 11, dx: 5, dy: -7, duration: 3.9, delay: -1.9, minOpacity: 0.65 },
];

/** Multi-scale large focal & medium/small accent sparkles overlapping card & foil pouch borders */
export const PRISM_FG_CARD_STARS: PrismStarSpec[] = [
  { id: 'card-tr', x: 94, y: 12, width: 44, rotate: -3, dx: 8, dy: -11, duration: 3.7, delay: -0.6, minOpacity: 0.85 },
  { id: 'card-lm', x: 2, y: 47, width: 50, rotate: 4, dx: -9, dy: 11, duration: 4.2, delay: -1.9, minOpacity: 0.88 },
  { id: 'card-mr', x: 97, y: 58, width: 24, rotate: -8, dx: 6, dy: -8, duration: 4.5, delay: -2.8, minOpacity: 0.78 },
  { id: 'card-ll', x: 5, y: 76, width: 16, rotate: 6, dx: -6, dy: 7, duration: 3.9, delay: -1.3, minOpacity: 0.76 },
  { id: 'card-br', x: 91, y: 89, width: 54, rotate: 2, dx: -8, dy: -12, duration: 4.4, delay: -2.5, minOpacity: 0.9 },
];

/** Multi-scale sparkles framing Slide 4 projects list organically */
export const PRISM_FG_LIST_STARS: PrismStarSpec[] = [
  { id: 'list-tr', x: 89, y: 21, width: 44, rotate: -4, dx: -8, dy: 10, duration: 3.8, delay: -1.2, minOpacity: 0.85 },
  { id: 'list-lm', x: 5, y: 56, width: 48, rotate: 3, dx: 8, dy: -11, duration: 4.3, delay: -2.4, minOpacity: 0.88 },
  { id: 'list-mr', x: 93, y: 49, width: 23, rotate: 8, dx: -6, dy: -8, duration: 4.0, delay: -0.7, minOpacity: 0.78 },
  { id: 'list-br', x: 86, y: 82, width: 50, rotate: -2, dx: -8, dy: -11, duration: 4.6, delay: -3.1, minOpacity: 0.88 },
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

  const rainbowShellGradId = `sparkle-rainbow-shell-${uid}`;
  const metallicCoreGradId = `sparkle-metal-core-${uid}`;
  const centerHubGradId = `sparkle-center-hub-${uid}`;
  const crispGlowFilterId = `sparkle-crisp-glow-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none ${
        isForeground ? 'z-30 overflow-visible' : 'z-[2] overflow-hidden'
      } ${className}`}
      style={isForeground ? { transform: 'translateZ(28px)' } : undefined}
    >
      {/* Thick Solid 5-Color Spotify Rainbow Rim + 3D Silver-Ice Metallic Core */}
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          {/* Minimal crisp Gaussian halo so outer edges stay razor-sharp without haze */}
          <filter id={crispGlowFilterId} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="1.6" />
          </filter>

          {/* Thick Solid 5-Color Spotify Holographic Rainbow Border:
              Deep Blue (#1D4ED8) -> Cyan (#06B6D4) -> Bright Lime (#D9F99D) -> Coral (#FB7185) -> Electric Purple (#9333EA) */}
          <linearGradient id={rainbowShellGradId} x1="10%" y1="6%" x2="90%" y2="94%">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="25%" stopColor="#06B6D4" />
            <stop offset="50%" stopColor="#D9F99D" />
            <stop offset="76%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#9333EA" />
          </linearGradient>

          {/* 3D Sculpted Silver-Ice Blue Core (#FFFFFF -> #BAE6FD -> #60A5FA) */}
          <linearGradient id={metallicCoreGradId} x1="18%" y1="10%" x2="82%" y2="90%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="48%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>

          {/* Bright White Center Ridge Glow */}
          <radialGradient id={centerHubGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="55%" stopColor="#BAE6FD" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      {stars.map((star) => {
        const boxW = Math.round(star.width * 1.36);
        const boxH = Math.round(star.width * 2.32);

        return (
          <div
            key={star.id}
            className="prism-star-float absolute"
            style={
              {
                left: `${star.x}%`,
                top: `${star.y}%`,
                width: `${boxW}px`,
                height: `${boxH}px`,
                marginLeft: `${-boxW / 2}px`,
                marginTop: `${-boxH / 2}px`,
                animationDuration: `${star.duration}s`,
                animationDelay: `${star.delay}s`,
                '--star-rot': `${star.rotate}deg`,
                '--star-dx': `${star.dx}px`,
                '--star-dy': `${star.dy}px`,
                '--star-op-min': `${star.minOpacity}`,
              } as React.CSSProperties
            }
          >
            <svg viewBox="-18 -26 136 232" className="h-full w-full overflow-visible">
              {/* Subtle tight crisp outer prism rim glow (stdDeviation=1.6, zero blurriness) */}
              <path
                d={PRISM_STAR_SVG_PATH}
                fill={`url(#${rainbowShellGradId})`}
                filter={`url(#${crispGlowFilterId})`}
                opacity={isForeground ? '0.45' : '0.32'}
              />

              {/* Layer 1: Thick Solid 5-Color Rainbow Holographic Shell (razor-sharp outer border) */}
              <path
                d={PRISM_STAR_SVG_PATH}
                fill={`url(#${rainbowShellGradId})`}
                stroke={`url(#${rainbowShellGradId})`}
                strokeWidth={isForeground ? '2.8' : '2.0'}
                strokeLinejoin="miter"
                strokeMiterlimit="8"
              />

              {/* Layer 2: Molded 3D Metallic Silver-Ice Core (#FFFFFF -> #BAE6FD -> #60A5FA) inside thick rainbow rim */}
              <g transform="translate(50 90) scale(0.79) translate(-50 -90)">
                <path
                  d={PRISM_STAR_SVG_PATH}
                  fill={`url(#${metallicCoreGradId})`}
                  stroke="rgba(255, 255, 255, 0.72)"
                  strokeWidth="0.9"
                  strokeLinejoin="miter"
                  strokeMiterlimit="8"
                />

                {/* Crisp 3D cast facets inside metallic core */}
                <path
                  d="M50 0 L50 90 L0 90 C44 87, 48.8 68, 50 0 Z"
                  fill="#FFFFFF"
                  opacity="0.58"
                />
                <path
                  d="M50 90 L100 90 C56 93, 51.2 112, 50 180 Z"
                  fill="#1D4ED8"
                  opacity="0.34"
                />
                <path
                  d="M50 0 C51.2 68, 56 87, 100 90 L50 90 Z"
                  fill="#60A5FA"
                  opacity="0.28"
                />

                {/* Crisp specular ridge spines + bright center core */}
                <path
                  d="M50 8 L50 172 M8 90 L92 90"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  strokeOpacity="0.94"
                  strokeLinecap="round"
                />
                <ellipse cx="50" cy="90" rx="9" ry="15" fill={`url(#${centerHubGradId})`} />
              </g>
            </svg>
          </div>
        );
      })}
    </div>
  );
};
