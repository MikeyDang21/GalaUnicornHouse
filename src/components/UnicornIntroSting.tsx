import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { MemberProfile } from '../types';
import { UnicornMark } from './UnicornMark';
import { FoilPouchShader } from './FoilPouchShader';
import { PrismSparklesLayer } from './PrismSparklesLayer';
import { ShaderInteraction, ThermalVariant } from './ThermalShaderCanvas';
import {
  playCardFlip,
  playFoilRustle,
  triggerMobileHaptic,
  unlockAudioContext,
} from '../utils/soundEffects';

export type IntroStep = 'logo' | 'seatbelt' | 'momentPrompt' | 'momentPack';
export type MomentPackPhase = 'sealed' | 'ripping' | 'revealed';

interface UnicornIntroStingProps {
  member: MemberProfile;
  initialStep?: IntroStep;
  initialPackPhase?: MomentPackPhase;
  soundEnabled?: boolean;
  isMusicPlaying?: boolean;
  onToggleSound?: () => void;
  onBackHome?: () => void;
  onVariantChange?: (variant: ThermalVariant) => void;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onComplete: () => void;
}

interface MomentPhotoItem {
  order: number;
  src: string;
}

const MOMENT_GALLERY_PHOTOS: MomentPhotoItem[] = [
  { order: 1, src: '/assets/aistudio/1_63ce9c86.jpg' },
  { order: 2, src: '/assets/aistudio/2_82783b0b.jpg' },
  { order: 3, src: '/assets/aistudio/3_9bc76fd7.jpg' },
  { order: 4, src: '/assets/aistudio/4_6c50b310.jpg' },
  { order: 5, src: '/assets/aistudio/5_eab10e62.jpg' },
  { order: 6, src: '/assets/aistudio/6_eef1b341.jpg' },
  { order: 7, src: '/assets/aistudio/7_70684bbd.jpg' },
  { order: 9, src: '/assets/aistudio/9_179c2bb9.jpg' },
  { order: 10, src: '/assets/aistudio/10_80baac16.jpg' },
  { order: 11, src: '/assets/aistudio/11_0a07d549.jpg' },
  { order: 12, src: '/assets/aistudio/12_97ef38a9.jpg' },
  { order: 13, src: '/assets/aistudio/13_6f488468.jpg' },
  { order: 14, src: '/assets/aistudio/14_646d49b7.jpg' },
  { order: 15, src: '/assets/aistudio/15_29a37361.jpg' },
  { order: 16, src: '/assets/aistudio/16_40305ccc.jpg' },
  { order: 17, src: '/assets/aistudio/17_3ad64fbe.jpg' },
  { order: 18, src: '/assets/aistudio/18jpg_e131e9aa.jpg' },
  { order: 19, src: '/assets/aistudio/18_b5d2d613.jpeg' },
  { order: 20, src: '/assets/aistudio/19_dfb98812.jpg' },
  { order: 21, src: '/assets/aistudio/20_e9c349e3.jpg' },
  { order: 22, src: '/assets/aistudio/21_7a1ec4e7.jpg' },
  { order: 23, src: '/assets/aistudio/22_96c51510.jpg' },
];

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
  initialPackPhase = 'sealed',
  soundEnabled = true,
  isMusicPlaying = false,
  onToggleSound,
  onBackHome,
  onVariantChange,
  onShaderInteraction,
  onComplete,
}) => {
  const [step, setStep] = useState<IntroStep>(initialStep);
  const [packPhase, setPackPhase] = useState<MomentPackPhase>(initialPackPhase);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [photoDir, setPhotoDir] = useState(1);
  const [tearProgress, setTearProgress] = useState(0);
  const [glare, setGlare] = useState({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const packDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const packRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const ripTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const waveActive = isMusicPlaying && soundEnabled;
  const activePhoto = MOMENT_GALLERY_PHOTOS[photoIdx] ?? MOMENT_GALLERY_PHOTOS[0];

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

  // Fine twinkling micro-glitter sparkles inside the revealed moment card (matches Slide 5)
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

  // Keep parent ThermalShaderCanvas synced with the current intro step
  useEffect(() => {
    onVariantChange?.(step === 'momentPack' ? 'pack' : 'days');
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
  }, [step, onVariantChange, onShaderInteraction]);

  // Preload adjacent gallery images when card is revealed for zero-flicker browsing
  useEffect(() => {
    if (step !== 'momentPack' || packPhase !== 'revealed') return;
    const total = MOMENT_GALLERY_PHOTOS.length;
    const preloadIndices = [
      (photoIdx + 1) % total,
      (photoIdx + 2) % total,
      (photoIdx - 1 + total) % total,
    ];
    preloadIndices.forEach((idx) => {
      const img = new Image();
      img.src = MOMENT_GALLERY_PHOTOS[idx].src;
    });
  }, [packPhase, photoIdx, step]);

  useEffect(() => {
    return () => {
      if (ripTimerRef.current !== null) {
        window.clearTimeout(ripTimerRef.current);
      }
    };
  }, []);

  // Phase 1: Logo blooms crisply and dissolves over ~1.85s, then immediately reveals seatbelt screen
  useEffect(() => {
    if (step !== 'logo') return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 250 : 1850;
    const timer = window.setTimeout(() => {
      setStep('seatbelt');
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [step]);

  const triggerOpenMomentPack = useCallback(() => {
    if (packPhase !== 'sealed') return;
    if (soundEnabled) unlockAudioContext();
    triggerMobileHaptic(18);
    setPackPhase('ripping');
    setTearProgress(1);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 1 });
    playFoilRustle(soundEnabled);
    ripTimerRef.current = window.setTimeout(() => {
      triggerMobileHaptic([55, 35, 90]);
      setPackPhase('revealed');
      setPhotoIdx(0);
      setPhotoDir(1);
      window.setTimeout(() => {
        onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
      }, 650);
    }, 560);
  }, [onShaderInteraction, packPhase, soundEnabled]);

  const goNextPhoto = useCallback(() => {
    if (soundEnabled) unlockAudioContext();
    playCardFlip(soundEnabled);
    setPhotoDir(1);
    setPhotoIdx((prev) => (prev + 1) % MOMENT_GALLERY_PHOTOS.length);
  }, [soundEnabled]);

  const goPrevPhoto = useCallback(() => {
    if (soundEnabled) unlockAudioContext();
    playCardFlip(soundEnabled);
    setPhotoDir(-1);
    setPhotoIdx(
      (prev) => (prev - 1 + MOMENT_GALLERY_PHOTOS.length) % MOMENT_GALLERY_PHOTOS.length
    );
  }, [soundEnabled]);

  const handleResetMomentPack = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (soundEnabled) unlockAudioContext();
      setPackPhase('sealed');
      setTearProgress(0);
      setPhotoIdx(0);
    },
    [soundEnabled]
  );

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
      if (packPhase === 'sealed') {
        triggerOpenMomentPack();
      } else if (packPhase === 'revealed') {
        onCompleteRef.current();
      }
    }
  }, [packPhase, soundEnabled, step, triggerOpenMomentPack]);

  const goBackwardStep = useCallback(() => {
    if (packPhase === 'ripping') return;
    if (soundEnabled) unlockAudioContext();
    if (step === 'momentPack') {
      setTearProgress(0);
      setPackPhase('sealed');
      setStep('momentPrompt');
    } else if (step === 'momentPrompt') {
      setStep('seatbelt');
    }
  }, [packPhase, soundEnabled, step]);

  // Keyboard navigation on intro screens
  useEffect(() => {
    if (step === 'logo') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (step === 'momentPack' && packPhase === 'revealed') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNextPhoto();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrevPhoto();
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goForwardStep();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          goBackwardStep();
          return;
        }
      }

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
  }, [
    step,
    packPhase,
    goForwardStep,
    goBackwardStep,
    goNextPhoto,
    goPrevPhoto,
    onBackHome,
  ]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = touchStartRef.current.y - t.clientY; // positive = swipe up
    touchStartRef.current = null;

    if (step === 'logo') {
      if (Math.abs(dy) > 22 || Math.abs(dx) > 22) {
        goForwardStep();
      }
      return;
    }

    if (
      step === 'momentPack' &&
      packPhase === 'revealed' &&
      Math.abs(dx) > 28 &&
      Math.abs(dx) > Math.abs(dy) * 1.05
    ) {
      if (dx < 0) goNextPhoto();
      else goPrevPhoto();
      return;
    }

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
    if (e.pointerType === 'touch' || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = pointerStartRef.current.y - e.clientY;
    pointerStartRef.current = null;

    if (step === 'logo') {
      if (Math.abs(dy) > 24) {
        goForwardStep();
      }
      return;
    }

    if (
      step === 'momentPack' &&
      packPhase === 'revealed' &&
      Math.abs(dx) > 32 &&
      Math.abs(dx) > Math.abs(dy) * 1.05
    ) {
      if (dx < 0) goNextPhoto();
      else goPrevPhoto();
      return;
    }

    if (Math.abs(dy) > 32 && Math.abs(dy) > Math.abs(dx) * 0.9) {
      if (dy > 0) goForwardStep();
      else goBackwardStep();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) <= 18 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 480) return;
    wheelLockRef.current = now;
    if (step === 'logo') {
      if (e.deltaY > 0) goForwardStep();
      return;
    }
    if (e.deltaY > 0) goForwardStep();
    else goBackwardStep();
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
      <AnimatePresence>
        {step === 'logo' && (
          <motion.div
            key="intro-logo-sting"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0.15] }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: 'easeOut' } }}
            transition={{ duration: 1.85, times: [0, 0.14, 0.78, 1], ease: 'easeInOut' }}
            className="fixed inset-0 flex items-center justify-center bg-[#141414]/58 cursor-pointer"
          >
            {/* Layer 1: Organic Iridescent Nebula Cloud dissolving outward */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.45, opacity: 0, rotate: 0 }}
              animate={{
                scale: [0.45, 0.96, 1.3],
                opacity: [0, 0.85, 0.15],
                rotate: [0, 12, 22],
              }}
              transition={{
                duration: 1.85,
                times: [0, 0.35, 1],
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute h-72 w-72 sm:h-80 sm:w-80"
              style={{
                borderRadius: '44% 56% 51% 49% / 49% 43% 57% 51%',
                filter: 'blur(28px)',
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
              initial={{ scale: 0.45, opacity: 0, rotate: -6 }}
              animate={{
                scale: [0.45, 1.0, 1.34],
                opacity: [0, 0.62, 0.1],
                rotate: [-6, 10, 22],
              }}
              transition={{
                duration: 1.85,
                times: [0, 0.38, 1],
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute h-80 w-80 sm:h-[22rem] sm:w-[22rem]"
              style={{
                borderRadius: '52% 48% 44% 56% / 46% 54% 48% 52%',
                filter: 'blur(28px)',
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
                    duration: Math.min(1.85, p.duration * 0.65),
                    delay: p.delay * 0.4,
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

            {/* Official Unicorn Logo: GPU-accelerated scale & opacity sting (fast mobile-safe) */}
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{
                scale: [0.6, 0.96, 1.12, 1.24],
                opacity: [0, 1, 1, 0.15],
              }}
              transition={{
                duration: 1.85,
                times: [0, 0.22, 0.72, 1],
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
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18, transition: { duration: 0.18, ease: 'easeOut' } }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 flex flex-col items-center justify-center px-6"
          >
            <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]">
              {renderTopBar()}

              {/* Pure Centered Chunky Lavender Headline matching reference */}
              <motion.h1
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="font-display-wrapped glow-lavender max-w-[330px] text-center text-[clamp(28px,4.4dvh,36px)] leading-[1.18] font-black tracking-[-0.03em] text-[#A5B4FC] text-balance"
              >
                Thắt dây an toàn nào,{' '}
                <span
                  className="text-[#FF79C6]"
                  style={{ textShadow: '0 0 22px rgba(244, 114, 182, 0.55)' }}
                >
                  {member.name}
                </span>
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
            </div>
          </motion.div>
        )}

        {step === 'momentPrompt' && (
          <motion.div
            key="intro-moment-prompt"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18, transition: { duration: 0.18, ease: 'easeOut' } }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 flex flex-col items-center justify-center px-6"
          >
            <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]">
              {renderTopBar()}

              {/* Pure Centered Chunky Lavender Narrative Prompt before the Moment Foil Pack */}
              <motion.h1
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                className="font-display-wrapped glow-lavender max-w-[340px] text-center text-[clamp(22px,3.4dvh,29px)] leading-[1.28] font-black tracking-[-0.03em] text-[#A5B4FC] text-balance"
              >
                Trước khi mô tả về bạn, hãy cùng nhau xem lại khoảnh khắc từ lúc tham gia{' '}
                <span
                  className="text-[#FF79C6]"
                  style={{ textShadow: '0 0 18px rgba(244, 114, 182, 0.5)' }}
                >
                  Nhà Unicorn
                </span>{' '}
                năm 2026 nhé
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
                <motion.button
                  type="button"
                  onClick={goBackwardStep}
                  animate={{ y: [0, 4, 0] }}
                  transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                  aria-label="Vuốt xuống để xem lại"
                  className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/80 hover:text-white transition-colors cursor-pointer focus:outline-none"
                >
                  <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                  <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                    Vuốt xuống
                  </span>
                </motion.button>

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
            </div>
          </motion.div>
        )}

        {step === 'momentPack' && (
          <motion.div
            key="intro-moment-pack"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -18, transition: { duration: 0.18, ease: 'easeOut' } }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 flex flex-col items-center justify-center px-3"
          >
            <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]">
              {renderTopBar()}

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

            <AnimatePresence mode="wait">
              {packPhase !== 'revealed' ? (
                /* Exact Copy of the Levitating 3D Foil Pouch */
                <motion.div
                  key="moment-foil-pack-stage"
                  initial={{ opacity: 0, scale: 0.92, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.86, y: 30 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 flex flex-col items-center"
                >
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
                      className="relative flex flex-col w-[clamp(248px,37.5dvh,314px)] h-[clamp(350px,52.5dvh,446px)] cursor-grab active:cursor-grabbing touch-pan-y drop-shadow-[0_28px_60px_rgba(0,0,0,0.72)]"
                      style={{ transformStyle: 'preserve-3d' }}
                    >
                      {/* Foreground large 3D prism stars overlapping Moment Foil Pack edges */}
                      <PrismSparklesLayer layer="foreground" variant="card" />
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
                            <div>Khoảnh</div>
                            <div>Khắc</div>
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
                              {MOMENT_GALLERY_PHOTOS.length} ẢNH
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
                </motion.div>
              ) : (
                /* REVEALED STATE: Slide-5 Asymmetric Holographic Card Showcasing Ordered 2026 Photos */
                <motion.div
                  key="moment-pack-revealed"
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
                  className="relative z-10 flex w-full flex-col items-center"
                >
                  <p className="mb-2 text-[15px] font-extrabold tracking-[-0.02em] text-[#A5B4FC]">
                    Khoảnh khắc Nhà{' '}
                    <span className="text-[#FF79C6]">Unicorn</span> 2026
                  </p>

                  {/* 3D Interactive Perspective Container matching Slide 5's Asymmetric Card */}
                  <div
                    ref={cardRef}
                    onPointerMove={handleCardPointerMove}
                    onPointerLeave={() => {
                      setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
                      onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
                    }}
                    className="perspective-1200 relative w-[clamp(304px,46.5dvh,396px)] max-w-[94%] h-[clamp(388px,57dvh,512px)]"
                  >
                    {/* Foreground large iridescent 4-point prism stars overlapping Moment card borders */}
                    <PrismSparklesLayer layer="foreground" variant="card" />
                    <motion.div
                      initial={{ y: 50, rotate: -3 }}
                      animate={{
                        y: 0,
                        rotate: 0,
                        rotateY: cardTilt.ry,
                        rotateX: cardTilt.rx,
                      }}
                      transition={{
                        y: { type: 'spring', stiffness: 180, damping: 18 },
                        rotateY: { type: 'spring', stiffness: 185, damping: 20 },
                        rotateX: { type: 'spring', stiffness: 220, damping: 24 },
                      }}
                      className="relative h-full w-full shadow-[0_28px_60px_rgba(0,0,0,0.68)]"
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

                      {/* Distinct Vertical Right-Side Strip matching Slide 5 */}
                      <div className="absolute top-0 right-0 bottom-0 w-[50px] bg-white/28 border-l border-white/25 flex flex-col items-center justify-between py-4 text-[#0A0A0A] z-20">
                        <div className="flex flex-col items-center gap-1.5">
                          <UnicornMark className="w-10 h-10 ring-1 ring-[#0A0A0A]/35 shadow-sm" />
                          <div
                            className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[18px] leading-none font-extrabold tracking-[-0.025em] uppercase"
                            style={{ writingMode: 'vertical-rl' }}
                          >
                            2026 WRAPPED
                          </div>
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="whitespace-nowrap text-[10px] font-extrabold tracking-[0.12em] uppercase text-[#0A0A0A]/85"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          KHOẢNH KHẮC
                        </div>
                        <div className="w-5 h-[1px] bg-[#0A0A0A]/25" />
                        <div
                          className="text-[12px] font-extrabold tabular-nums"
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          {String(photoIdx + 1).padStart(2, '0')} / {MOMENT_GALLERY_PHOTOS.length}
                        </div>
                      </div>

                      {/* Card Left Content Area: Clean Frameless Photo with Rounded Corners + Stats */}
                      <div className="relative z-10 flex h-full flex-col justify-between pr-[58px] pl-4.5 pt-6 pb-4.5 text-white">
                        {/* Centered Photo with 4 Slightly Rounded Corners */}
                        <div className="relative flex w-full flex-1 min-h-0 items-center justify-center">
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                              key={activePhoto.src}
                              initial={{ opacity: 0, x: photoDir > 0 ? 18 : -18 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: photoDir > 0 ? -18 : 18 }}
                              transition={{ duration: 0.22, ease: 'easeOut' }}
                              className="flex h-full w-full items-center justify-center"
                            >
                              <img
                                src={activePhoto.src}
                                alt={`Khoảnh khắc Unicorn 2026 số ${activePhoto.order}`}
                                draggable={false}
                                className="h-auto w-auto max-h-full max-w-full rounded-2xl object-contain shadow-[0_12px_28px_rgba(15,23,42,0.38)] select-none"
                              />
                            </motion.div>
                          </AnimatePresence>

                          {/* Tap left / right halves of photo frame to cycle cleanly */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goPrevPhoto();
                            }}
                            aria-label="Ảnh trước"
                            className="absolute inset-y-0 left-0 z-20 w-1/3 cursor-pointer focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goNextPhoto();
                            }}
                            aria-label="Ảnh tiếp theo"
                            className="absolute inset-y-0 right-0 z-20 w-2/3 cursor-pointer focus:outline-none"
                          />
                        </div>

                        {/* Metadata Typography Matching Slide 5 Template */}
                        <div className="pt-3">
                          <div className="mb-1.5 inline-flex items-center rounded-md bg-[#0F172A]/40 px-2.5 py-1 text-[12px] leading-none font-black tabular-nums text-[#FDE68A] ring-1 ring-white/20">
                            ẢNH {String(photoIdx + 1).padStart(2, '0')} / {MOMENT_GALLERY_PHOTOS.length}
                          </div>
                          <h3
                            className="font-condensed-wrapped font-extrabold text-white leading-[1.15] drop-shadow-[0_2px_8px_rgba(0,0,0,0.3)]"
                            style={{ fontSize: 'clamp(1.36rem, 5.6vw, 1.82rem)' }}
                          >
                            Ký ức Nhà{' '}
                            <span
                              className="text-[#FF79C6]"
                              style={{
                                textShadow:
                                  '0 2px 14px rgba(244, 114, 182, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)',
                              }}
                            >
                              Unicorn
                            </span>
                          </h3>
                          <p className="mt-0.5 text-[12.5px] leading-[1.35] font-semibold text-white/90">
                            Vuốt ngang hoặc chạm ảnh để xem tiếp
                          </p>

                          <div className="my-2.5 h-[1px] w-full bg-white/50" />

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="text-[10.5px] font-bold tracking-[0.06em] uppercase text-white/80">
                                THỨ TỰ ẢNH
                              </div>
                              <div className="mt-0.5 font-condensed-wrapped tabular-nums text-[23px] leading-none font-extrabold text-white">
                                #{photoIdx + 1} / {MOMENT_GALLERY_PHOTOS.length}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10.5px] font-bold tracking-[0.06em] uppercase text-white/80">
                                HÀNH TRÌNH
                              </div>
                              <div className="mt-0.5 font-condensed-wrapped tabular-nums text-[23px] leading-none font-extrabold text-white">
                                2026
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </div>

                  {/* Interactive Photo Switcher & Re-seal Controls Below Card */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => e.stopPropagation()}
                    className="mt-3 flex flex-col items-center gap-1.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={goPrevPhoto}
                        aria-label="Xem ảnh trước"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/14 text-white hover:bg-white/25 active:scale-95 transition-all cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <span className="min-w-[68px] text-center text-[12px] font-bold tabular-nums text-white/90">
                        {photoIdx + 1} / {MOMENT_GALLERY_PHOTOS.length}
                      </span>

                      <button
                        type="button"
                        onClick={goNextPhoto}
                        aria-label="Xem ảnh tiếp theo"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/14 text-white hover:bg-white/25 active:scale-95 transition-all cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleResetMomentPack}
                        className="ml-1 px-2.5 py-1 text-[12px] font-semibold text-white/75 hover:text-white transition-colors cursor-pointer"
                      >
                        Khui lại
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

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
              <motion.button
                type="button"
                onClick={goBackwardStep}
                animate={{ y: [0, 4, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                aria-label="Vuốt xuống để xem lại"
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/80 hover:text-white transition-colors cursor-pointer focus:outline-none"
              >
                <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt xuống
                </span>
              </motion.button>

              <motion.button
                type="button"
                onClick={() => {
                  if (packPhase === 'sealed') triggerOpenMomentPack();
                  else if (packPhase === 'revealed') onCompleteRef.current();
                }}
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                aria-label={
                  packPhase === 'revealed'
                    ? 'Lướt lên để vào Slide 1'
                    : 'Lướt lên để khui bao thẻ khoảnh khắc'
                }
                className="flex flex-col items-center gap-0.5 px-2 py-1 text-white/95 hover:text-white cursor-pointer focus:outline-none"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[11px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Lướt lên
                </span>
              </motion.button>
            </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
