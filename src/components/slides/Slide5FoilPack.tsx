import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';
import { UnicornMark } from '../UnicornMark';
import { FoilPouchShader } from '../FoilPouchShader';
import { ShaderInteraction } from '../ThermalShaderCanvas';
import { PrismSparklesLayer } from '../PrismSparklesLayer';
import { playCardFlip, playFoilRustle, triggerMobileHaptic, unlockAudioContext } from '../../utils/soundEffects';
import { formatMemberNumber, getMemberMinutes } from '../../data/members';

interface Slide5FoilPackProps {
  member: MemberProfile;
  allMembers: MemberProfile[];
  soundEnabled: boolean;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onFlipChange?: (flipped: boolean) => void;
}

export const Slide5FoilPack: React.FC<Slide5FoilPackProps> = ({
  member,
  allMembers,
  soundEnabled,
  onShaderInteraction,
  onFlipChange,
}) => {
  const [phase, setPhase] = useState<'sealed' | 'ripping' | 'revealed'>('sealed');
  const [viewMode, setViewMode] = useState<'rank' | 'top20'>('rank');
  const [isFlipped, setIsFlipped] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [glare, setGlare] = useState({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const packRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Shimmering holographic stardust particles circulating around the pack
  const orbitParticles = useMemo(() => {
    const colors = ['#CFFAFE', '#06B6D4', '#8B5CF6', '#FBBF24', '#FFFFFF'];
    return Array.from({ length: 32 }, (_, i) => {
      const angle = (i / 32) * Math.PI * 2;
      const radiusX = 36 + (i % 4) * 6;
      const radiusY = 38 + (i % 3) * 5;
      return {
        id: i,
        x: 50 + Math.cos(angle) * radiusX,
        y: 50 + Math.sin(angle) * radiusY,
        dx: Math.cos(angle + 1.2) * 14,
        dy: Math.sin(angle + 1.2) * 14,
        size: i % 4 === 0 ? 4 : i % 2 === 0 ? 2.5 : 1.8,
        color: colors[i % colors.length],
        duration: 3.4 + (i % 5) * 0.65,
        delay: (i % 7) * 0.3,
      };
    });
  }, []);

  // Holographic confetti pieces erupting when the top crimp tears off
  const confettiBurst = useMemo(() => {
    const colors = ['#CFFAFE', '#FDE68A', '#DDD6FE', '#FCE7F3', '#67E8F9', '#A7F3D0', '#FFFFFF'];
    return Array.from({ length: 28 }, (_, i) => {
      const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.15;
      const dist = 120 + (i % 5) * 38;
      return {
        id: i,
        tx: Math.cos(angle) * dist,
        ty: Math.sin(angle) * dist - 40,
        rot: (i % 2 === 0 ? 1 : -1) * (160 + (i % 4) * 75),
        w: 7 + (i % 3) * 4,
        h: 4 + (i % 2) * 4,
        color: colors[i % colors.length],
        isDiamond: i % 3 === 0,
      };
    });
  }, []);

  // Fine twinkling micro-glitter sparkles inside the revealed rank card
  const cardGlitter = useMemo(() => {
    return Array.from({ length: 64 }, (_, i) => {
      const s1 = ((i * 71 + 19) % 100) / 100;
      const s2 = ((i * 43 + 53) % 100) / 100;
      return {
        x: 6 + s1 * 80,
        y: 22 + s2 * 74,
        size: i % 5 === 0 ? 2.6 : i % 2 === 0 ? 1.8 : 1.2,
        delay: (i % 8) * 0.28,
        opacity: 0.32 + (i % 4) * 0.17,
      };
    });
  }, []);

  const top10Slots = useMemo(() => {
    const byId = new Map<string, MemberProfile>();
    for (const m of allMembers) {
      byId.set(m.id, m);
    }
    if (!byId.has(member.id)) {
      byId.set(member.id, member);
    }

    const parseNumericScore = (score: string) =>
      Number(String(score || '0').replace(/[^\d]/g, '')) || 0;

    const sorted = Array.from(byId.values()).sort((a, b) => {
      const ar = a.rank > 0 ? a.rank : Number.MAX_SAFE_INTEGER;
      const br = b.rank > 0 ? b.rank : Number.MAX_SAFE_INTEGER;
      if (ar !== br) return ar - br;
      return parseNumericScore(b.rankScore) - parseNumericScore(a.rankScore);
    });

    if (sorted.length >= 10) {
      return sorted.slice(0, 10).map((m, idx) => ({
        slotRank: idx + 1,
        memberProfile: m,
        displayRank: m.rank > 0 ? m.rank : idx + 1,
        displayName: m.name,
        displayPercent: m.topPercent,
        displayScore: m.rankScore,
        isSelf: m.id === member.id,
        isPlaceholder: false,
      }));
    }

    const slots: Array<MemberProfile | null> = Array(10).fill(null);
    const leftovers: MemberProfile[] = [];

    for (const m of sorted) {
      const targetIdx = m.rank > 0 ? m.rank - 1 : -1;
      if (targetIdx >= 0 && targetIdx < 10 && !slots[targetIdx]) {
        slots[targetIdx] = m;
      } else {
        leftovers.push(m);
      }
    }

    for (const m of leftovers) {
      const openIdx = slots.findIndex((s) => s === null);
      if (openIdx === -1) break;
      slots[openIdx] = m;
    }

    return slots.map((m, idx) => {
      const slotRank = idx + 1;
      if (m) {
        return {
          slotRank,
          memberProfile: m,
          displayRank: m.rank > 0 ? m.rank : slotRank,
          displayName: m.name,
          displayPercent: m.topPercent,
          displayScore: m.rankScore,
          isSelf: m.id === member.id,
          isPlaceholder: false,
        };
      }
      const pct = ((slotRank / 50) * 100).toFixed(0);
      return {
        slotRank,
        memberProfile: null,
        displayRank: slotRank,
        displayName: `Kỳ lân #${slotRank}`,
        displayPercent: `Top ${pct}%`,
        displayScore: 'Chờ lộ diện',
        isSelf: false,
        isPlaceholder: true,
      };
    });
  }, [allMembers, member]);

  const triggerOpen = () => {
    if (phase !== 'sealed') return;
    if (soundEnabled) unlockAudioContext();
    triggerMobileHaptic(18);
    setPhase('ripping');
    setTearProgress(1);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 1 });
    playFoilRustle(soundEnabled);
    setTimeout(() => {
      triggerMobileHaptic([55, 35, 90]);
      setPhase('revealed');
      setIsFlipped(false);
      onFlipChange?.(false);
      setTimeout(() => {
        onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
      }, 650);
    }, 560);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'sealed') return;
    e.stopPropagation();
    if (soundEnabled) unlockAudioContext();
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = packRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const nx = (px - 0.5) * 2;
      const ny = (0.5 - py) * 2;
      setGlare({
        nx,
        ny,
        rx: ny * 9,
        ry: nx * 11,
      });
      onShaderInteraction?.({
        nx,
        ny,
        impulse: phase === 'ripping' ? 1 : 0,
      });
    }

    if (phase === 'sealed' && dragStartRef.current) {
      const dx = Math.abs(e.clientX - dragStartRef.current.x);
      const dy = Math.abs(e.clientY - dragStartRef.current.y);
      // Let predominantly vertical swipes navigate slides without accidentally ripping the pack
      if (dy > dx * 1.15 && dy > 24) {
        dragStartRef.current = null;
        setTearProgress(0);
        return;
      }
      const dist = dx;
      const prog = Math.min(1, dist / 85);
      setTearProgress(prog);
      if (prog >= 0.65) {
        dragStartRef.current = null;
        triggerOpen();
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'sealed') return;
    if (dragStartRef.current) {
      const dx = Math.abs(e.clientX - dragStartRef.current.x);
      const dy = Math.abs(e.clientY - dragStartRef.current.y);
      dragStartRef.current = null;
      if (dx < 10 && dy < 10) {
        e.stopPropagation();
        triggerOpen();
      } else {
        setTearProgress(0);
      }
    }
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 16;
    const rx = (0.5 - py) * 14;
    setCardTilt({ rx, ry, gx: px * 100, gy: py * 100 });
    onShaderInteraction?.({ nx: (px - 0.5) * 2, ny: (0.5 - py) * 2, impulse: 0 });
  };

  const handleCardFlip = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    playCardFlip(soundEnabled);
    const next = !isFlipped;
    setIsFlipped(next);
    onFlipChange?.(next);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPhase('sealed');
    setTearProgress(0);
    setViewMode('rank');
    setIsFlipped(false);
    onFlipChange?.(false);
  };

  return (
    <div
      style={{
        paddingTop: 'max(68px, calc(env(safe-area-inset-top) + 54px))',
        paddingBottom: 'max(72px, calc(env(safe-area-inset-bottom) + 60px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center px-3 select-none overflow-hidden"
    >
      {/* Background slender silver 4-point stars */}
      <PrismSparklesLayer layer="background" />

      {/* Circulating shimmering holographic stardust particles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {orbitParticles.map((p) => (
          <motion.span
            key={p.id}
            animate={{
              x: [0, p.dx, 0],
              y: [0, p.dy, 0],
              opacity: [0.25, 0.85, 0.25],
              scale: [0.75, 1.3, 0.75],
            }}
            transition={{
              duration: p.duration,
              repeat: Infinity,
              delay: p.delay,
              ease: 'easeInOut',
            }}
            className="absolute rounded-full"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow: `0 0 10px ${p.color}`,
            }}
          />
        ))}
      </div>

      {/* Holographic Confetti & Golden-Cyan Light Burst when pack rips open */}
      {phase === 'ripping' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.3 }}
            animate={{ opacity: [0, 1, 0], scale: [0.4, 2.2, 2.8] }}
            transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
            className="h-64 w-64 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(251,191,36,0.85) 35%, rgba(6,182,212,0.75) 68%, transparent 100%)',
            }}
          />
          {confettiBurst.map((c) => (
            <motion.span
              key={c.id}
              initial={{ x: 0, y: -60, scale: 0.4, rotate: 0, opacity: 1 }}
              animate={{
                x: c.tx,
                y: c.ty,
                scale: [0.6, 1.25, 0.2],
                rotate: c.rot,
                opacity: [1, 1, 0],
              }}
              transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
              className="absolute"
              style={{
                width: `${c.w}px`,
                height: `${c.h}px`,
                backgroundColor: c.color,
                borderRadius: c.isDiamond ? '1px' : '2px',
                transform: c.isDiamond ? 'rotate(45deg)' : undefined,
                boxShadow: `0 0 12px ${c.color}`,
              }}
            />
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {phase !== 'revealed' ? (
          <motion.div
            key="foil-pack-stage"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.86, y: 30 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex flex-col items-center"
          >
            {/* Continuous gentle levitation wrapper while sealed */}
            <motion.div
              animate={
                phase === 'sealed'
                  ? {
                      y: [0, -10, 0, 6, 0],
                      rotateZ: [-0.45, 0.45, -0.45],
                    }
                  : { y: 0, rotateZ: 0 }
              }
              transition={
                phase === 'sealed'
                  ? {
                      y: { duration: 3.1, repeat: Infinity, ease: 'easeInOut' },
                      rotateZ: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
                    }
                  : { duration: 0.18 }
              }
              style={{ perspective: 1200 }}
            >
              {/* 3D Puffed Normal-Mapped Lagoon-Frozen Mylar Foil Pack */}
              <motion.div
                ref={packRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => {
                  setGlare({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
                  if (phase === 'sealed') setTearProgress(0);
                }}
                animate={{
                  rotateX: glare.rx,
                  rotateY: glare.ry,
                }}
                transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                className="relative flex flex-col w-[clamp(248px,37.5dvh,314px)] h-[clamp(350px,52.5dvh,446px)] cursor-grab active:cursor-grabbing touch-pan-y drop-shadow-[0_28px_60px_rgba(0,0,0,0.72)]"
                style={{ transformStyle: 'preserve-3d' }}
              >
              {/* Foreground large 3D prism stars overlapping Top 50 Foil Pack edges */}
              <PrismSparklesLayer layer="foreground" variant="card" />
              {/* Top Heat-Sealed Crimped Ridge + Animated Horizontal Swipe Shimmer Line */}
              <motion.div
                animate={
                  phase === 'ripping'
                    ? { y: -72, x: 28, rotate: -13, opacity: 0 }
                    : { y: -tearProgress * 14, rotate: -tearProgress * 3.5, opacity: 1 }
                }
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-20 h-[28px] shrink-0 w-full overflow-hidden border-b border-slate-900/15"
              >
                <FoilPouchShader mode="top-crimp" tiltX={glare.nx} tiltY={glare.ny} />

                {/* Animated horizontal swipe shimmer guide across the top tear-strip */}
                <motion.div
                  aria-hidden="true"
                  animate={{ x: ['-100%', '220%'] }}
                  transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.4 }}
                  className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/80 to-transparent skew-x-[-20deg]"
                />
                <div
                  className="absolute bottom-0 left-0 h-[2px] bg-[#0A0A0A]/45 transition-all"
                  style={{ width: `${Math.max(12, tearProgress * 100)}%` }}
                />
              </motion.div>

              {/* Main Puffed Bright Pearl-Silver Mylar Foil Body + Bottom Crimped Seam */}
              <div className="relative z-10 flex-1 min-h-0 w-full overflow-hidden">
                <FoilPouchShader
                  mode="pouch-body"
                  tiltX={glare.nx}
                  tiltY={glare.ny}
                  className="absolute inset-0"
                />

                {/* Right Edge Vertical Strip: Badge + 2026 (solid) + WRAPPED (outline) */}
                <div className="absolute top-4 right-2.5 flex flex-col items-center justify-start gap-1.5 text-[#0A0A0A] z-10 pointer-events-none">
                  <UnicornMark className="h-11 w-11 ring-1 ring-[#0A0A0A]/35 shadow-sm" />
                  <div
                    className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[clamp(22px,3.5dvh,29px)] leading-none font-extrabold tracking-[-0.025em] uppercase"
                    style={{ writingMode: 'vertical-rl' }}
                  >
                    <span className="text-[#0A0A0A]">2026</span>
                    <span className="text-wrapped-outline">WRAPPED</span>
                  </div>
                </div>

                {/* Left Side: Giant Stacked Flush-Left Display Typography */}
                <div className="relative z-10 flex h-full flex-col justify-between px-5 pt-7 pb-9 text-[#0A0A0A] pointer-events-none">
                  <div
                    className="pr-14 font-condensed-wrapped text-left text-[clamp(34px,5.5dvh,46px)] text-[#0A0A0A]"
                    style={{
                      fontWeight: 800,
                      lineHeight: 0.98,
                      letterSpacing: '-0.025em',
                    }}
                  >
                    <div>Top 50</div>
                    <div>Unicorn</div>
                    <div>2026</div>
                  </div>

                  {/* Full-width Bottom Pack Metadata sitting cleanly above the bottom crimp */}
                  <div className="flex items-end justify-between text-[#0A0A0A]">
                    <span
                      className="font-condensed-wrapped text-[18px] leading-none uppercase tracking-[-0.025em]"
                      style={{ fontWeight: 800 }}
                    >
                      BỘ THẺ
                    </span>
                    <span
                      className="font-condensed-wrapped tabular-nums text-[18px] leading-none tracking-[-0.025em]"
                      style={{ fontWeight: 800 }}
                    >
                      #1–50
                    </span>
                  </div>
                </div>
              </div>
              </motion.div>
            </motion.div>

            {/* Swipe Prompt Below Pack */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerOpen();
              }}
              className="mt-4 flex flex-col items-center text-center cursor-pointer focus:outline-none"
            >
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-white/95">
                Vuốt để khui ngay
              </span>
              <span className="mt-0.5 text-[14px] italic text-white/75">
                *sột soạt*
              </span>
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="foil-pack-revealed"
            initial={{ opacity: 0, y: 40, scale: 0.88 }}
            animate={{
              opacity: 1,
              x: [0, -5, 5, -3, 2, 0],
              y: [36, -6, 3, -1, 0],
              scale: [0.88, 1.04, 0.99, 1],
            }}
            transition={{
              duration: 0.44,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="relative z-10 flex h-full w-full flex-col items-center justify-center"
          >
            {viewMode === 'rank' ? (
              <div className="flex w-full flex-col items-center">
                <p className="mb-2 text-[15px] font-extrabold tracking-[-0.02em] text-[#A5B4FC]">
                  Thứ hạng 2026 của bạn
                </p>

                {/* 3D Interactive Perspective Container for Asymmetric Rank Card */}
                <div
                  ref={cardRef}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={() => {
                    setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
                    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
                  }}
                  className="perspective-1200 relative w-[clamp(292px,44.5dvh,378px)] max-w-[94%] h-[clamp(370px,55dvh,488px)]"
                >
                  {/* Foreground large iridescent 4-point prism stars overlapping Top 50 card edges */}
                  <PrismSparklesLayer layer="foreground" variant="card" />
                  <motion.div
                    role="button"
                    tabIndex={0}
                    aria-label={isFlipped ? 'Lật lại mặt trước thẻ thứ hạng' : 'Nhấn để xem dự án mặt sau thẻ'}
                    onClick={handleCardFlip}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCardFlip(e);
                      }
                    }}
                    initial={{ y: 50, rotate: -3 }}
                    animate={{
                      y: 0,
                      rotate: 0,
                      rotateY: isFlipped ? 180 + cardTilt.ry : cardTilt.ry,
                      rotateX: cardTilt.rx,
                    }}
                    transition={{
                      y: { type: 'spring', stiffness: 180, damping: 18 },
                      rotateY: { type: 'spring', stiffness: 185, damping: 20 },
                      rotateX: { type: 'spring', stiffness: 220, damping: 24 },
                    }}
                    className="preserve-3d relative h-full w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A5F3FC]"
                    style={{
                      borderTopLeftRadius: '72px',
                      borderTopRightRadius: '14px',
                      borderBottomRightRadius: '14px',
                      borderBottomLeftRadius: '14px',
                    }}
                  >
                    {/* FRONT FACE: Iridescent Gold-Aqua to Deep Violet-Indigo Card */}
                    <div
                      aria-hidden={isFlipped}
                      className="backface-hidden absolute inset-0"
                      style={{
                        overflow: 'hidden',
                        isolation: 'isolate',
                        WebkitMaskImage: '-webkit-radial-gradient(white, black)',
                        borderTopLeftRadius: '72px',
                        borderTopRightRadius: '14px',
                        borderBottomRightRadius: '14px',
                        borderBottomLeftRadius: '14px',
                        border: '1px solid rgba(255, 255, 255, 0.35)',
                        background:
                          'linear-gradient(150deg, #FDE68A 0%, #A7F3D0 22%, #6366F1 60%, #4C1D95 100%)',
                        opacity: isFlipped ? 0 : 1,
                        visibility: isFlipped ? 'hidden' : 'visible',
                        pointerEvents: isFlipped ? 'none' : 'auto',
                        zIndex: isFlipped ? 1 : 2,
                        transition: isFlipped
                          ? 'opacity 90ms ease, visibility 0ms linear 90ms'
                          : 'opacity 140ms ease 90ms, visibility 0ms linear 90ms',
                      }}
                    >
                      {/* Dynamic specular sheen strictly contained inside clipped frame */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-28 mix-blend-screen transition-opacity duration-150"
                        style={{
                          background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.48) 0%, rgba(167,243,208,0.16) 32%, transparent 62%)`,
                        }}
                      />

                      {/* Animated micro-glitter sparkles inside card */}
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                        {cardGlitter.map((dot, idx) => (
                          <motion.span
                            key={idx}
                            animate={{ opacity: [dot.opacity * 0.3, dot.opacity, dot.opacity * 0.3] }}
                            transition={{
                              duration: 2.1 + (idx % 4) * 0.45,
                              repeat: Infinity,
                              delay: dot.delay,
                              ease: 'easeInOut',
                            }}
                            className="absolute rounded-full bg-white"
                            style={{
                              left: `${dot.x}%`,
                              top: `${dot.y}%`,
                              width: `${dot.size}px`,
                              height: `${dot.size}px`,
                              boxShadow: dot.size > 2 ? '0 0 6px rgba(255,255,255,0.9)' : 'none',
                            }}
                          />
                        ))}
                      </div>

                      {/* Distinct Vertical Right-Side Strip: Single-Line 2026 WRAPPED */}
                      <div className="absolute top-0 right-0 bottom-0 w-[48px] bg-white/28 border-l border-white/25 flex flex-col items-center justify-between py-4 text-[#0A0A0A]">
                        <div className="flex flex-col items-center gap-1.5">
                          <UnicornMark className="w-10 h-10 ring-1 ring-[#0A0A0A]/35 shadow-sm" />
                          <div
                            className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[17.5px] leading-none font-extrabold tracking-[-0.025em] uppercase"
                            style={{ writingMode: 'vertical-rl' }}
                          >
                            2026 WRAPPED
                          </div>
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="whitespace-nowrap text-[9.5px] font-extrabold tracking-[0.12em] uppercase text-[#0A0A0A]/85"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          TOP 50 UNICORN
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="text-[12px] font-extrabold tabular-nums"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          {member.rank > 0 ? `#${member.rank} / 50` : 'CHỜ XẾP HẠNG'}
                        </div>
                      </div>

                      {/* Card Inner Content */}
                      <div className="relative flex h-full flex-col justify-between pr-[58px] pl-5 pt-5 pb-5 text-white">
                        {/* Large Circular Portrait with Crisp Metallic Rim */}
                        <div className="relative w-[clamp(122px,18dvh,170px)] h-[clamp(122px,18dvh,170px)] rounded-full p-[3px] bg-gradient-to-br from-white via-[#CFFAFE] to-[#FDE68A] shadow-[0_14px_34px_rgba(15,23,42,0.38)]">
                          <MemberPortrait
                            member={member}
                            className="h-full w-full"
                            roundedClass="rounded-full"
                            alt={member.name}
                          />
                        </div>

                        <div>
                          {/* Rank pill stacked cleanly above full name so name gets 100% width without ellipsis */}
                          <div className="mb-1.5 inline-flex items-center rounded-md bg-[#0F172A]/35 px-2.5 py-1 text-[13px] leading-none font-black tabular-nums text-[#FDE68A] ring-1 ring-white/20">
                            {member.rank > 0 ? `#${member.rank} / 50` : 'Chờ xếp hạng'}
                          </div>
                          <h3
                            className="font-condensed-wrapped font-extrabold text-white leading-[1.16] pb-0.5 break-words drop-shadow-[0_2px_8px_rgba(0,0,0,0.3)]"
                            style={{ fontSize: 'clamp(1.36rem, 5.6vw, 1.82rem)' }}
                          >
                            {member.name}
                          </h3>
                          <p className="mt-0.5 text-[12.5px] leading-[1.38] pb-0.5 font-semibold text-white/90 line-clamp-2">
                            {member.role} · {member.department}
                          </p>

                          <div className="my-2.5 h-[1px] w-full bg-white/50" />

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-white/80">
                                TỔNG ĐIỂM
                              </div>
                              <div className="mt-0.5 font-condensed-wrapped tabular-nums text-[23px] leading-none font-extrabold text-white">
                                {member.rankScore}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold tracking-[0.06em] uppercase text-white/80">
                                TOP % UNICORN
                              </div>
                              <div className="mt-0.5 font-condensed-wrapped tabular-nums text-[23px] leading-none font-extrabold text-white">
                                {member.topPercent}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* BACK FACE (180° flip): Same luminous gradient as front face with high-contrast text */}
                    <div
                      aria-hidden={!isFlipped}
                      className="backface-hidden rotate-y-180 absolute inset-0"
                      style={{
                        overflow: 'hidden',
                        isolation: 'isolate',
                        WebkitMaskImage: '-webkit-radial-gradient(white, black)',
                        borderTopLeftRadius: '72px',
                        borderTopRightRadius: '14px',
                        borderBottomRightRadius: '14px',
                        borderBottomLeftRadius: '14px',
                        border: '1px solid rgba(255, 255, 255, 0.35)',
                        background:
                          'linear-gradient(150deg, #FDE68A 0%, #A7F3D0 22%, #6366F1 60%, #4C1D95 100%)',
                        opacity: isFlipped ? 1 : 0,
                        visibility: isFlipped ? 'visible' : 'hidden',
                        pointerEvents: isFlipped ? 'auto' : 'none',
                        zIndex: isFlipped ? 2 : 1,
                        transition: isFlipped
                          ? 'opacity 140ms ease 90ms, visibility 0ms linear 90ms'
                          : 'opacity 90ms ease, visibility 0ms linear 90ms',
                      }}
                    >
                      {/* Mirrored specular sheen strictly contained inside clipped frame */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-28 mix-blend-screen transition-opacity duration-150"
                        style={{
                          background: `radial-gradient(circle at ${100 - cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.48) 0%, rgba(167,243,208,0.16) 32%, transparent 62%)`,
                        }}
                      />

                      <div className="absolute top-0 right-0 bottom-0 w-[48px] bg-white/28 border-l border-white/25 flex flex-col items-center justify-between py-4 text-[#0A0A0A]">
                        <div className="flex flex-col items-center gap-1.5">
                          <UnicornMark className="w-10 h-10 ring-1 ring-[#0A0A0A]/35 shadow-sm" />
                          <div
                            className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[17.5px] leading-none font-extrabold tracking-[-0.025em] uppercase"
                            style={{ writingMode: 'vertical-rl' }}
                          >
                            2026 WRAPPED
                          </div>
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="whitespace-nowrap text-[9.5px] font-extrabold tracking-[0.12em] uppercase text-[#0A0A0A]/85"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          TOP 50 UNICORN
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="text-[12px] font-extrabold tabular-nums"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          {member.rank > 0 ? `#${member.rank} / 50` : 'CHỜ XẾP HẠNG'}
                        </div>
                      </div>

                      <div className="relative flex h-full flex-col justify-between pr-[58px] pl-5 pt-6 pb-4">
                        <div>
                          <h3
                            className="font-condensed-wrapped font-extrabold text-[#0F172A] leading-[1.22] pb-0.5 break-words"
                            style={{ fontSize: 'clamp(1.34rem, 5.2vw, 1.7rem)' }}
                          >
                            {member.name}
                          </h3>

                          <div className="mt-2.5 divide-y divide-white/15 rounded-2xl border border-white/25 bg-[#0F172A]/60 px-3.5 py-0.5 backdrop-blur-md">
                            {member.projects.slice(0, 5).map((proj, idx) => (
                              <div key={proj.id || idx} className="py-1.5 flex items-baseline gap-2">
                                <span className="tabular-nums text-[13px] font-extrabold text-[#FDE68A] shrink-0">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[13.5px] font-bold text-white leading-[1.35]">
                                    {proj.name}
                                  </div>
                                  <div className="truncate text-[11px] leading-[1.35] text-white/80">
                                    {proj.role} {proj.impact.replace(/\s*·\s*/g, ' ')}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[12px] leading-[1.35] font-extrabold text-[#FDE68A] drop-shadow-[0_1px_4px_rgba(15,23,42,0.45)]">
                          <span className="truncate leading-[1.35]">{member.personality.archetype}</span>
                          <span className="shrink-0 tabular-nums text-white">
                            ~ {formatMemberNumber(getMemberMinutes(member))} phút
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </div>

                {/* Flip hint + Top 20 Showcase / Reset controls */}
                <div className="mt-3.5 flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCardFlip}
                    className="text-[12.5px] font-semibold text-white/80 hover:text-white transition-colors cursor-pointer"
                  >
                    {isFlipped ? 'Nhấn để lật mặt trước thẻ' : 'Nhấn thẻ để xem dự án mặt sau'}
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewMode('top20');
                      }}
                      className="min-h-[38px] rounded-lg bg-white/12 px-4 py-1.5 text-[12.5px] font-bold text-white hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      Xem Top 20 Bảng Vàng
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[38px] px-3 py-1.5 text-[12.5px] font-semibold text-white/70 hover:text-white transition-colors cursor-pointer"
                    >
                      Khui lại
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* 10-Card Leaderboard Showcase + Top 10 Member Ranking List */
              <div className="flex h-full w-full max-w-[368px] flex-col items-center">
                <div className="mb-2 text-center shrink-0">
                  <h3 className="font-display-wrapped text-[20px] leading-tight font-extrabold text-[#A5B4FC]">
                    Top 20 Unicorn 2026
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-white/65">
                    10 thẻ vinh danh &amp; danh sách 10 kỳ lân xuất sắc nhất
                  </p>
                </div>

                {/* Isolated Scroll Area: 10 Holographic Cards + Top 10 Ranking List */}
                <div
                  onWheel={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  className="no-scrollbar flex-1 min-h-0 w-full overflow-y-auto overscroll-contain touch-pan-y pr-0.5 pb-2"
                >
                  {/* 10 Cards Balanced Showcase (4 + 4 + 2 centered) */}
                  <div className="flex flex-wrap justify-center gap-2 px-1 pt-1">
                    {top10Slots.map((slot) => (
                      <div key={slot.memberProfile?.id ?? `slot-${slot.slotRank}`} className="w-[78px] shrink-0">
                        <MiniTopCard
                          slotRank={slot.slotRank}
                          displayRank={slot.displayRank}
                          displayName={slot.displayName}
                          displayPercent={slot.displayPercent}
                          memberProfile={slot.memberProfile}
                          isSelf={slot.isSelf}
                          isPlaceholder={slot.isPlaceholder}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Top 10 Ranking List */}
                  <div className="mt-4 rounded-2xl border border-white/14 bg-[#14141A]/75 px-3 py-2.5 backdrop-blur-md">
                    <div className="mb-2 flex items-center justify-between border-b border-white/12 pb-1.5">
                      <span className="text-[11px] font-extrabold tracking-[0.06em] uppercase text-[#D9F99D]">
                        Danh sách Top 10
                      </span>
                      <span className="text-[10.5px] font-semibold text-white/60">
                        10 / 50 thành viên
                      </span>
                    </div>

                    <div className="divide-y divide-white/10">
                      {top10Slots.map((slot) => (
                        <div
                          key={`row-${slot.memberProfile?.id ?? slot.slotRank}`}
                          className={`flex items-center gap-2.5 py-1.5 text-[12.5px] ${
                            slot.isSelf
                              ? 'font-extrabold text-[#FDE68A]'
                              : 'font-bold text-white/92'
                          }`}
                        >
                          <span
                            className={`w-6 shrink-0 text-center tabular-nums text-[11.5px] font-extrabold ${
                              slot.slotRank <= 3
                                ? 'text-[#D9F99D]'
                                : slot.isSelf
                                  ? 'text-[#FDE68A]'
                                  : 'text-white/65'
                            }`}
                          >
                            {slot.slotRank}
                          </span>

                          {slot.memberProfile ? (
                            <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-white/35">
                              <MemberPortrait
                                member={slot.memberProfile}
                                className="h-full w-full"
                                roundedClass="rounded-full"
                              />
                            </div>
                          ) : (
                            <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full border border-white/35">
                              <UnicornMark className="h-full w-full ring-0" />
                            </div>
                          )}

                          <span className="min-w-0 flex-1 truncate leading-[1.3]">
                            {slot.displayName}
                          </span>

                          <span className="shrink-0 tabular-nums text-[11px] opacity-75">
                            {slot.displayScore}
                          </span>

                          <span className="w-8 shrink-0 text-right tabular-nums text-[11px] opacity-85">
                            #{slot.displayRank}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sticky Footer Action Bar */}
                <div className="mt-2.5 flex shrink-0 flex-col items-center gap-1">
                  {member.rank > 10 && (
                    <span className="text-[11px] font-semibold text-[#FDE68A]/90">
                      Thứ hạng hiện tại của bạn: #{member.rank} / 50
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setViewMode('rank');
                    }}
                    className="min-h-[38px] rounded-lg bg-white/14 px-4 py-1.5 text-[12.5px] font-bold text-white hover:bg-white/22 transition-colors cursor-pointer"
                  >
                    {member.rank > 0
                      ? `← Quay lại thẻ #${member.rank} của bạn`
                      : '← Quay lại thẻ của bạn'}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MiniTopCard: React.FC<{
  slotRank: number;
  displayRank: number;
  displayName: string;
  displayPercent: string;
  memberProfile: MemberProfile | null;
  isSelf: boolean;
  isPlaceholder: boolean;
}> = ({
  slotRank,
  displayRank,
  displayName,
  displayPercent,
  memberProfile,
  isSelf,
  isPlaceholder,
}) => {
  const isTop3 = slotRank <= 3;
  return (
    <div
      className={`relative w-full aspect-[3/4] text-white ${isSelf ? 'z-10' : ''}`}
      style={{
        overflow: 'hidden',
        isolation: 'isolate',
        WebkitMaskImage: '-webkit-radial-gradient(white, black)',
        transform: isSelf ? 'scale(1.03)' : undefined,
        borderTopLeftRadius: '20px',
        borderTopRightRadius: '7px',
        borderBottomRightRadius: '7px',
        borderBottomLeftRadius: '7px',
        border: isSelf
          ? '1.5px solid rgba(253, 230, 138, 0.95)'
          : isTop3
            ? '1.2px solid rgba(217, 249, 157, 0.72)'
            : '1px solid rgba(255, 255, 255, 0.35)',
        background:
          'linear-gradient(152deg, #FDE68A 0%, #BAE6FD 28%, #818CF8 64%, #3730A3 100%)',
      }}
    >
      {/* Contained metallic holographic glare & sweeping light beam strictly clipped inside card */}
      {isSelf && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-25 mix-blend-screen"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(254,249,195,0.22) 45%, rgba(255,255,255,0.08) 100%)',
            }}
          />
          <motion.div
            aria-hidden="true"
            animate={{ x: ['-130%', '180%'] }}
            transition={{
              duration: 2.3,
              repeat: Infinity,
              repeatDelay: 0.9,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-y-0 w-[62%] skew-x-[-20deg] mix-blend-screen"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.82) 50%, rgba(254,249,195,0.4) 68%, transparent 100%)',
            }}
          />
        </>
      )}

      <div className="absolute top-0 right-0 bottom-0 w-[13px] bg-white/28 text-[#0A0A0A] flex flex-col items-center justify-between py-1 z-10">
        <span
          className="font-condensed-wrapped whitespace-nowrap text-[6px] font-extrabold tracking-tight uppercase"
          style={{ writingMode: 'vertical-rl' }}
        >
          2026
        </span>
        <span
          className="text-[6.5px] font-extrabold tabular-nums"
          style={{ writingMode: 'vertical-rl' }}
        >
          #{displayRank}
        </span>
      </div>

      <div className="relative z-10 flex h-full flex-col justify-between p-1.5 pr-4">
        <div
          className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full overflow-hidden flex items-center justify-center ${
            isSelf ? 'border-2 border-[#FDE68A]' : 'border border-white/70'
          }`}
        >
          {memberProfile ? (
            <MemberPortrait
              member={memberProfile}
              className="h-full w-full"
              roundedClass="rounded-full"
            />
          ) : (
            <UnicornMark className="h-full w-full ring-0" />
          )}
        </div>

        <div className="min-w-0">
          <div className="font-condensed-wrapped truncate text-[10.5px] font-extrabold leading-[1.25] text-white drop-shadow-[0_1px_4px_rgba(15,23,42,0.5)]">
            {displayName}
          </div>
          <div className="mt-0.5 border-t border-white/45 pt-0.5 flex items-center justify-between text-[7px] font-bold tabular-nums drop-shadow-[0_1px_3px_rgba(15,23,42,0.45)]">
            <span className="truncate">{displayPercent}</span>
            <span>#{displayRank}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
