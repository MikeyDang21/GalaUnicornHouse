import React from 'react';
import { motion } from 'motion/react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';

interface Slide1IntroProps {
  member: MemberProfile;
}

export const Slide1Intro: React.FC<Slide1IntroProps> = ({ member }) => {
  return (
    <div
      style={{
        paddingTop: 'max(72px, calc(env(safe-area-inset-top) + 60px))',
        paddingBottom: 'max(58px, calc(env(safe-area-inset-bottom) + 46px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center px-7 text-center"
    >
      {/* Matte dark charcoal scrim behind lower text area for 100% razor-sharp legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] z-0"
        style={{
          background:
            'linear-gradient(to bottom, rgba(20,20,20,0) 0%, rgba(20,20,20,0.92) 34%, rgba(20,20,20,0.92) 100%)',
        }}
      />

      {/* Square-cropped portrait framed against top sweeping thermal waves */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 mb-7 w-[212px] h-[212px] sm:w-[232px] sm:h-[232px] shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
      >
        <MemberPortrait
          member={member}
          className="h-full w-full ring-1 ring-white/20"
          roundedClass="rounded-[12px]"
          alt={member.name}
        />
      </motion.div>

      {/* High-contrast razor-sharp typography */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex max-w-[340px] flex-col items-center"
      >
        <p className="mb-2.5 text-[15px] font-extrabold tracking-[-0.02em] text-[#D9F99D]">
          Khoảnh khắc khởi đầu 2026 của
        </p>

        <h1
          className="font-display-wrapped text-[32px] leading-[1.1] font-extrabold text-[#FFFFFF] text-balance sm:text-[36px]"
          style={{ textShadow: '0 4px 24px rgba(0, 0, 0, 0.85)' }}
        >
          {member.name}
        </h1>

        <p className="mt-2 text-[14px] font-bold tracking-[-0.01em] text-[#F4F4F5]">
          {member.role} · {member.department}
        </p>

        <p className="mt-4 text-[16px] font-bold leading-[1.35] tracking-[-0.02em] text-[#F4F4F5] text-balance">
          {member.introHeadline}
        </p>

        <p className="mt-2.5 text-[13.5px] font-medium leading-[1.45] text-[#F4F4F5]/90 text-balance">
          {member.introSubline}
        </p>
      </motion.div>
    </div>
  );
};
