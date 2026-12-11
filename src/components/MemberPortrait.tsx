import React from 'react';
import { MemberProfile } from '../types';

export type PortraitSubject = Pick<
  MemberProfile,
  'id' | 'name' | 'portraitUrl' | 'avatarSeed' | 'avatarPalette'
>;

interface MemberPortraitProps {
  member: PortraitSubject;
  className?: string;
  roundedClass?: string;
  fit?: 'cover' | 'contain';
  alt?: string;
}

/**
 * Renders the member's uploaded compressed portrait if available,
 * or a high-craft editorial duotone/thermal-lit SVG portrait fallback
 * (zero external image URLs, zero broken image states).
 */
export const MemberPortrait: React.FC<MemberPortraitProps> = ({
  member,
  className = 'w-full h-full',
  roundedClass = 'rounded-full',
  fit = 'cover',
  alt,
}) => {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const [c1, c2, c3] = member.avatarPalette;
  const initials = member.name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const showImage = Boolean(member.portraitUrl) && failedUrl !== member.portraitUrl;

  if (showImage) {
    return (
      <div
        className={`relative overflow-hidden ${
          fit === 'contain' ? 'bg-[#141418]/50' : 'bg-[#1e1e1e]'
        } ${roundedClass} ${className}`}
      >
        <img
          src={member.portraitUrl}
          alt={alt || member.name}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setFailedUrl(member.portraitUrl)}
          className={
            fit === 'contain'
              ? 'h-full w-full object-contain'
              : 'h-full w-full object-cover object-[50%_10%]'
          }
        />
      </div>
    );
  }

  // Deterministic editorial studio-lit portrait art
  const gradId = `portrait-grad-${member.id}-${member.avatarSeed}`;
  const rimId = `portrait-rim-${member.id}-${member.avatarSeed}`;

  return (
    <div
      className={`relative overflow-hidden bg-[#1a1a1d] select-none ${roundedClass} ${className}`}
      aria-label={alt || member.name}
    >
      <svg viewBox="0 0 240 240" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={c1} stopOpacity="0.92" />
            <stop offset="52%" stopColor={c2} stopOpacity="0.88" />
            <stop offset="100%" stopColor="#141418" stopOpacity="1" />
          </linearGradient>
          <radialGradient id={rimId} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor={c3} stopOpacity="0.85" />
            <stop offset="55%" stopColor={c1} stopOpacity="0.28" />
            <stop offset="100%" stopColor="#121215" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="240" height="240" fill={`url(#${gradId})`} />
        <rect width="240" height="240" fill={`url(#${rimId})`} />

        {/* Subtle geometric studio backdrop arcs */}
        <circle cx="195" cy="48" r="78" fill={c3} fillOpacity="0.16" />
        <circle cx="42" cy="202" r="64" fill={c2} fillOpacity="0.22" />

        {/* Stylized editorial silhouette */}
        <g transform="translate(0, 8)">
          <path
            d="M44 236 C48 178, 80 156, 120 156 C160 156, 192 178, 196 236 Z"
            fill="#141418"
            fillOpacity="0.88"
          />
          <circle cx="120" cy="96" r="40" fill="#141418" fillOpacity="0.9" />
          {/* Rim highlight along face/shoulders */}
          <path
            d="M84 82 C88 60, 112 52, 134 58"
            stroke={c3}
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
        </g>

        {/* Crisp initials monogram */}
        <text
          x="120"
          y="108"
          textAnchor="middle"
          fill="#FFFFFF"
          fillOpacity="0.94"
          fontFamily="'Bricolage Grotesque', 'Be Vietnam Pro', sans-serif"
          fontWeight="800"
          fontSize="34"
          letterSpacing="-1.5"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
};
