import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { UnicornMark } from './UnicornMark';

interface UnicornIntroStingProps {
  onComplete: () => void;
}

export const UnicornIntroSting: React.FC<UnicornIntroStingProps> = ({ onComplete }) => {
  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 350 : 2250;
    const timer = window.setTimeout(() => onCompleteRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <motion.div
      onClick={onComplete}
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: 2.25, times: [0, 0.14, 0.58, 1], ease: 'easeInOut' }}
      className="fixed inset-0 z-40 flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#141414]/70 backdrop-blur-sm select-none cursor-pointer"
    >
      {/* Expanding radiant aurora ring behind the logo */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{
          scale: [0.4, 1.25, 2.2],
          opacity: [0, 0.85, 0],
        }}
        transition={{
          duration: 2.2,
          times: [0, 0.48, 1],
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute h-60 w-60 rounded-full blur-2xl"
        style={{
          background:
            'radial-gradient(circle, rgba(249,168,212,0.85) 0%, rgba(139,92,246,0.65) 45%, rgba(103,232,249,0.45) 75%, transparent 100%)',
        }}
      />

      {/* Official Unicorn Logo: grows larger smoothly, then fades out gradually */}
      <motion.div
        initial={{ scale: 0.4, opacity: 0, filter: 'blur(3px)' }}
        animate={{
          scale: [0.4, 1.04, 1.32, 2.75],
          opacity: [0, 1, 1, 0],
          filter: ['blur(3px)', 'blur(0px)', 'blur(0px)', 'blur(9px)'],
        }}
        transition={{
          duration: 2.2,
          times: [0, 0.25, 0.52, 1],
          ease: [0.25, 0.8, 0.35, 1],
        }}
        className="relative flex items-center justify-center"
      >
        <UnicornMark className="h-32 w-32 sm:h-36 sm:w-36 ring-2 ring-white/45 shadow-[0_0_54px_rgba(236,72,153,0.55)]" />
      </motion.div>
    </motion.div>
  );
};
