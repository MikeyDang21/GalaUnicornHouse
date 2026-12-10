import React from 'react';
import { motion } from 'motion/react';
import { MemberProfile } from '../../types';
import {
  getAllParticipatedProjects,
  getVibrantProjectTileColors,
  stripScoreImpact,
} from '../../utils/unicornScoring';
import { PrismSparklesLayer } from '../PrismSparklesLayer';

interface Slide4ProjectsProps {
  member: MemberProfile;
  hasDynamicIsland?: boolean;
}

export const Slide4Projects: React.FC<Slide4ProjectsProps> = ({
  member,
  hasDynamicIsland = false,
}) => {
  const projects = getAllParticipatedProjects(member);
  const isCompact = projects.length > 5;
  const isScrollable = projects.length > 7;

  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(112px, calc(env(safe-area-inset-top) + 98px))'
          : 'max(70px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(68px, calc(env(safe-area-inset-bottom) + 56px))',
      }}
      className="relative flex h-full w-full flex-col justify-center px-4 sm:px-5 transition-[padding] duration-300"
    >
      {/* Centered soft radial contrast cushion so project list stays razor-sharp while corner waves stay vibrant */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 78% 58% at 50% 50%, rgba(20,20,20,0.72) 0%, rgba(20,20,20,0.36) 60%, rgba(20,20,20,0) 100%)',
        }}
      />

      <PrismSparklesLayer layer="background" className="!z-[2]" />
      <PrismSparklesLayer layer="foreground" variant="list" className="!z-[5]" />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className={`relative z-20 text-center ${isCompact ? 'mb-2 sm:mb-2.5' : 'mb-2.5 sm:mb-3'}`}
      >
        <h2 className="font-display-wrapped glow-lime text-[20px] leading-[1.2] text-white drop-shadow-[0_2px_12px_rgba(12,12,16,0.92)] text-balance sm:text-[22px]">
          Dự án bạn đã <span className="text-[#D9F99D]">góp sức nhiều nhất</span>
        </h2>
        {isCompact && (
          <p className="mt-1 text-[11px] font-bold tracking-[0.02em] text-[#FBCFE8]/85 drop-shadow-[0_1px_6px_rgba(18,6,16,0.9)]">
            Đầy đủ {projects.length} sự kiện &amp; hoạt động đã tham gia
          </p>
        )}
      </motion.div>

      {/* Editorial list with crisp 1px horizontal dividers */}
      <div
        onWheel={(e) => {
          if (isScrollable && e.currentTarget.scrollHeight > e.currentTarget.clientHeight) {
            e.stopPropagation();
          }
        }}
        onTouchStart={(e) => {
          if (isScrollable) e.stopPropagation();
        }}
        onTouchEnd={(e) => {
          if (isScrollable) e.stopPropagation();
        }}
        className={`relative z-20 w-full border-t border-[#FBCFE8]/25 ${
          isScrollable
            ? 'max-h-[55dvh] overflow-y-auto no-scrollbar touch-pan-y overscroll-contain pr-0.5'
            : ''
        }`}
      >
        {projects.map((proj, index) => {
          const [c1, c2, c3] = getVibrantProjectTileColors(proj.id, index);

          return (
            <motion.div
              key={proj.id || index}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.45,
                delay: Math.min(0.45, 0.1 + index * 0.06),
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`relative flex w-full items-center gap-2.5 sm:gap-3 overflow-hidden border-b border-[#FBCFE8]/25 ${
                isCompact ? 'py-1.5 sm:py-2' : 'py-2 sm:py-2.5'
              } text-left`}
            >
              {/* Index 1..N */}
              <span
                className={`w-4 shrink-0 tabular-nums font-extrabold ${
                  isCompact ? 'text-[13.5px] sm:text-[14.5px]' : 'text-[15px] sm:text-[16px]'
                } text-[#F9A8D4]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.85)]`}
              >
                {index + 1}
              </span>

              {/* Project thumbnail (uploaded image or geometric fallback) */}
              <div
                className={`relative shrink-0 overflow-hidden rounded-[6px] shadow-md ${
                  isCompact ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
                } ring-1 ring-[#FBCFE8]/25`}
                style={{
                  background: `linear-gradient(135deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`,
                }}
              >
                {proj.imageUrl ? (
                  <img
                    src={proj.imageUrl}
                    alt={proj.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <svg
                    viewBox="0 0 44 44"
                    className="h-full w-full"
                    aria-hidden="true"
                  >
                    <circle cx="35" cy="9" r="16" fill="#FFFFFF" fillOpacity="0.28" />
                    <circle cx="9" cy="36" r="14" fill={c1} fillOpacity="0.42" />
                    <path
                      d="M-2 30 Q14 16 46 28 L46 46 L-2 46 Z"
                      fill={c3}
                      fillOpacity="0.35"
                    />
                    <path
                      d="M15 9 L16.3 13.7 L21 15 L16.3 16.3 L15 21 L13.7 16.3 L9 15 L13.7 13.7 Z"
                      fill="#FFFFFF"
                      fillOpacity="0.9"
                    />
                    <circle cx="30" cy="29" r="2.2" fill="#FFFFFF" fillOpacity="0.72" />
                  </svg>
                )}
              </div>

              {/* Project title & role/impact in shimmering rose-pink */}
              <div className="min-w-0 flex-1">
                <div
                  style={{ animationDelay: `${index * 0.42}s` }}
                  className={`font-display-wrapped break-words leading-[1.22] tracking-[-0.02em] ${
                    isCompact ? 'text-[13.5px] sm:text-[14.5px]' : 'text-[15px] sm:text-[16px]'
                  } project-pink-shimmer`}
                >
                  {proj.name}
                </div>
                <div
                  className={`mt-0.5 flex flex-wrap items-baseline gap-x-2 break-words leading-[1.28] font-semibold ${
                    isCompact ? 'text-[10.5px] sm:text-[11px]' : 'text-[11.5px] sm:text-[12px]'
                  } text-[#FBCFE8]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.9)]`}
                >
                  <span>{stripScoreImpact(proj.role)}</span>
                  {stripScoreImpact(proj.impact) && (
                    <span>{stripScoreImpact(proj.impact)}</span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
