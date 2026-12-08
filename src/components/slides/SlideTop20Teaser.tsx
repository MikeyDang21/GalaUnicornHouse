import React from 'react';
import { motion } from 'motion/react';
import { PrismSparklesLayer } from '../PrismSparklesLayer';
import { UnicornMark } from '../UnicornMark';

const TOP_10_UNICORNS = Array.from({ length: 10 }, (_, i) => i + 1);

export const SlideTop20Teaser: React.FC = () => {
  return (
    <div
      style={{
        paddingTop: 'max(72px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(72px, calc(env(safe-area-inset-bottom) + 60px))',
      }}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 text-center select-none"
    >
      {/* Background slender silver prism stars & outer foreground sparkles framing margins cleanly */}
      <PrismSparklesLayer layer="background" />
      <PrismSparklesLayer layer="foreground" variant="list" />

      {/* Centered matte charcoal cushion keeping typography razor-sharp over flowing thermal waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[540px] w-[390px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(20, 20, 20, 0.72) 0%, rgba(20, 20, 20, 0.36) 54%, rgba(20, 20, 20, 0) 80%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-[344px] flex-col items-center">
        {/* Hero Transition Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="font-display-wrapped text-[clamp(26px,7vw,33px)] leading-[1.16] font-extrabold tracking-[-0.025em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]"
        >
          <span className="block">Và bây giờ mới tới</span>
          <span className="glow-lime block text-[#D9F99D]">phần đặc biệt...</span>
        </motion.h1>

        {/* Monumental Typographic Metric: TOP 20 */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 flex flex-col items-center"
        >
          <span className="text-[12.5px] font-bold tracking-[0.16em] uppercase text-[#FBCFE8] drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            DỰ ĐOÁN · 15/12/2026
          </span>

          <div className="font-display-wrapped mt-1.5 bg-gradient-to-b from-[#FFFFFF] via-[#D9F99D] to-[#38BDF8] bg-clip-text py-0.5 tabular-nums text-[clamp(60px,9.8dvh,82px)] leading-[1.0] font-extrabold tracking-[-0.04em] text-transparent drop-shadow-[0_6px_26px_rgba(217,249,157,0.22)]">
            TOP 20
          </div>
        </motion.div>

        {/* Sleek Matte Glass Card: 10 Mighty Unicorn Slots (Zero Rank / Name Spoilers) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="relative mt-4 w-full max-w-[314px] rounded-2xl border border-white/15 bg-[#141418]/74 px-4 py-4 shadow-[0_18px_40px_rgba(0,0,0,0.48)] backdrop-blur-md"
        >
          <div className="grid grid-cols-5 gap-2.5">
            {TOP_10_UNICORNS.map((slot, idx) => (
              <motion.div
                key={slot}
                animate={{
                  y: [0, -2.5, 0],
                  scale: [1, 1.05, 1],
                }}
                transition={{
                  duration: 2.5,
                  repeat: Infinity,
                  delay: idx * 0.16,
                  ease: 'easeInOut',
                }}
                className="flex flex-col items-center gap-1"
              >
                <div className="rounded-full p-[1.5px] bg-gradient-to-br from-[#D9F99D] via-[#FF79C6] to-[#38BDF8] shadow-[0_0_14px_rgba(244,114,182,0.38)]">
                  <UnicornMark className="h-9 w-9 ring-0" />
                </div>
                <span className="text-[10px] font-bold tabular-nums text-white/75">
                  #{slot}
                </span>
              </motion.div>
            ))}
          </div>

          <div className="mt-3.5 border-t border-white/12 pt-2.5 text-[12px] leading-[1.42] font-semibold text-white/90">
            10 kỳ lân hùng mạnh nhất trong tổng 50 thành viên sẽ chính thức lộ diện vào{' '}
            <span className="font-bold text-[#D9F99D]">15/12/2026</span>
          </div>
        </motion.div>

        {/* Zero-Spoiler Disclaimer */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.36 }}
          className="mt-3.5 max-w-[292px] text-[12.5px] leading-[1.45] font-medium text-white/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
        >
          Đây chỉ là phần dự đoán hồi hộp trước giờ G — kết quả thật vẫn được giữ bí mật hoàn toàn.
        </motion.p>
      </div>
    </div>
  );
};
