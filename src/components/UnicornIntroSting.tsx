import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronLeft } from 'lucide-react';
import { MemberProfile } from '../types';
import { UnicornMark } from './UnicornMark';
import { FoilPouchShader } from './FoilPouchShader';
import { ShaderInteraction, ThermalVariant } from './ThermalShaderCanvas';
import {
  playFoilRustle,
  triggerMobileHaptic,
  unlockAudioContext,
} from '../utils/soundEffects';

export type IntroStep = 'logo' | 'seatbelt' | 'momentPrompt' | 'momentPack';

interface UnicornIntroStingProps {
  member: MemberProfile;
  initialStep?: IntroStep;
  soundEnabled?: boolean;
  isMusicPlaying?: boolean;
  onToggleSound?: () => void;
  onBackHome?: () => void;
  onVariantChange?: (variant: ThermalVariant) => void;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onComplete: () => void;
}

interface StardustParticle {
  id: number;
  dx: number;
  dy: number;
  size: number;
  delay: number;
  duration: number;
  isStar: boolean;
  color: string;
  rotateTo: number;
}

const INTRO_STARDUST: StardustParticle[] = [
  { id: 1, dx: -112, dy: -88, size: 14, delay: 0.12, duration: 2.8, isStar: true, color: '#D9F99D', rotateTo: 55 },
  { id: 2, dx: 118, dy: -74, size: 12, delay: 0.25, duration: 2.65, isStar: true, color: '#67E8F9', rotateTo: -45 },
  { id: 3, dx: -136, dy: 26, size: 5, delay: 0.18, duration: 2.7, isStar: false, color: '#EC4899', rotateTo: 0 },
  { id: 4, dx: 132, dy: 44, size: 13, delay: 0.34, duration: 2.75, isStar: true, color: '#FFFFFF', rotateTo: 70 },
  { id: 5, dx: -64, dy: -132, size: 4, delay: 0.3, duration: 2.5, isStar: false, color: '#A855F7', rotateTo: 0 },
  { id: 6, dx: 58, dy: -126, size: 5, delay: 0.15, duration: 2.85, isStar: false, color: '#D9F99D', rotateTo: 0 },
  { id: 7, dx: -92, dy: 108, size: 11, delay: 0.42, duration: 2.55, isStar: true, color: '#F9A8D4', rotateTo: -60 },
  { id: 8, dx: 96, dy: 114, size: 5, delay: 0.22, duration: 2.75, isStar: false, color: '#06B6D4', rotateTo: 0 },
  { id: 9, dx: 14, dy: -146, size: 12, delay: 0.38, duration: 2.6, isStar: true, color: '#C084FC', rotateTo: 40 },
  { id: 10, dx: -22, dy: 142, size: 4.5, delay: 0.28, duration: 2.7, isStar: false, color: '#FFFFFF', rotateTo: 0 },
  { id: 11, dx: -146, dy: -22, size: 10, delay: 0.48, duration: 2.45, isStar: true, color: '#67E8F9', rotateTo: 35 },
  { id: 12, dx: 148, dy: -18, size: 4, delay: 0.4, duration: 2.5, isStar: false, color: '#D9F99D', rotateTo: 0 },
  { id: 13, dx: -52, dy: 74, size: 4, delay: 0.1, duration: 2.9, isStar: false, color: '#A855F7', rotateTo: 0 },
  { id: 14, dx: 68, dy: -46, size: 9, delay: 0.52, duration: 2.4, isStar: true, color: '#FFFFFF', rotateTo: -50 },
];

