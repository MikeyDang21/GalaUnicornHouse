import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';

interface SpotifyToastProps {
  message: string | null;
  bottomOffsetClass?: string;
}

/**
 * Clean Spotify-style bottom toast notification (#FFFFFF surface, #121212 bold text, 12px radius).
 */
export const SpotifyToast: React.FC<SpotifyToastProps> = ({
  message,
  bottomOffsetClass = 'bottom-[max(68px,calc(env(safe-area-inset-bottom)+58px))]',
}) => {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.97 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={`pointer-events-none fixed left-1/2 z-[80] -translate-x-1/2 flex w-max max-w-[min(90vw,360px)] items-center gap-2 rounded-[12px] bg-[#FFFFFF] px-4 py-3 text-[13px] font-bold text-[#121212] shadow-[0_14px_38px_rgba(0,0,0,0.48)] ${bottomOffsetClass}`}
        >
          <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#121212] text-white">
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
          <span className="leading-[1.3]">{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
