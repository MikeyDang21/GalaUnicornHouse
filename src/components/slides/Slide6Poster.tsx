import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Download } from 'lucide-react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';
import { UnicornMark } from '../UnicornMark';
import { exportRecapPosterPng } from '../../utils/posterExporter';

interface Slide6PosterProps {
  member: MemberProfile;
}

export const Slide6Poster: React.FC<Slide6PosterProps> = ({ member }) => {
  const [exportState, setExportState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const projects = member.projects.slice(0, 5);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (exportState === 'saving') return;
    setExportState('saving');
    try {
      await exportRecapPosterPng(member);
      setExportState('saved');
      setTimeout(() => setExportState('idle'), 2500);
    } catch {
      setExportState('idle');
    }
  };

  return (
    <div
      style={{
        paddingTop: 'max(72px, calc(env(safe-area-inset-top) + 58px))',
        paddingBottom: 'max(24px, calc(env(safe-area-inset-bottom) + 14px))',
      }}
      className="relative flex h-full w-full flex-col justify-between px-6 select-none"
    >
      {/* Top Half: Member Square Portrait Framed by Swirling Thermal Waves */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center mt-1"
      >
        <div className="w-[184px] h-[184px] sm:w-[206px] sm:h-[206px] shadow-[0_22px_54px_rgba(0,0,0,0.68)]">
          <MemberPortrait
            member={member}
            className="h-full w-full ring-1 ring-white/20"
            roundedClass="rounded-[10px]"
            alt={member.name}
          />
        </div>
        <div className="mt-2.5 text-center">
          <h2 className="font-display-wrapped text-[19px] leading-tight text-white">
            {member.name}
          </h2>
          <p className="text-[11.5px] font-semibold text-[#FCA5A5]">
            {member.role} · {member.department}
          </p>
        </div>
      </motion.div>

      {/* Bottom Half: Clean 2-Column Coral-Pink (#FCA5A5) Editorial Summary */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="mt-2 flex flex-col gap-3.5 text-[#FCA5A5]"
      >
        {/* 2-Column Data Grid */}
        <div className="grid grid-cols-2 gap-4">
          {/* Left: Top Dự Án 1-5 */}
          <div className="min-w-0">
            <div className="mb-1.5 text-[11px] font-semibold text-[#FCA5A5]/90">
              Top Dự Án 1–5
            </div>
            <ol className="space-y-1">
              {projects.map((p, idx) => (
                <li
                  key={p.id || idx}
                  className="flex items-baseline gap-1.5 text-[13px] font-extrabold leading-[1.2] tracking-[-0.02em]"
                >
                  <span className="tabular-nums opacity-85 shrink-0">{idx + 1}</span>
                  <span className="truncate">{p.name}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Right: Tính Cách & Chỉ Số */}
          <div className="min-w-0">
            <div className="mb-1.5 text-[11px] font-semibold text-[#FCA5A5]/90">
              Tính Cách & Chỉ Số
            </div>
            <div className="font-display-wrapped text-[14.5px] leading-[1.18] font-extrabold text-[#FCA5A5]">
              {member.personality.archetype}
            </div>
            <p className="mt-1 text-[11px] leading-[1.3] text-[#FCA5A5]/80 line-clamp-2">
              {member.personality.tagline}
            </p>
            <div className="mt-2 flex items-baseline justify-between border-t border-[#FCA5A5]/25 pt-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                Điểm
              </span>
              <span className="font-display-wrapped tabular-nums text-[15px] font-extrabold">
                {member.personality.energyScoreValue}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom 2-Column Highlight Metrics: Days Together & Rank /50 */}
        <div className="grid grid-cols-2 gap-4 pt-1">
          <div>
            <div className="text-[11px] font-semibold text-[#FCA5A5]/90">
              Số Ngày Đồng Hành
            </div>
            <div className="font-display-wrapped tabular-nums text-[28px] leading-none font-extrabold text-[#FCA5A5] mt-1">
              {member.daysTogether}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[#FCA5A5]/90">
              Thứ Hạng Unicorn
            </div>
            <div className="font-display-wrapped tabular-nums text-[28px] leading-none font-extrabold text-[#FCA5A5] mt-1">
              #{member.rank}{' '}
              <span className="text-[16px] font-bold opacity-80">/ 50</span>
            </div>
          </div>
        </div>

        {/* Poster Brand Footer + 1-Click Crisp PNG Download */}
        <div className="flex items-center justify-between pt-2 border-t border-[#FCA5A5]/20">
          <div className="flex items-center gap-2.5 text-[#FCA5A5]">
            <UnicornMark className="w-10 h-10 ring-1 ring-[#FCA5A5]/45" />
            <span className="font-display-wrapped text-[12px] font-extrabold tracking-[0.02em]">
              UNICORN.COM/WRAPPED
            </span>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={exportState === 'saving'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FCA5A5] px-3.5 py-2 text-[12.5px] font-extrabold text-[#141414] shadow-lg transition-transform active:scale-[0.97] hover:bg-[#FECACA] cursor-pointer whitespace-nowrap shrink-0"
          >
            {exportState === 'saved' ? (
              <>
                <Check className="h-4 w-4" />
                <span>Đã tải PNG</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>{exportState === 'saving' ? 'Đang xuất...' : 'Tải ảnh 9:16'}</span>
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