export const UnicornIntroSting: React.FC<UnicornIntroStingProps> = ({
  member,
  initialStep = 'logo',
  soundEnabled = true,
  isMusicPlaying = false,
  onToggleSound,
  onBackHome,
  onVariantChange,
  onShaderInteraction,
  onComplete,
}) => {
  const [step, setStep] = useState<IntroStep>(initialStep);
  const [packPhase, setPackPhase] = useState<'sealed' | 'ripping'>('sealed');
  const [tearProgress, setTearProgress] = useState(0);
  const [glare, setGlare] = useState({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const packDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const packRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const ripTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const waveActive = isMusicPlaying && soundEnabled;

  // Shimmering holographic stardust particles circulating around the moment foil pack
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

  // Keep parent ThermalShaderCanvas synced with the current intro step
  useEffect(() => {
    onVariantChange?.(step === 'momentPack' ? 'pack' : 'days');
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
  }, [step, onVariantChange, onShaderInteraction]);

  useEffect(() => {
    return () => {
      if (ripTimerRef.current !== null) {
        window.clearTimeout(ripTimerRef.current);
      }
    };
  }, []);

  // Phase 1: Logo grows slowly and dissolves very gently over ~4.6 seconds, then reveals seatbelt screen
  useEffect(() => {
    if (step !== 'logo') return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 400 : 4600;
    const timer = window.setTimeout(() => {
      setStep('seatbelt');
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [step]);

  const triggerOpenMomentPack = useCallback(() => {
    if (packPhase === 'ripping') return;
    if (soundEnabled) unlockAudioContext();
    triggerMobileHaptic(18);
    setPackPhase('ripping');
    setTearProgress(1);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 1 });
    playFoilRustle(soundEnabled);
    ripTimerRef.current = window.setTimeout(() => {
      triggerMobileHaptic([55, 35, 90]);
      onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
      onCompleteRef.current();
    }, 560);
  }, [onShaderInteraction, packPhase, soundEnabled]);

  const goForwardStep = useCallback(() => {
    if (soundEnabled) unlockAudioContext();
    if (step === 'logo') {
      setStep('seatbelt');
    } else if (step === 'seatbelt') {
      setStep('momentPrompt');
    } else if (step === 'momentPrompt') {
      setPackPhase('sealed');
      setTearProgress(0);
      setStep('momentPack');
    } else if (step === 'momentPack') {
      triggerOpenMomentPack();
    }
  }, [soundEnabled, step, triggerOpenMomentPack]);

  const goBackwardStep = useCallback(() => {
    if (packPhase === 'ripping') return;
    if (soundEnabled) unlockAudioContext();
    if (step === 'momentPack') {
      setTearProgress(0);
      setStep('momentPrompt');
    } else if (step === 'momentPrompt') {
      setStep('seatbelt');
    }
  }, [packPhase, soundEnabled, step]);

  // Keyboard navigation on intro screens
  useEffect(() => {
    if (step === 'logo') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowRight' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        goForwardStep();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        goBackwardStep();
      } else if (e.key === 'Escape') {
        onBackHome?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, goForwardStep, goBackwardStep, onBackHome]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (step === 'logo' || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = touchStartRef.current.y - t.clientY; // positive = swipe up
    touchStartRef.current = null;
    if (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx) * 0.9) {
      if (dy > 0) goForwardStep();
      else goBackwardStep();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (step === 'logo' || e.pointerType === 'touch' || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = pointerStartRef.current.y - e.clientY;
    pointerStartRef.current = null;
    if (Math.abs(dy) > 32 && Math.abs(dy) > Math.abs(dx) * 0.9) {
      if (dy > 0) goForwardStep();
      else goBackwardStep();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (step === 'logo') return;
    if (Math.abs(e.deltaY) <= 18 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 480) return;
    wheelLockRef.current = now;
    if (e.deltaY > 0) goForwardStep();
    else goBackwardStep();
  };

  // Foil pouch horizontal tear / glare interactions
  const handlePackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (packPhase !== 'sealed') return;
    e.stopPropagation();
    if (soundEnabled) unlockAudioContext();
    packDragStartRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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
        impulse: packPhase === 'ripping' ? 1 : 0,
      });
    }

    if (packPhase === 'sealed' && packDragStartRef.current) {
      const dx = Math.abs(e.clientX - packDragStartRef.current.x);
      const dy = Math.abs(e.clientY - packDragStartRef.current.y);
      if (dy > dx * 1.15 && dy > 24) {
        packDragStartRef.current = null;
        setTearProgress(0);
        return;
      }
      const prog = Math.min(1, dx / 85);
      setTearProgress(prog);
      if (prog >= 0.65) {
        packDragStartRef.current = null;
        triggerOpenMomentPack();
      }
    }
  };

  const handlePackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (packPhase !== 'sealed') return;
    if (packDragStartRef.current) {
      const dx = Math.abs(e.clientX - packDragStartRef.current.x);
      const dy = Math.abs(e.clientY - packDragStartRef.current.y);
      packDragStartRef.current = null;
      if (dx < 10 && dy < 10) {
        e.stopPropagation();
        triggerOpenMomentPack();
      } else {
        setTearProgress(0);
      }
    }
  };

  const renderTopBar = () => (
    <div
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      style={{
        paddingTop: 'max(18px, calc(env(safe-area-inset-top) + 14px))',
      }}
      className="absolute top-0 right-0 left-0 z-30 flex items-center justify-between px-3.5"
    >
      <button
        type="button"
        onClick={() => onBackHome?.()}
        aria-label="Quay lại trang chủ"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <div className="flex items-center justify-center">
        <UnicornMark className="h-12 w-12 ring-1 ring-white/45 shadow-[0_4px_16px_rgba(0,0,0,0.7)]" />
      </div>

      <button
        type="button"
        onClick={() => onToggleSound?.()}
        aria-label={waveActive ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
      >
        <span className="flex h-[18px] items-center justify-center gap-[2.5px]" aria-hidden="true">
          {[6, 13, 17, 11, 7].map((h, i) => (
            <span
              key={i}
              style={{ height: waveActive ? `${h}px` : '3px' }}
              className={`w-[2.5px] rounded-full transition-all ${
                waveActive ? 'bg-[#D9F99D]' : 'bg-white/45'
              }`}
            />
          ))}
        </span>
      </button>
    </div>
  );

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
      onClick={() => {
        if (step === 'logo') {
          if (soundEnabled) unlockAudioContext();
          setStep('seatbelt');
        }
      }}
      className="fixed inset-0 z-40 flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none touch-none select-none"
    >
      <AnimatePresence mode="wait">
        {step === 'logo' && (
          <motion.div
            key="intro-logo-sting"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 4.6, times: [0, 0.1, 0.84, 1], ease: 'easeInOut' }}
            className="fixed inset-0 flex items-center justify-center bg-[#141414]/62 backdrop-blur-sm cursor-pointer"
          >
            {/* Layer 1: Organic Iridescent Nebula Cloud dissolving outward like ink in water */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.4, opacity: 0, rotate: 0 }}
              animate={{
                scale: [0.4, 0.94, 1.28, 1.5],
                opacity: [0, 0.85, 0.58, 0],
                rotate: [0, 10, 19, 25],
              }}
              transition={{
                duration: 4.5,
                times: [0, 0.25, 0.65, 1],
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute h-72 w-72 sm:h-80 sm:w-80"
              style={{
                borderRadius: '44% 56% 51% 49% / 49% 43% 57% 51%',
                filter: 'blur(36px)',
                mixBlendMode: 'screen',
                background: [
                  'radial-gradient(circle at 28% 34%, rgba(168,85,247,0.92) 0%, transparent 56%)',
                  'radial-gradient(circle at 72% 36%, rgba(236,72,153,0.86) 0%, transparent 54%)',
                  'radial-gradient(circle at 42% 72%, rgba(6,182,212,0.88) 0%, transparent 56%)',
                  'radial-gradient(circle at 68% 70%, rgba(217,249,157,0.58) 0%, transparent 48%)',
                ].join(', '),
              }}
            />

            {/* Layer 2: Soft secondary watercolor aurora mist veil */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
              animate={{
                scale: [0.4, 0.98, 1.32, 1.5],
                opacity: [0, 0.62, 0.42, 0],
                rotate: [-6, 8, 18, 25],
              }}
              transition={{
                duration: 4.5,
                times: [0, 0.28, 0.68, 1],
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute h-80 w-80 sm:h-[22rem] sm:w-[22rem]"
              style={{
                borderRadius: '52% 48% 44% 56% / 46% 54% 48% 52%',
                filter: 'blur(36px)',
                mixBlendMode: 'screen',
                background:
                  'conic-gradient(from 32deg at 50% 50%, rgba(168,85,247,0.68), rgba(236,72,153,0.68), rgba(6,182,212,0.68), rgba(217,249,157,0.45), rgba(168,85,247,0.68))',
              }}
            />

            {/* Stardust Sparkles: 14 glowing particles & 4-point stars drifting out from center */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              {INTRO_STARDUST.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    x: [0, p.dx * 0.55, p.dx],
                    y: [0, p.dy * 0.55, p.dy],
                    scale: [0, 1.15, 0.85, 0],
                    opacity: [0, 0.95, 0.68, 0],
                    rotate: p.isStar ? [0, p.rotateTo] : 0,
                  }}
                  transition={{
                    duration: p.duration + 1.05,
                    delay: p.delay,
                    times: [0, 0.28, 0.68, 1],
                    ease: 'easeOut',
                  }}
                  style={{ mixBlendMode: 'screen' }}
                  className="absolute flex items-center justify-center"
                >
                  {p.isStar ? (
                    <svg
                      width={p.size}
                      height={p.size}
                      viewBox="0 0 24 24"
                      fill="none"
                      style={{ filter: `drop-shadow(0 0 6px ${p.color})` }}
                    >
                      <path
                        d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z"
                        fill={p.color}
                      />
                    </svg>
                  ) : (
                    <span
                      style={{
                        width: `${p.size}px`,
                        height: `${p.size}px`,
                        backgroundColor: p.color,
                        boxShadow: `0 0 8px ${p.color}, 0 0 14px ${p.color}`,
                      }}
                      className="block rounded-full"
                    />
                  )}
                </motion.span>
              ))}
            </div>

            {/* Official Unicorn Logo: calm growth and long gentle fade-out over ~4.5s */}
            <motion.div
              initial={{ scale: 0.56, opacity: 0 }}
              animate={{
                scale: [0.56, 0.88, 1.1, 1.26, 1.38],
                opacity: [0, 1, 1, 0.52, 0],
                filter: ['blur(2px)', 'blur(0px)', 'blur(0px)', 'blur(2px)', 'blur(8px)'],
              }}
              transition={{
                duration: 4.5,
                times: [0, 0.2, 0.52, 0.78, 1],
                ease: 'easeInOut',
              }}
              className="relative flex items-center justify-center"
            >
              <UnicornMark className="h-32 w-32 sm:h-36 sm:w-36 shadow-[0_0_46px_rgba(168,85,247,0.45)]" />
            </motion.div>
          </motion.div>
        )}

        {step === 'seatbelt' && (
          <motion.div
            key="intro-seatbelt-prompt"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-[100dvh] w-full flex-col items-center justify-center px-6 md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]"
          >
            {renderTopBar()}

            {/* Pure Centered Chunky Lavender Headline matching reference */}
            <motion.h1
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="font-display-wrapped glow-lavender max-w-[330px] text-center text-[clamp(28px,4.4dvh,36px)] leading-[1.18] font-black tracking-[-0.03em] text-[#A5B4FC] text-balance"
            >
              Thắt dây an toàn nào, {member.name}
            </motion.h1>

            {/* Minimal Bottom Swipe-Up Cue */}
            <motion.button
              type="button"
              onClick={goForwardStep}
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                bottom: 'max(18px, calc(env(safe-area-inset-bottom) + 12px))',
              }}
              aria-label="Lướt lên để tiếp tục"
              className="absolute flex flex-col items-center gap-0.5 px-4 py-1 text-white/90 hover:text-white cursor-pointer focus:outline-none"
            >
              <ArrowUp className="h-4 w-4 stroke-[2.5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
              <span className="text-[11px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                Lướt lên
              </span>
            </motion.button>
          </motion.div>
        )}

        {step === 'momentPrompt' && (
          <motion.div
            key="intro-moment-prompt"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-[100dvh] w-full flex-col items-center justify-center px-6 md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]"
          >
            {renderTopBar()}

            {/* Pure Centered Chunky Lavender Narrative Prompt before the Moment Foil Pack */}
            <motion.h1
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="font-display-wrapped glow-lavender max-w-[340px] text-center text-[clamp(22px,3.4dvh,29px)] leading-[1.28] font-black tracking-[-0.03em] text-[#A5B4FC] text-balance"
            >
              Trước khi mô tả về bạn, hãy cùng nhau xem lại khoảnh khắc từ lúc tham gia Nhà Unicorn năm 2026 nhé
            </motion.h1>

            {/* Bottom Swipe Navigation Cues */}
            <div
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              style={{
                bottom: 'max(18px, calc(env(safe-area-inset-bottom) + 12px))',
              }}
              className="absolute flex items-center justify-center gap-5"
            >
              <button
                type="button"
                onClick={goBackwardStep}
                aria-label="Vuốt xuống để xem lại"
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/75 hover:text-white transition-colors cursor-pointer focus:outline-none"
              >
                <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt xuống
                </span>
              </button>

              <motion.button
                type="button"
                onClick={goForwardStep}
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                aria-label="Lướt lên để mở bao thẻ khoảnh khắc"
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/95 hover:text-white cursor-pointer focus:outline-none"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[11px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Lướt lên
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === 'momentPack' && (
          <motion.div
            key="intro-moment-pack"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -24 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-[100dvh] w-full flex-col items-center justify-center px-5 md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]"
          >
            {renderTopBar()}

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
            {packPhase === 'ripping' && (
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

            {/* Exact Copy of the Levitating 3D Foil Pouch */}
            <div className="relative z-10 flex flex-col items-center">
              <motion.div
                animate={
                  packPhase === 'sealed'
                    ? {
                        y: [0, -10, 0, 6, 0],
                        rotateZ: [-0.45, 0.45, -0.45],
                      }
                    : { y: 0, rotateZ: 0 }
                }
                transition={
                  packPhase === 'sealed'
                    ? {
                        y: { duration: 3.1, repeat: Infinity, ease: 'easeInOut' },
                        rotateZ: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
                      }
                    : { duration: 0.18 }
                }
                style={{ perspective: 1200 }}
              >
                <motion.div
                  ref={packRef}
                  onPointerDown={handlePackPointerDown}
                  onPointerMove={handlePackPointerMove}
                  onPointerUp={handlePackPointerUp}
                  onPointerLeave={() => {
                    setGlare({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
                    if (packPhase === 'sealed') setTearProgress(0);
                  }}
                  animate={{
                    rotateX: glare.rx,
                    rotateY: glare.ry,
                  }}
                  transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                  className="relative flex flex-col w-[clamp(248px,37.5dvh,314px)] h-[clamp(350px,52.5dvh,446px)] cursor-grab active:cursor-grabbing touch-pan-y ring-1 ring-white/50 drop-shadow-[0_28px_60px_rgba(0,0,0,0.72)]"
                  style={{ transformStyle: 'preserve-3d' }}
                >
                  {/* Top Heat-Sealed Crimped Ridge + Animated Horizontal Swipe Shimmer Line */}
                  <motion.div
                    animate={
                      packPhase === 'ripping'
                        ? { y: -72, x: 28, rotate: -13, opacity: 0 }
                        : { y: -tearProgress * 14, rotate: -tearProgress * 3.5, opacity: 1 }
                    }
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-20 h-[28px] shrink-0 w-full overflow-hidden border-b border-slate-900/15"
                  >
                    <FoilPouchShader mode="top-crimp" tiltX={glare.nx} tiltY={glare.ny} />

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
                        className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[clamp(26px,4.1dvh,34px)] leading-none font-black tracking-[-0.025em] uppercase"
                        style={{ writingMode: 'vertical-rl' }}
                      >
                        <span className="text-[#0A0A0A]">2026</span>
                        <span className="text-wrapped-outline">WRAPPED</span>
                      </div>
                    </div>

                    {/* Left Side: Giant Condensed Black Stacked Flush-Left Typography */}
                    <div className="relative z-10 flex h-full flex-col justify-between px-5 pt-7 pb-9 text-[#0A0A0A] pointer-events-none">
                      <div
                        className="pr-12 font-condensed-wrapped text-left text-[clamp(44px,6.9dvh,58px)] text-[#0A0A0A]"
                        style={{
                          fontWeight: 900,
                          lineHeight: 0.96,
                          letterSpacing: '-0.035em',
                        }}
                      >
                        <div>Khoảnh</div>
                        <div>Khắc</div>
                        <div>2026</div>
                      </div>

                      {/* Full-width Bottom Pack Metadata sitting cleanly above the bottom crimp */}
                      <div className="flex items-end justify-between text-[#0A0A0A]">
                        <span
                          className="font-condensed-wrapped text-[20px] leading-none uppercase tracking-[-0.02em]"
                          style={{ fontWeight: 900 }}
                        >
                          BỘ THẺ
                        </span>
                        <span
                          className="font-condensed-wrapped tabular-nums text-[19px] leading-none tracking-[-0.02em]"
                          style={{ fontWeight: 900 }}
                        >
                          KÝ ỨC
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
                  triggerOpenMomentPack();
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
            </div>

            {/* Bottom Swipe Navigation Cues */}
            <div
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              style={{
                bottom: 'max(14px, calc(env(safe-area-inset-bottom) + 10px))',
              }}
              className="absolute flex items-center justify-center gap-5"
            >
              <button
                type="button"
                onClick={goBackwardStep}
                aria-label="Vuốt xuống để xem lại"
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/75 hover:text-white transition-colors cursor-pointer focus:outline-none"
              >
                <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt xuống
                </span>
              </button>

              <motion.button
                type="button"
                onClick={triggerOpenMomentPack}
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                aria-label="Lướt lên để vào Slide 1"
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/95 hover:text-white cursor-pointer focus:outline-none"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[11px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Lướt lên
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
