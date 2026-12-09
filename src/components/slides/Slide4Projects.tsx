import React from 'react';
import { motion } from 'motion/react';
import { Play } from 'lucide-react';
import { MemberProfile } from '../../types';
import { WrappedMusicTrack } from '../../data/projectTracks';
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
  const projects = member.projects.slice(0, 5);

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

      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 font-display-wrapped glow-lime mb-2.5 text-center text-[20px] leading-[1.2] text-white drop-shadow-[0_2px_12px_rgba(12,12,16,0.92)] text-balance sm:mb-3 sm:text-[22px]"
      >
        Dự án bạn đã <span className="text-[#D9F99D]">góp sức nhiều nhất</span>
      </motion.h2>

      {/* Editorial 1..5 list with crisp 1px horizontal dividers */}
      <div className="relative z-20 w-full border-t border-[#FBCFE8]/25">
        {projects.map((proj, index) => {
          const track = assignedTracks[index];
          const isSelected = Boolean(track && activeTrack?.videoId === track.videoId);
          const isPlayingThis = isSelected && isMusicPlaying;
          const [c1, c2] = proj.palette;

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
                delay: 0.1 + index * 0.085,
                ease: [0.16, 1, 0.3, 1],
              }}
              aria-label={
                track
                  ? `Phát nhạc dự án ${proj.name}: ${track.title}`
                  : proj.name
              }
              className={`group relative flex w-full items-center gap-2.5 sm:gap-3 overflow-hidden border-b border-[#FBCFE8]/25 py-2 sm:py-2.5 text-left transition-colors focus:outline-none focus-visible:bg-[#FF6EC7]/10 cursor-pointer ${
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

              {/* Index 1..5 */}
              <span
                className={`w-4 shrink-0 tabular-nums text-[15px] font-extrabold transition-all sm:text-[16px] ${
                  isSelected
                    ? 'text-[#FF85CF] drop-shadow-[0_0_12px_rgba(255,110,199,0.9)]'
                    : 'text-[#F9A8D4]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.85)]'
                }`}
              >
                {index + 1}
              </span>

              {/* Project thumbnail (uploaded image or geometric fallback) */}
              <div
                className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-[6px] shadow-md transition-all sm:h-11 sm:w-11 ${
                  isSelected
                    ? 'ring-2 ring-[#FF85CF]/85 shadow-[0_0_16px_rgba(255,110,199,0.55)]'
                    : 'ring-1 ring-[#FBCFE8]/25 group-hover:ring-[#FF85CF]/55'
                }`}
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
                      fontFamily="'Bricolage Grotesque', 'Be Vietnam Pro', sans-serif"
                      fontWeight="800"
                      fontSize="15"
                    >
                      {proj.name.trim().slice(0, 2).toUpperCase()}
                    </text>
                  </svg>
                )}
              </div>

              {/* Project title & role/impact in shimmering rose-pink (full text, wrapped cleanly) */}
              <div className="min-w-0 flex-1">
                <div
                  style={{ animationDelay: `${index * 0.42}s` }}
                  className={`font-display-wrapped break-words text-[15px] leading-[1.24] tracking-[-0.02em] transition-all sm:text-[16px] ${
                    isSelected ? 'project-pink-shimmer-active' : 'project-pink-shimmer'
                  }`}
                >
                  {proj.name}
                </div>
                <div
                  className={`mt-0.5 flex flex-wrap items-baseline gap-x-2 break-words text-[11.5px] leading-[1.3] font-semibold transition-colors sm:text-[12px] ${
                    isSelected
                      ? 'text-[#FCE7F3] drop-shadow-[0_1px_10px_rgba(244,114,182,0.75)]'
                      : 'text-[#FBCFE8]/90 drop-shadow-[0_1px_6px_rgba(18,6,16,0.9)]'
                  }`}
                >
                  <span>{proj.role}</span>
                  {proj.impact && (
                    <span>{proj.impact.replace(/\s*·\s*/g, ' ')}</span>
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
