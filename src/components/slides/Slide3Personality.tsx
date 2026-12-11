import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Crown } from 'lucide-react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';
import { UnicornMark } from '../UnicornMark';
import { playCardFlip } from '../../utils/soundEffects';
import { PrismSparklesLayer } from '../PrismSparklesLayer';
import { isSuongLeader } from '../../utils/unicornScoring';

import { ShaderInteraction } from '../ThermalShaderCanvas';

interface Slide3PersonalityProps {
  member: MemberProfile;
  soundEnabled: boolean;
  hasDynamicIsland?: boolean;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onFlipChange?: (flipped: boolean) => void;
}

export const Slide3Personality: React.FC<Slide3PersonalityProps> = ({
  member,
  soundEnabled,
  hasDynamicIsland = false,
  onShaderInteraction,
  onFlipChange,
}) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [flipPulse, setFlipPulse] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const cardRef = useRef<HTMLDivElement | null>(null);
  const isLeader = isSuongLeader(member);

  const isMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768);

  // Deterministic twinkling stardust specks matching the Spotify Wrapped 2026 card surface
  const stardust = useMemo(() => {
    const dots: { x: number; y: number; size: number; delay: number; opacity: number }[] = [];
    const count = isMobile ? 24 : 44;
    for (let i = 0; i < count; i++) {
      const seed1 = ((i * 73 + 17) % 100) / 100;
      const seed2 = ((i * 41 + 59) % 100) / 100;
      const y = 24 + seed2 * 73;
      const x = 6 + seed1 * 80;
      dots.push({
        x,
        y,
        size: i % 5 === 0 ? 2.6 : i % 2 === 0 ? 1.8 : 1.2,
        delay: (i % 9) * 0.28,
        opacity: 0.32 + (i % 4) * 0.16,
      });
    }
    return dots;
  }, [isMobile]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 16;
    const rx = (0.5 - py) * 14;
    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
    });
    onShaderInteraction?.({
      nx: (px - 0.5) * 2,
      ny: (0.5 - py) * 2,
      impulse: flipPulse,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
  };

  const toggleFlip = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    playCardFlip(soundEnabled);
    const next = !isFlipped;
    setIsFlipped(next);
    onFlipChange?.(next);
    setFlipPulse(1);
    onShaderInteraction?.({
      nx: (tilt.gx - 50) / 50,
      ny: (50 - tilt.gy) / 50,
      impulse: 1,
    });
    setTimeout(() => {
      setFlipPulse(0);
      onShaderInteraction?.({
        nx: (tilt.gx - 50) / 50,
        ny: (50 - tilt.gy) / 50,
        impulse: 0,
      });
    }, 550);
  };

  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(108px, calc(env(safe-area-inset-top) + 94px))'
          : 'max(66px, calc(env(safe-area-inset-top) + 54px))',
        paddingBottom: 'max(68px, calc(env(safe-area-inset-bottom) + 56px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center px-3 select-none overflow-hidden"
    >
      {/* Background slender silver 4-point stars around heading & thermal corners */}
      <PrismSparklesLayer layer="background" />
      {/* Header kicker */}
      <motion.p
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className={`relative z-10 mb-2 inline-flex items-center gap-1.5 text-[14.5px] font-extrabold tracking-[-0.02em] ${
          isLeader ? 'text-[#FDE68A]' : 'text-[#A5B4FC]'
        }`}
      >
        {isLeader && <Crown className="h-4 w-4 shrink-0 text-[#FEF08A]" aria-hidden="true" />}
        <span>{isLeader ? 'Thẻ Thủ Lĩnh Nhà Unicorn · 2026' : 'Thẻ tính cách 2026 của bạn'}</span>
      </motion.p>

      {/* 3D Interactive Perspective Container */}
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`perspective-1200 relative z-10 max-w-[94%] ${
          hasDynamicIsland
            ? 'w-[clamp(278px,41.5dvh,364px)] h-[clamp(344px,51dvh,466px)]'
            : 'w-[clamp(296px,45dvh,380px)] h-[clamp(376px,56dvh,492px)]'
        }`}
      >
        {/* Foreground large iridescent 4-point prism stars overlapping card borders for 3D depth */}
        <PrismSparklesLayer layer="foreground" variant="card" />
        <motion.div
          role="button"
          tabIndex={0}
          aria-label={isFlipped ? 'Lật lại mặt trước thẻ tính cách' : 'Nhấn để lật thẻ tính cách'}
          onClick={toggleFlip}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleFlip(e);
            }
          }}
          initial={{ opacity: 0, scale: 0.9, y: 24 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: 0,
            rotateY: isFlipped ? 180 + tilt.ry : tilt.ry,
            rotateX: tilt.rx,
          }}
          transition={{
            opacity: { duration: 0.5 },
            scale: { duration: 0.5 },
            rotateY: { type: 'spring', stiffness: 185, damping: 20 },
            rotateX: { type: 'spring', stiffness: 220, damping: 24 },
          }}
          className="preserve-3d relative h-full w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A5B4FC]"
          style={{
            borderTopLeftRadius: '72px',
            borderTopRightRadius: '12px',
            borderBottomRightRadius: '12px',
            borderBottomLeftRadius: '12px',
          }}
        >
          {/* FRONT FACE */}
          <div
            aria-hidden={isFlipped}
            className="backface-hidden absolute inset-0"
            style={{
              overflow: 'hidden',
              isolation: 'isolate',
              WebkitMaskImage: '-webkit-radial-gradient(white, black)',
              borderTopLeftRadius: '72px',
              borderTopRightRadius: '12px',
              borderBottomRightRadius: '12px',
              borderBottomLeftRadius: '12px',
              border: isLeader
                ? '1.5px solid rgba(254, 240, 138, 0.78)'
                : '1px solid rgba(255, 255, 255, 0.35)',
              background: isLeader
                ? 'linear-gradient(150deg, #FEF9C3 0%, #FDE047 16%, #F9A8D4 42%, #9333EA 74%, #3B0764 100%)'
                : 'linear-gradient(152deg, #FDE68A 0%, #BAE6FD 24%, #818CF8 56%, #4F46E5 82%, #312E81 100%)',
              opacity: isFlipped ? 0 : 1,
              visibility: isFlipped ? 'hidden' : 'visible',
              pointerEvents: isFlipped ? 'none' : 'auto',
              zIndex: isFlipped ? 1 : 2,
              transition: isFlipped
                ? 'opacity 90ms ease, visibility 0ms linear 90ms'
                : 'opacity 140ms ease 90ms, visibility 0ms linear 90ms',
            }}
          >
            {/* Leader subtle diagonal foil guilloché lines */}
            {isLeader && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(125deg, rgba(255,255,255,0.07) 0px, rgba(255,255,255,0.07) 1px, transparent 1px, transparent 11px)',
                }}
              />
            )}

            {/* Dynamic pointer specular shimmer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-45 mix-blend-screen transition-opacity duration-200"
              style={{
                background: isLeader
                  ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(254,249,195,0.72) 0%, rgba(249,168,212,0.24) 34%, transparent 64%)`
                  : `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65) 0%, rgba(186,230,253,0.22) 32%, transparent 64%)`,
              }}
            />

            {/* Fine twinkling stardust/glitter particles (pure CSS animation) */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {stardust.map((dot, idx) => (
                <span
                  key={idx}
                  className={`glitter-twinkle absolute rounded-full ${
                    isLeader && idx % 2 === 0 ? 'bg-[#FEF08A]' : 'bg-white'
                  }`}
                  style={
                    {
                      left: `${dot.x}%`,
                      top: `${dot.y}%`,
                      width: `${dot.size}px`,
                      height: `${dot.size}px`,
                      boxShadow:
                        !isMobile && dot.size > 2
                          ? isLeader && idx % 2 === 0
                            ? '0 0 7px rgba(254,240,138,0.95)'
                            : '0 0 6px rgba(255,255,255,0.9)'
                          : 'none',
                      animationDuration: `${2.2 + (idx % 4) * 0.5}s`,
                      animationDelay: `${-dot.delay}s`,
                      '--glitter-low': String((dot.opacity * 0.35).toFixed(2)),
                      '--glitter-high': String(dot.opacity.toFixed(2)),
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

            {/* Right vertical strip: 2026 WRAPPED + role strip */}
            <div
              className={`absolute top-0 right-0 bottom-0 w-[48px] flex flex-col items-center justify-between py-3 text-[#0A0A0A] ${
                isLeader
                  ? 'bg-[#FEF9C3]/42 border-l border-[#FEF08A]/55'
                  : 'bg-white/28 border-l border-white/25'
              }`}
            >
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <UnicornMark
                  className={`w-9 h-9 shadow-sm ${
                    isLeader ? 'ring-2 ring-[#854D0E]/45' : 'ring-1 ring-[#0A0A0A]/35'
                  }`}
                />
                <div
                  className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[15.5px] leading-none font-extrabold tracking-[-0.025em] uppercase"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  <span className="text-[#0A0A0A]">2026</span>
                  <span className="text-wrapped-outline">WRAPPED</span>
                </div>
              </div>

              <div className="w-5 h-[1px] shrink-0 bg-[#0A0A0A]/25" />

              <div
                className="whitespace-nowrap shrink-0 text-[9px] font-bold tracking-[0.12em] uppercase text-[#0A0A0A]/85"
                style={{ writingMode: 'vertical-rl' }}
              >
                {isLeader ? 'THỦ LĨNH' : 'TÍNH CÁCH 2026'}
              </div>

              <div className="w-5 h-[1px] shrink-0 bg-[#0A0A0A]/25" />

              <div
                className="whitespace-nowrap shrink-0 text-[10.5px] font-extrabold tabular-nums tracking-[0.06em] text-[#0A0A0A]"
                style={{ writingMode: 'vertical-rl' }}
              >
                {member.personality.code}
              </div>
            </div>

            {/* Card main content left of the vertical strip */}
            <div className="relative flex h-full flex-col justify-between pr-[58px] pl-5 pt-5 pb-5">
              {/* Circular portrait nested cleanly inside the 72px asymmetric curve */}
              <div
                className={`relative rounded-full ${
                  isLeader
                    ? 'w-[clamp(116px,17.5dvh,172px)] h-[clamp(116px,17.5dvh,172px)] p-[3.5px] bg-gradient-to-br from-[#FEF9C3] via-[#FDE047] to-[#F472B6] ring-2 ring-[#FEF08A]/55 shadow-[0_14px_34px_rgba(59,7,100,0.42)]'
                    : 'w-[clamp(136px,21dvh,196px)] h-[clamp(136px,21dvh,196px)] p-[2.5px] bg-gradient-to-br from-white via-white/75 to-white/30 shadow-[0_14px_32px_rgba(20,20,60,0.28)]'
                }`}
              >
                {isLeader && (
                  <div
                    aria-hidden="true"
                    className="absolute -top-2.5 left-1/2 z-20 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#FFFBEB] bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#F59E0B] shadow-md"
                  >
                    <Crown className="h-3.5 w-3.5 text-[#3B0764]" strokeWidth={2.5} />
                  </div>
                )}
                <MemberPortrait
                  member={member}
                  className="h-full w-full"
                  roundedClass="rounded-full"
                  alt={member.name}
                />
              </div>

              {/* Archetype title & stats */}
              <div className={isLeader ? 'mt-1.5' : 'mt-2'}>
                {isLeader && (
                  <div
                    className="mb-1 inline-flex items-center gap-1 text-[9.5px] font-extrabold tracking-[0.12em] uppercase text-[#FEF08A]"
                    style={{ textShadow: '0 1px 6px rgba(46,16,101,0.75)' }}
                  >
                    <Crown className="h-3 w-3 text-[#FEF08A]" aria-hidden="true" />
                    <span>NGƯỜI ĐỨNG ĐẦU NHÀ UNICORN</span>
                  </div>
                )}
                <h2 className="font-display-wrapped text-[27px] leading-[1.06] font-extrabold tracking-[-0.035em] text-white drop-shadow-[0_2px_10px_rgba(15,23,42,0.3)] text-balance sm:text-[30px]">
                  {member.personality.archetype}
                </h2>
                <p className="mt-1.5 text-[12.5px] font-medium leading-[1.42] pb-0.5 text-white/90 line-clamp-2">
                  {member.personality.tagline}
                </p>

                <div className={`${isLeader ? 'my-2 bg-[#FEF08A]/55' : 'my-2.5 bg-white/55'} h-[1px] w-full`} />

                {isLeader ? (
                  <div className="text-white">
                    <div className="font-display-wrapped text-[16px] sm:text-[17px] leading-[1.2] font-extrabold text-[#FEF08A] break-words">
                      {member.name}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-white/85">
                      {member.department}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 text-white">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-white/80">
                        THÀNH VIÊN
                      </div>
                      <div className="mt-1 font-display-wrapped text-[15px] leading-[1.2] font-extrabold text-white break-words">
                        {member.name}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-white/80">
                        PHẨM CHẤT 2026
                      </div>
                      <div className="mt-1 font-display-wrapped text-[15px] leading-[1.2] font-extrabold tracking-[0.02em] uppercase text-[#FDE68A] break-words">
                        {member.personality.badgeText}
                      </div>
                      <div className="mt-0.5 text-[10.5px] font-semibold text-white/85 truncate">
                        {member.department}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* BACK FACE (180 deg) — same luminous gradient as front face with tuned high-contrast ink */}
          <div
            aria-hidden={!isFlipped}
            className="backface-hidden rotate-y-180 absolute inset-0"
            style={{
              overflow: 'hidden',
              isolation: 'isolate',
              WebkitMaskImage: '-webkit-radial-gradient(white, black)',
              borderTopLeftRadius: '72px',
              borderTopRightRadius: '12px',
              borderBottomRightRadius: '12px',
              borderBottomLeftRadius: '12px',
              border: isLeader
                ? '1.5px solid rgba(254, 240, 138, 0.78)'
                : '1px solid rgba(255, 255, 255, 0.35)',
              background: isLeader
                ? 'linear-gradient(150deg, #FEF9C3 0%, #FDE047 16%, #F9A8D4 42%, #9333EA 74%, #3B0764 100%)'
                : 'linear-gradient(152deg, #FDE68A 0%, #BAE6FD 24%, #818CF8 56%, #4F46E5 82%, #312E81 100%)',
              opacity: isFlipped ? 1 : 0,
              visibility: isFlipped ? 'visible' : 'hidden',
              pointerEvents: isFlipped ? 'auto' : 'none',
              zIndex: isFlipped ? 2 : 1,
              transition: isFlipped
                ? 'opacity 140ms ease 90ms, visibility 0ms linear 90ms'
                : 'opacity 90ms ease, visibility 0ms linear 90ms',
            }}
          >
            {/* Dynamic pointer specular shimmer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-35 mix-blend-screen transition-opacity duration-200"
              style={{
                background: isLeader
                  ? `radial-gradient(circle at ${100 - tilt.gx}% ${tilt.gy}%, rgba(254,249,195,0.62) 0%, rgba(249,168,212,0.2) 32%, transparent 64%)`
                  : `radial-gradient(circle at ${100 - tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55) 0%, rgba(186,230,253,0.18) 32%, transparent 64%)`,
              }}
            />

            {/* Right strip mirrored from front face */}
            <div
              className={`absolute top-0 right-0 bottom-0 w-[48px] flex flex-col items-center justify-between py-4 text-[#0A0A0A] ${
                isLeader
                  ? 'bg-[#FEF9C3]/42 border-l border-[#FEF08A]/55'
                  : 'bg-white/28 border-l border-white/25'
              }`}
            >
              <UnicornMark
                className={`w-10 h-10 shadow-sm ${
                  isLeader ? 'ring-2 ring-[#854D0E]/45' : 'ring-1 ring-[#0A0A0A]/35'
                }`}
              />
              <div
                className="font-syne-wrapped text-[13px] font-extrabold tracking-[0.06em] uppercase"
                style={{ writingMode: 'vertical-rl' }}
              >
                {isLeader ? 'THỦ LĨNH · 2026' : 'EDITION 2026'}
              </div>
              <div
                className="text-[11px] font-extrabold tracking-[0.08em] uppercase"
                style={{ writingMode: 'vertical-rl' }}
              >
                UNICORN
              </div>
            </div>

            <div className="relative flex h-full flex-col justify-between pr-[58px] pl-4.5 pt-7 pb-5">
              <div>
                <p
                  className={`text-[11.5px] font-extrabold tracking-[0.08em] uppercase ${
                    isLeader ? 'text-[#422006]/85' : 'text-[#1E1B4B]/80'
                  }`}
                >
                  {isLeader ? `Hồ sơ Thủ Lĩnh · ${member.name}` : `Hồ sơ năng lực · ${member.name}`}
                </p>
                <h3 className="mt-1 font-display-wrapped text-[23px] leading-[1.12] font-extrabold text-[#0F172A]">
                  {member.personality.archetype}
                </h3>

                {/* Frosted dark-slate glass card keeping all 3 Unicorn traits razor-sharp */}
                <div
                  className={`mt-4 space-y-3 rounded-2xl border p-3 sm:p-3.5 backdrop-blur-md ${
                    isLeader
                      ? 'border-[#FEF08A]/40 bg-[#1E0B36]/68'
                      : 'border-white/25 bg-[#0F172A]/60'
                  }`}
                >
                  {member.personality.backTraits.slice(0, 3).map((trait, idx) => (
                    <div key={`${trait.label}-${idx}`}>
                      <div className="flex items-center justify-between gap-1.5 text-[12.5px] sm:text-[14px] leading-tight font-bold text-white">
                        <span>{trait.label}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                        <div
                          className={`h-full rounded-full ${
                            isLeader
                              ? 'bg-gradient-to-r from-[#FEF9C3] via-[#F9A8D4] to-[#BAE6FD]'
                              : 'bg-gradient-to-r from-[#FDE68A] via-[#A7F3D0] to-[#BAE6FD]'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(1, trait.score))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/30 pt-3">
                <p className="text-[13.5px] italic font-medium leading-[1.45] pb-0.5 text-white drop-shadow-[0_1px_4px_rgba(15,23,42,0.45)] line-clamp-3">
                  "{member.personality.quote}"
                </p>
                <p className="mt-2 text-[11.5px] leading-[1.35] font-extrabold tracking-[0.04em] text-[#FDE68A]">
                  {member.role} · {member.department}
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Interaction cue matching screenshot */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.45 }}
        className="mt-2.5 flex flex-col items-center gap-1 text-center"
      >
        <button
          type="button"
          onClick={toggleFlip}
          className="min-h-[36px] px-4 text-[12.5px] font-semibold text-white/85 hover:text-white transition-colors cursor-pointer"
        >
          {isFlipped ? 'Nhấn để xem mặt trước thẻ' : 'Nhấn để lật thẻ'}
        </button>
      </motion.div>
    </div>
  );
};
