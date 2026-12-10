import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { UnicornMark } from './UnicornMark';
import { unlockAudioContext } from '../utils/soundEffects';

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

interface UnicornLogoStingProps {
  soundEnabled?: boolean;
  onComplete: () => void;
  onBackHome?: () => void;
}

export const UnicornLogoSting: React.FC<UnicornLogoStingProps> = ({
  soundEnabled = true,
  onComplete,
  onBackHome,
}) => {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (soundEnabled) unlockAudioContext();
    onCompleteRef.current();
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 250 : 1850;
    const timer = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBackHome?.();
      } else if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowRight' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onBackHome]);

  return (
    <motion.div
      key="alumni-intro-logo-sting"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0.15] }}
      exit={{ opacity: 0, transition: { duration: 0.18, ease: 'easeOut' } }}
      transition={{ duration: 1.85, times: [0, 0.14, 0.78, 1], ease: 'easeInOut' }}
      onClick={finishIntro}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        if (!touchStartRef.current) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - touchStartRef.current.x;
        const dy = touchStartRef.current.y - t.clientY;
        touchStartRef.current = null;
        if (Math.abs(dy) > 22 || Math.abs(dx) > 22) {
          finishIntro();
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') return;
        pointerStartRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'touch' || !pointerStartRef.current) return;
        const dy = pointerStartRef.current.y - e.clientY;
        pointerStartRef.current = null;
        if (Math.abs(dy) > 24) {
          finishIntro();
        }
      }}
      onWheel={(e) => {
        if (e.deltaY > 18) {
          finishIntro();
        }
      }}
      className="fixed inset-0 z-40 flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none touch-none select-none bg-[#141414]/58 cursor-pointer"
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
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

      {/* Official Unicorn Logo: GPU-accelerated scale & opacity sting */}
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
  );
};
