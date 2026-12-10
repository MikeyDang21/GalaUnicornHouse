import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Download, Share2 } from 'lucide-react';
import { MemberProfile } from '../../types';
import { MemberPortrait } from '../MemberPortrait';
import { UnicornMark } from '../UnicornMark';
import { renderSlidePngBlob } from '../../utils/slideExporter';
import {
  saveImageToDevice,
} from '../../utils/mobileShare';
import { formatMemberNumber, getMemberMinutes } from '../../data/members';
import { getAllParticipatedProjects } from '../../utils/unicornScoring';

interface Slide6PosterProps {
  member: MemberProfile;
  hasDynamicIsland?: boolean;
  onOpenShare?: () => void;
  onFallbackPreview?: (blob: Blob) => void;
  onSavedToast?: (message: string) => void;
}

export const Slide6Poster: React.FC<Slide6PosterProps> = ({
  member,
  hasDynamicIsland = false,
  onOpenShare,
  onFallbackPreview,
  onSavedToast,
}) => {
  const [exportState, setExportState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const allParticipatedProjects = getAllParticipatedProjects(member);
  const projects = allParticipatedProjects.slice(0, 5);
  const extraEventCount = Math.max(0, allParticipatedProjects.length - 5);

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (exportState === 'saving') return;
    setExportState('saving');
    try {
      const blob = await renderSlidePngBlob(member, 5);
      const outcome = await saveImageToDevice(blob, member.id);
      if (outcome.status === 'cancelled') {
        setExportState('idle');
        return;
      }
      setExportState('saved');
      setTimeout(() => setExportState('idle'), 2400);
      onSavedToast?.(outcome.toastMessage);
      if (outcome.status === 'ios-fallback-downloaded') {
        onFallbackPreview?.(blob);
      }
    } catch {
      setExportState('idle');
    }
  };

  return (
    <div
      style={{
        paddingTop: hasDynamicIsland
          ? 'max(106px, calc(env(safe-area-inset-top) + 92px))'
          : 'max(66px, calc(env(safe-area-inset-top) + 52px))',
        paddingBottom: 'max(54px, calc(env(safe-area-inset-bottom) + 46px))',
      }}
      className="relative flex h-full w-full flex-col justify-evenly gap-2 px-5 select-none overflow-hidden"
    >
      {/* Centered soft charcoal cushion + light bottom footer band so text & footer stay legible without hiding corner waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[70%] z-0"
        style={{
          background:
            'radial-gradient(ellipse 84% 64% at 50% 56%, rgba(20,20,20,0.84) 0%, rgba(20,20,20,0.42) 64%, rgba(20,20,20,0) 100%), linear-gradient(to bottom, rgba(20,20,20,0) 76%, rgba(20,20,20,0.56) 100%)',
        }}
      />

      {/* Top Half: Member Circular Portrait Framed by Thermal Waves */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col items-center shrink-0"
      >
        <div
          className={`rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.72)] ${
            hasDynamicIsland
              ? 'w-[clamp(96px,15dvh,164px)] h-[clamp(96px,15dvh,164px)]'
              : 'w-[clamp(112px,18dvh,184px)] h-[clamp(112px,18dvh,184px)]'
          }`}
        >
          <MemberPortrait
            member={member}
            className="h-full w-full ring-2 ring-white/30"
            roundedClass="rounded-full"
            alt={member.name}
          />
        </div>
        <div className="mt-2.5 w-full max-w-full text-center px-2">
          <h2
            className={`font-display-wrapped whitespace-nowrap leading-tight text-white ${
              member.name.trim().length >= 24 ? 'text-[16px]' : 'text-[19px]'
            }`}
            style={{ textShadow: '0 2px 14px rgba(0,0,0,0.85)' }}
          >
            {member.name}
          </h2>
          <p
            className="mt-0.5 text-[11.5px] font-semibold text-[#FCA5A5]"
            style={{ textShadow: '0 1px 10px rgba(0,0,0,0.85)' }}
          >
            {member.role} · {member.department}
          </p>
        </div>
      </motion.div>

      {/* Bottom Half: Symmetrical 2-Column Coral-Pink & Crisp White Editorial Summary */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col gap-3 text-[#FCA5A5]"
      >
        {/* 2-Column Data Grid with aligned column heights */}
        <div className="grid grid-cols-2 gap-x-5 items-stretch">
          {/* Left: Top Dự Án 1-5 */}
          <div className="min-w-0 flex flex-col">
            <div className="mb-1.5 text-[11px] font-bold tracking-[0.01em] text-[#FCA5A5]/85">
              Top Dự Án 1–5
            </div>
            <ol className="space-y-1.5">
              {projects.map((p, idx) => (
                <li
                  key={p.id || idx}
                  className="flex items-baseline gap-1.5 text-[12.5px] font-extrabold leading-[1.34] tracking-[-0.02em]"
                >
                  <span className="tabular-nums text-[#FCA5A5]/80 shrink-0 w-3">
                    {idx + 1}
                  </span>
                  <span className="truncate leading-[1.34] text-white">{p.name}</span>
                </li>
              ))}
            </ol>
            {extraEventCount > 0 && (
              <div className="mt-1 text-[10.5px] font-bold text-[#FCA5A5]/80">
                + {extraEventCount} sự kiện khác đã tham gia
              </div>
            )}
          </div>

          {/* Right: Tính Cách Nổi Bật */}
          <div className="min-w-0 flex flex-col justify-between">
            <div>
              <div className="mb-1.5 text-[11px] font-bold tracking-[0.01em] text-[#FCA5A5]/85">
                Tính Cách Nổi Bật
              </div>
              <div className="font-display-wrapped text-[14.5px] leading-[1.18] font-extrabold text-white">
                {member.personality.archetype}
              </div>
              <p className="mt-1 text-[11px] leading-[1.38] pb-0.5 text-[#FCA5A5]/85 line-clamp-2">
                {member.personality.tagline}
              </p>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2 pt-1.5 border-t border-[#FCA5A5]/20">
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#FCA5A5]/80 shrink-0">
                Phẩm chất
              </span>
              <span className="font-display-wrapped truncate text-[13.5px] font-extrabold uppercase text-white">
                {member.personality.badgeText}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom 2-Column Highlight Metrics: Time Together & Participated Activities */}
        <div className="grid grid-cols-2 gap-x-5 border-t border-[#FCA5A5]/20 pt-2.5">
          <div>
            <div className="text-[11px] font-semibold text-[#FCA5A5]/85">
              Thời Gian Đồng Hành
            </div>
            <div className="mt-1 font-display-wrapped tabular-nums text-[clamp(20px,3.1dvh,24px)] leading-none font-extrabold text-white whitespace-nowrap">
              ~ {formatMemberNumber(getMemberMinutes(member))}{' '}
              <span className="text-[13.5px] font-bold text-white/75">phút</span>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-[#FCA5A5]/85">
              Hoạt Động Tham Gia
            </div>
            <div className="mt-1 font-display-wrapped tabular-nums text-[28px] leading-none font-extrabold text-[#FCA5A5]">
              {allParticipatedProjects.length}{' '}
              <span className="text-[14px] font-bold text-white/75">sự kiện</span>
            </div>
          </div>
        </div>

        {/* Poster Brand Footer + Share & PNG Download */}
        <div className="flex items-center justify-between gap-2 border-t border-[#FCA5A5]/20 pt-2.5">
          <div className="flex min-w-0 items-center gap-2 text-[#FCA5A5]">
            <UnicornMark className="h-9 w-9 shrink-0 ring-1 ring-[#FCA5A5]/45" />
            <span className="font-display-wrapped truncate text-[11px] font-extrabold tracking-[0.02em]">
              UNICORN.COM/WRAPPED
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenShare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenShare();
                }}
                style={{
                  background: 'rgba(15, 15, 20, 0.82)',
                  backdropFilter: 'blur(16px)',
                  WebkitBackdropFilter: 'blur(16px)',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-extrabold text-white transition-transform hover:brightness-110 active:scale-[0.97] cursor-pointer whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Chia sẻ</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={exportState === 'saving'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FCA5A5] px-3 text-[12px] font-extrabold text-[#141414] shadow-lg transition-transform active:scale-[0.97] hover:bg-[#FECACA] cursor-pointer whitespace-nowrap"
            >
              {exportState === 'saved' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Đã lưu</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>{exportState === 'saving' ? 'Đang xuất...' : 'Lưu ảnh'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
