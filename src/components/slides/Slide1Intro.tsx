import React from 'react';
import { motion } from 'motion/react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';

interface Slide1IntroProps {
  member: MemberProfile;
  hasDynamicIsland?: boolean;
}

export const Slide1Intro: React.FC<Slide1IntroProps> = ({
  member,
  hasDynamicIsland = false,
}) => {
  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(112px, calc(env(safe-area-inset-top) + 98px))'
          : 'max(70px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(72px, calc(env(safe-area-inset-bottom) + 60px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
    >
      {/* Centered soft matte cushion so typography stays crisp while keeping the Bottom-Right thermal corner visible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] z-0"
        style={{
          background:
            'radial-gradient(ellipse 76% 58% at 50% 62%, rgba(20,20,20,0.88) 0%, rgba(20,20,20,0.48) 58%, rgba(20,20,20,0) 100%)',
        }}
      />

      {/* Circular portrait framed against top sweeping thermal waves */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className={`relative z-10 mb-[clamp(12px,2dvh,22px)] rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.72)] ${
          hasDynamicIsland
            ? 'w-[clamp(142px,21dvh,212px)] h-[clamp(142px,21dvh,212px)]'
            : 'w-[clamp(156px,24dvh,228px)] h-[clamp(156px,24dvh,228px)]'
        }`}
      >
        <MemberPortrait
          member={member}
          className="h-full w-full ring-2 ring-white/30"
          roundedClass="rounded-full"
          alt={member.name}
        />
      </motion.div>

      {/* Cohesive pink-shimmer & crisp white typography */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex w-full max-w-[96%] flex-col items-center"
      >
        <p className="mb-1.5 text-[15px] font-extrabold tracking-[-0.02em] text-[#F9A8D4] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          Khoảnh khắc khởi đầu 2026 của
        </p>

        {(() => {
          const nameLen = member.name.trim().length;
          const nameSize =
            nameLen >= 25
              ? 'clamp(18px, 4.6vw, 24px)'
              : nameLen >= 21
                ? 'clamp(20px, 5.2vw, 27px)'
                : nameLen >= 16
                  ? 'clamp(22px, 5.8vw, 30px)'
                  : 'clamp(26px, 6.6vw, 36px)';
          return (
            <h1
              className="font-display-wrapped unicorn-brand-shimmer max-w-full whitespace-nowrap py-1 px-1 leading-[1.3] font-extrabold"
              style={{ fontSize: nameSize }}
            >
              {member.name}
            </h1>
          );
        })()}

        <p className="mt-1.5 text-[14px] font-bold tracking-[-0.01em] text-[#FBCFE8] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          {member.role} · {member.department}
        </p>

        <p className="mt-4 max-w-[340px] text-[16px] font-bold leading-[1.35] tracking-[-0.02em] text-white text-balance drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
          {member.introHeadline}
        </p>

        <p className="mt-2.5 max-w-[340px] text-[13.5px] font-medium leading-[1.45] text-white/85 text-balance drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          {member.introSubline}
        </p>
      </motion.div>
    </div>
  );
};
