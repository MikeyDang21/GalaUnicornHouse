import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MemberProfile } from '../../types';
import { formatMemberNumber, getMemberMinutes } from '../../data/members';

interface Slide2DaysProps {
  member: MemberProfile;
  hasDynamicIsland?: boolean;
}

export const Slide2Days: React.FC<Slide2DaysProps> = ({
  member,
  hasDynamicIsland = false,
}) => {
  const target = Math.max(0, getMemberMinutes(member));
  const [displayCount, setDisplayCount] = useState(0);
  const [milestone, setMilestone] = useState('Khá ta');

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayCount(target);
      setMilestone('Đỉnh nóc kịch trần');
      return;
    }

    setDisplayCount(0);
    setMilestone('Khá ta');

    const duration = 1550;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // Fast easeOutExpo curve
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(eased * target);
      setDisplayCount(current);

      if (progress < 0.34) {
        setMilestone('Khá ta');
      } else if (progress < 0.78) {
        setMilestone('Hay lắm');
      } else {
        setMilestone('Đỉnh nóc kịch trần');
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, member.id]);

  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(112px, calc(env(safe-area-inset-top) + 98px))'
          : 'max(70px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(72px, calc(env(safe-area-inset-bottom) + 60px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center px-5 text-center"
    >
      {/* Morphing milestone label */}
      <div className="mb-3 h-7 flex items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.span
            key={milestone}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="text-[18px] font-extrabold tracking-[-0.02em] text-[#A5B4FC]"
          >
            {milestone}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* Giant condensed numeral with luminous lavender-white gradient */}
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="font-display-wrapped max-w-full whitespace-nowrap bg-gradient-to-b from-[#FFFFFF] to-[#A5B4FC] bg-clip-text py-1 tabular-nums text-[clamp(44px,8.5dvh,74px)] leading-[1.04] font-extrabold tracking-[-0.04em] text-transparent select-none"
        style={{ filter: 'drop-shadow(0 0 28px rgba(165, 180, 252, 0.45))' }}
      >
        ~ {formatMemberNumber(displayCount)}
      </motion.div>

      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="mt-3 text-[20px] font-extrabold tracking-[-0.025em] text-[#A5B4FC] glow-lavender"
      >
        phút đồng hành cùng{' '}
        <span
          className="text-[#FF79C6]"
          style={{ textShadow: '0 0 18px rgba(244, 114, 182, 0.55)' }}
        >
          Unicorn
        </span>
      </motion.p>

      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.45 }}
        className="mt-5 max-w-[290px] text-[14px] font-medium leading-[1.45] text-[#A5B4FC]/85 text-balance"
      >
        {member.daysSubline}
      </motion.p>
    </div>
  );
};
