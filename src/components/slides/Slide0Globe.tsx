import React from 'react';
import { motion } from 'motion/react';
import { ThermalSpinningGlobe } from '../ThermalSpinningGlobe';

export const Slide0Globe: React.FC = () => {
  return (
    <div
      style={{
        paddingTop: 'max(78px, calc(env(safe-area-inset-top) + 66px))',
      }}
      className="relative flex h-full w-full flex-col items-center overflow-hidden px-5 text-center"
    >
      {/* Upper-half editorial lead-in copy centered cleanly above the rising globe */}
      <div className="relative z-10 flex w-full max-w-[360px] flex-1 flex-col items-center justify-start pt-[clamp(26px,8dvh,76px)]">
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="font-display-wrapped glow-lime text-[clamp(25px,7.2vw,33px)] leading-[1.16] font-extrabold tracking-[-0.03em] text-[#D9F99D] drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]"
        >
          <span className="block whitespace-nowrap">Giữa cả thế giới</span>
          <span className="block whitespace-nowrap">rộng lớn này, hành trình</span>
          <span className="block whitespace-nowrap">2026 đã gọi tên bạn</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 text-[15px] font-medium leading-[1.4] tracking-[-0.01em] text-[#FEF08A]/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
        >
          Và bây giờ sẽ đến lượt của bạn.
        </motion.p>
      </div>

      {/* Lower-half 3D spinning thermal globe rising into bottom ~40% of screen */}
      <ThermalSpinningGlobe />
    </div>
  );
};
