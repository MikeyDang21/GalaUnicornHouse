import React from 'react';
import { motion } from 'motion/react';
import { Play } from 'lucide-react';
import { MemberProfile } from '../../types';
import { WrappedMusicTrack } from '../../data/projectTracks';
import {
  getAllParticipatedProjects,
  getVibrantProjectTileColors,
  stripScoreImpact,
} from '../../utils/unicornScoring';
import { PrismSparklesLayer } from '../PrismSparklesLayer';

interface Slide4ProjectsProps {
  member: MemberProfile;
  assignedTracks?: WrappedMusicTrack[];
  activeTrack?: WrappedMusicTrack | null;
  isMusicPlaying?: boolean;
  hasDynamicIsland?: boolean;
  onPlayTrack?: (track: WrappedMusicTrack) => void;
}

export const Slide4Projects: React.FC<Slide4ProjectsProps> = ({
  member,
  assignedTracks = [],
  activeTrack = null,
  isMusicPlaying = false,
  hasDynamicIsland = false,
  onPlayTrack,
}) => {
  const projects = getAllParticipatedProjects(member);
  const isCompact = projects.length > 5;
  const isScrollable = projects.length > 7;

  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(98px, calc(env(safe-area-inset-top) + 84px))'
          : 'max(70px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(64px, calc(env(safe-area-inset-bottom) + 54px))',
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
            ? 'max-h-[58dvh] overflow-y-auto no-scrollbar touch-pan-y overscroll-contain pr-0.5'
            : ''
        }`}
      >
        {projects.map((proj, index) => {
          const track = assignedTracks[index];
          const isSelected = Boolean(track && activeTrack?.videoId === track.videoId);
          const isPlayingThis = isSelected && isMusicPlaying;
          const [c1, c2, c3] = getVibrantProjectTileColors(proj.id, index);

          return (
            <motion.button
              key={proj.id || index}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (track) {
                  onPlayTrack?.(track);
                }
              }}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.985 }}
              transition={{
                duration: 0.45,
                delay: Math.min(0.45, 0.1 + index * 0.06),
                ease: [0.16, 1, 0.3, 1],
              }}
              aria-label={
                track
                  ? `Phát nhạc dự án ${proj.name}: ${track.title}`
                  : proj.name
              }
              className={`group relative flex w-full items-center gap-2.5 sm:gap-3 overflow-hidden border-b border-[#FBCFE8]/25 ${
                isCompact ? 'py-1.5 sm:py-2' : 'py-2 sm:py-2.5'
              } text-left transition-colors focus:outline-none focus-visible:bg-[#FF6EC7]/10 cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-r from-[#FF6EC7]/16 via-[#F472B6]/10 to-transparent'
                  : 'hover:bg-gradient-to-r hover:from-[#FF6EC7]/10 hover:to-transparent'
              }`}
            >
              {/* Subtle animated pink light sweep along bottom edge when selected/playing */}
              {isSelected && (
                <motion.span
                  aria-hidden="true"
                  animate={{ x: ['-100%', '140%'] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute bottom-0 left-0 h-[1.5px] w-1/2 bg-gradient-to-r from-transparent via-[#FF85CF] to-transparent opacity-90"
                />
              )}

              {/* Index 1..N */}
              <span
                className={`w-4 shrink-0 tabular-nums font-extrabold transition-all ${
                  isCompact ? 'text-[13.5px] sm:text-[14.5px]' : 'text-[15px] sm:text-[16px]'
                } ${
                  isSelected
                    ? 'text-[#FF85CF] drop-shadow-[0_0_12px_rgba(255,110,199,0.9)]'
                    : 'text-[#F9A8D4]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.85)]'
                }`}
              >
                {index + 1}
              </span>

              {/* Project thumbnail (uploaded image or geometric fallback) */}
              <div
                className={`relative shrink-0 overflow-hidden rounded-[6px] shadow-md transition-all ${
                  isCompact ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
                } ${
                  isSelected
                    ? 'ring-2 ring-[#FF85CF]/85 shadow-[0_0_16px_rgba(255,110,199,0.55)]'
                    : 'ring-1 ring-[#FBCFE8]/25 group-hover:ring-[#FF85CF]/55'
                }`}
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

              {/* Project title & role/impact in shimmering rose-pink (full text, wrapped cleanly) */}
              <div className="min-w-0 flex-1">
                <div
                  style={{ animationDelay: `${index * 0.42}s` }}
                  className={`font-display-wrapped break-words leading-[1.22] tracking-[-0.02em] transition-all ${
                    isCompact ? 'text-[13.5px] sm:text-[14.5px]' : 'text-[15px] sm:text-[16px]'
                  } ${
                    isSelected ? 'project-pink-shimmer-active' : 'project-pink-shimmer'
                  }`}
                >
                  {proj.name}
                </div>
                <div
                  className={`mt-0.5 flex flex-wrap items-baseline gap-x-2 break-words leading-[1.28] font-semibold transition-colors ${
                    isCompact ? 'text-[10.5px] sm:text-[11px]' : 'text-[11.5px] sm:text-[12px]'
                  } ${
                    isSelected
                      ? 'text-[#FCE7F3] drop-shadow-[0_1px_10px_rgba(244,114,182,0.75)]'
                      : 'text-[#FBCFE8]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.9)]'
                  }`}
                >
                  <span>{stripScoreImpact(proj.role)}</span>
                  {stripScoreImpact(proj.impact) && (
                    <span>{stripScoreImpact(proj.impact)}</span>
                  )}
                </div>
              </div>

              {/* Larger Tactile Spotify-Style Play Button / Active Equalizer */}
              <div className="shrink-0 flex items-center justify-end">
                {isPlayingThis ? (
                  <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-[#D9F99D] text-[#0A0A0A] shadow-[0_0_20px_rgba(217,249,157,0.45)] transition-transform group-active:scale-95">
                    <span className="flex items-end gap-[3px] h-4" aria-hidden="true">
                      <motion.span
                        animate={{ height: ['40%', '100%', '55%'] }}
                        transition={{ duration: 0.7, repeat: Infinity, ease: 'easeInOut' }}
                        className="w-[3px] rounded-full bg-[#0A0A0A]"
                      />
                      <motion.span
                        animate={{ height: ['90%', '35%', '95%'] }}
                        transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut' }}
                        className="w-[3px] rounded-full bg-[#0A0A0A]"
                      />
                      <motion.span
                        animate={{ height: ['55%', '85%', '40%'] }}
                        transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="w-[3px] rounded-full bg-[#0A0A0A]"
                      />
                    </span>
                  </span>
                ) : (
                  <span
                    className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full transition-all shadow-md group-active:scale-95 ${
                      isSelected
                        ? 'bg-[#D9F99D] text-[#0A0A0A] shadow-[0_0_18px_rgba(217,249,157,0.4)]'
                        : 'bg-white/15 text-[#D9F99D] ring-1 ring-white/25 group-hover:bg-[#D9F99D] group-hover:text-[#0A0A0A] group-hover:ring-[#D9F99D]'
                    }`}
                  >
                    <Play className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px] fill-current translate-x-[1px]" />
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
