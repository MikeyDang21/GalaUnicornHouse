import React, { useState } from 'react';
import { motion } from 'motion/react';
import { MemberProfile } from '../../types';
import { PrismSparklesLayer } from '../PrismSparklesLayer';

interface Slide4ProjectsProps {
  member: MemberProfile;
}

export const Slide4Projects: React.FC<Slide4ProjectsProps> = ({ member }) => {
  const projects = member.projects.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  return (
    <div
      style={{
        paddingTop: 'max(70px, calc(env(safe-area-inset-top) + 56px))',
        paddingBottom: 'max(72px, calc(env(safe-area-inset-bottom) + 60px))',
      }}
      className="relative flex h-full w-full flex-col justify-center px-6"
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

      <PrismSparklesLayer layer="background" />
      <PrismSparklesLayer layer="foreground" variant="list" />

      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 font-display-wrapped glow-lime mb-4 text-center text-[21px] leading-[1.2] text-white drop-shadow-[0_2px_12px_rgba(12,12,16,0.92)] text-balance sm:text-[23px]"
      >
        Dự án bạn đã <span className="text-[#D9F99D]">góp sức nhiều nhất</span>
      </motion.h2>

      {/* Editorial 1..5 list with crisp 1px horizontal dividers */}
      <div className="relative z-10 w-full border-t border-white/25">
        {projects.map((proj, index) => {
          const isActive = activeIndex === index;
          const [c1, c2] = proj.palette;
          return (
            <motion.button
              key={proj.id || index}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(index);
              }}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.45,
                delay: 0.1 + index * 0.085,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="group flex w-full items-center gap-3.5 border-b border-white/25 py-3 text-left transition-colors focus:outline-none focus-visible:bg-white/5 cursor-pointer"
            >
              {/* Index 1..5 */}
              <span
                className={`w-5 shrink-0 tabular-nums text-[16px] font-extrabold transition-colors ${
                  isActive ? 'text-white' : 'text-[#D9F99D]/85'
                }`}
              >
                {index + 1}
              </span>

              {/* Project thumbnail (uploaded image or geometric fallback) */}
              <div
                className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[6px] shadow-md ring-1 ring-white/15"
                style={{
                  background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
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
                    className="h-full w-full opacity-85"
                    aria-hidden="true"
                  >
                    <circle cx="34" cy="10" r="14" fill="#141414" fillOpacity="0.22" />
                    <path
                      d="M0 32 Q16 20 44 30 L44 44 L0 44 Z"
                      fill="#141414"
                      fillOpacity="0.32"
                    />
                    <text
                      x="10"
                      y="28"
                      fill="#FFFFFF"
                      fontFamily="'Plus Jakarta Sans', sans-serif"
                      fontWeight="800"
                      fontSize="15"
                    >
                      {proj.name.trim().slice(0, 2).toUpperCase()}
                    </text>
                  </svg>
                )}
              </div>

              {/* Project title & role/impact */}
              <div className="min-w-0 flex-1">
                <div
                  className={`font-display-wrapped truncate text-[17px] leading-[1.35] tracking-[-0.025em] transition-colors sm:text-[18px] ${
                    isActive ? 'text-white' : 'text-[#D9F99D]'
                  }`}
                >
                  {proj.name}
                </div>
                <div className="mt-0.5 truncate text-[12px] leading-[1.38] font-medium text-white/75">
                  {proj.role} · {proj.impact}
                </div>
              </div>

              {/* Equalizer active cue or subtle chevron */}
              <div className="shrink-0 w-6 flex items-center justify-end">
                {isActive ? (
                  <div className="flex items-end gap-[2.5px] h-4" aria-hidden="true">
                    <motion.span
                      animate={{ height: ['40%', '100%', '55%'] }}
                      transition={{ duration: 0.7, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-[3px] rounded-full bg-white"
                    />
                    <motion.span
                      animate={{ height: ['90%', '35%', '95%'] }}
                      transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-[3px] rounded-full bg-white"
                    />
                    <motion.span
                      animate={{ height: ['55%', '85%', '40%'] }}
                      transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-[3px] rounded-full bg-white"
                    />
                  </div>
                ) : (
                  <span className="text-[12px] font-bold text-[#D9F99D]/65 group-hover:text-[#D9F99D]">
                    ▸
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
