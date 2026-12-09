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

/** Multi-scale sparkles framing Slide 4 projects list cleanly in upper and lower margins without covering Play buttons */
export const PRISM_FG_LIST_STARS: PrismStarSpec[] = [
  { id: 'list-tr', x: 89, y: 20, width: 44, rotate: -4, dx: -8, dy: 10, duration: 3.8, delay: -1.2, minOpacity: 0.85 },
  { id: 'list-tl', x: 11, y: 25, width: 28, rotate: 5, dx: 7, dy: -8, duration: 4.3, delay: -2.4, minOpacity: 0.82 },
  { id: 'list-bl', x: 14, y: 78, width: 32, rotate: -6, dx: 6, dy: 8, duration: 4.1, delay: -0.9, minOpacity: 0.8 },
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

  const rainbowOuterGradId = `sparkle-rainbow-outer-${uid}`;
  const rainbowInnerGradId = `sparkle-rainbow-inner-${uid}`;
  const whiteGlossBaseGradId = `sparkle-white-gloss-${uid}`;
  const whiteGlossSheenGradId = `sparkle-white-sheen-${uid}`;
  const innerCoreClipId = `sparkle-inner-core-clip-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none ${
        isForeground ? 'z-30 overflow-visible' : 'z-[2] overflow-hidden'
      } ${className}`}
      style={isForeground && variant === 'card' ? { transform: 'translateZ(28px)' } : undefined}
    >
      {/* Thick Multi-Band Rainbow Borders + Seamless Ultra-Glossy White Flat Core */}
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          {/* Outer Thick Rainbow Rim */}
          <linearGradient id={rainbowOuterGradId} x1="6%" y1="4%" x2="94%" y2="96%">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="24%" stopColor="#00E5FF" />
            <stop offset="50%" stopColor="#D9F99D" />
            <stop offset="76%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#9333EA" />
          </linearGradient>

          {/* Second Inner Thick Rainbow Rim (phase-shifted prism band for rich layered border) */}
          <linearGradient id={rainbowInnerGradId} x1="94%" y1="6%" x2="6%" y2="94%">
            <stop offset="0%" stopColor="#9333EA" />
            <stop offset="25%" stopColor="#FB7185" />
            <stop offset="50%" stopColor="#FDE047" />
            <stop offset="75%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>

          {/* Gleaming Glossy White 3D Base Gradient (luminous white center + subtle cool pearl-ice lower bevel) */}
          <linearGradient id={whiteGlossBaseGradId} x1="16%" y1="10%" x2="88%" y2="90%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="52%" stopColor="#FFFFFF" />
            <stop offset="76%" stopColor="#EEF5FF" />
            <stop offset="92%" stopColor="#D4E4FA" />
            <stop offset="100%" stopColor="#AECBFA" />
          </linearGradient>

          {/* Soft Feathered Liquid-Gloss Sheen (smooth specular sheen across upper white surface) */}
          <linearGradient id={whiteGlossSheenGradId} x1="10%" y1="5%" x2="85%" y2="85%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="72%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          <clipPath id={innerCoreClipId}>
            <path d={PRISM_STAR_SVG_PATH} />
          </clipPath>
        </defs>
      </svg>

      {stars.map((star) => {
        const boxW = Math.round(star.width * 1.44);
        const boxH = Math.round(star.width * 2.42);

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
            <svg viewBox="-22 -30 144 240" className="h-full w-full overflow-visible">
              {/* Layer 1: Thick Outer Rainbow Border */}
              <path
                d={PRISM_STAR_SVG_PATH}
                fill={`url(#${rainbowOuterGradId})`}
                stroke={`url(#${rainbowOuterGradId})`}
                strokeWidth={isForeground ? '4.4' : '3.1'}
                strokeLinejoin="miter"
                strokeMiterlimit="10"
              />
              {/* Glossy outer top-left catchlight */}
              <path
                d="M50 0 C48.8 68, 44 87, 0 90"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={isForeground ? '1.25' : '0.9'}
                strokeOpacity="0.88"
                strokeLinecap="round"
              />

              {/* Layer 2: Tight Second Thick Rainbow Border */}
              <g transform="translate(50 90) scale(0.9) translate(-50 -90)">
                <path
                  d={PRISM_STAR_SVG_PATH}
                  fill={`url(#${rainbowInnerGradId})`}
                  stroke={`url(#${rainbowInnerGradId})`}
                  strokeWidth={isForeground ? '2.6' : '1.9'}
                  strokeLinejoin="miter"
                  strokeMiterlimit="10"
                />
              </g>

              {/* Layer 3: Prominent Gleaming Glossy White 3D Core (màu trắng nhưng bóng) */}
              <g transform="translate(50 90) scale(0.81) translate(-50 -90)">
                <path
                  d={PRISM_STAR_SVG_PATH}
                  fill={`url(#${whiteGlossBaseGradId})`}
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                  strokeOpacity="0.95"
                  strokeLinejoin="miter"
                  strokeMiterlimit="8"
                />

                {/* Soft 3D Puff Contour & Feathered Glossy Sheen inside star perimeter */}
                <g clipPath={`url(#${innerCoreClipId})`}>
                  {/* Subtle cool silver-ice edge bevel so center puffs up bright white smoothly */}
                  <path
                    d={PRISM_STAR_SVG_PATH}
                    fill="none"
                    stroke="#A5C4F3"
                    strokeWidth="5.2"
                    strokeOpacity="0.34"
                    strokeLinejoin="miter"
                    strokeMiterlimit="8"
                  />
                  {/* Smooth feathered diagonal specular sheen */}
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="180"
                    fill={`url(#${whiteGlossSheenGradId})`}
                  />
                </g>

                {/* Crisp glossy top-left specular edge + gentle lower-right ice rim */}
                <path
                  d="M50 1 C48.8 68, 44 87, 1 90"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  strokeOpacity="0.98"
                />
                <path
                  d="M99 90 C56 93, 51.2 112, 50 179"
                  fill="none"
                  stroke="#93C5FD"
                  strokeWidth="1.1"
                  strokeOpacity="0.55"
                />
              </g>
            </svg>
          </div>
        );
      })}
    </div>
  );
};
