import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, Play } from 'lucide-react';
import { MemberProfile } from '../types';
import { lookupMemberForEntry } from '../data/members';
import { UnicornMark } from './UnicornMark';

interface HomeEntryProps {
  members: MemberProfile[];
  onSelectMember: (member: MemberProfile) => void;
  onPlayDemo: () => void;
  onOpenAdmin?: () => void;
}

export const HomeEntry: React.FC<HomeEntryProps> = ({
  members,
  onSelectMember,
  onPlayDemo,
  onOpenAdmin,
}) => {
  const [fullName, setFullName] = useState('');
  const [mssv, setMssv] = useState('');
  const [needsMssv, setNeedsMssv] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');

    if (!fullName.trim()) {
      setFeedback('Vui lòng nhập Họ và tên của bạn để mở Wrapped.');
      return;
    }

    const result = lookupMemberForEntry(
      members,
      fullName,
      needsMssv ? mssv : undefined
    );

    if (result.status === 'matched') {
      onSelectMember(result.member);
      return;
    }

    if (result.status === 'ambiguous') {
      setNeedsMssv(true);
      setFeedback(
        `Tìm thấy ${result.count} thành viên trùng tên. Vui lòng nhập thêm MSSV để xác nhận đúng hồ sơ của bạn.`
      );
      return;
    }

    if (needsMssv && mssv.trim()) {
      setFeedback(
        'Không tìm thấy hồ sơ khớp với Họ và tên cùng MSSV này. Vui lòng kiểm tra lại.'
      );
    } else {
      setFeedback(
        'Chưa tìm thấy tên bạn trong danh sách. Hãy kiểm tra chính tả hoặc bấm "Xem Demo Wrapped" bên dưới.'
      );
    }
  };

  return (
    <div className="relative z-20 flex min-h-[100dvh] w-full items-center justify-center px-6 py-10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[400px]"
      >
        {/* Brand Eyebrow */}
        <div className="mb-5 flex items-center gap-3.5">
          <UnicornMark className="h-11 w-11 shrink-0" />
          <span className="unicorn-brand-shimmer font-display-wrapped text-[17px] sm:text-[18.5px] leading-none font-extrabold tracking-[0.06em] uppercase select-none">
            UNICORN WRAPPED 2026
          </span>
        </div>

        {/* Floating Razor-Sharp Headline directly on dark grain canvas */}
        <h1
          className="font-display-wrapped text-[32px] leading-[1.1] font-extrabold tracking-[-0.03em] text-[#FFFFFF] text-balance sm:text-[38px]"
          style={{ textShadow: '0 4px 24px rgba(0, 0, 0, 0.7)' }}
        >
          Mở hộp ký ức{' '}
          <span
            className="text-[#FF79C6]"
            style={{
              textShadow:
                '0 2px 18px rgba(244, 114, 182, 0.45), 0 4px 24px rgba(0, 0, 0, 0.65)',
            }}
          >
            Unicorn
          </span>{' '}
          của riêng bạn
        </h1>

        <p className="mt-3 text-[14.5px] font-medium leading-[1.55] text-[#F4F4F5]/85">
          Nhập họ và tên để khám phá hành trình, thẻ tính cách 3D và thứ hạng Top 50 dành riêng cho bạn.
        </p>

        {/* Minimal Frosted Input Form directly over canvas */}
        <form onSubmit={handleSubmit} className="mt-7 space-y-3.5" noValidate>
          <div>
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (feedback) setFeedback('');
              }}
              placeholder="Nhập Họ và tên của bạn..."
              aria-label="Họ và tên"
              autoComplete="name"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
              }}
              className="h-12 w-full rounded-xl px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/50 transition-colors focus:!border-[#D9F99D] focus:outline-none"
            />
          </div>

          {needsMssv && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              <input
                type="text"
                value={mssv}
                onChange={(e) => {
                  setMssv(e.target.value);
                  if (feedback) setFeedback('');
                }}
                placeholder="Nhập thêm MSSV để xác nhận..."
                aria-label="MSSV"
                autoFocus
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  border: '1px solid rgba(253, 230, 138, 0.5)',
                }}
                className="h-12 w-full rounded-xl px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/50 transition-colors focus:!border-[#FDE68A] focus:outline-none"
              />
            </motion.div>
          )}

          {feedback && (
            <p
              role="alert"
              className={`text-[13px] font-semibold leading-[1.4] ${
                needsMssv ? 'text-[#FDE68A]' : 'text-[#FCA5A5]'
              }`}
            >
              {feedback}
            </p>
          )}

          <button
            type="submit"
            className="h-12 w-full rounded-xl bg-[#8B5CF6] px-5 text-[15px] font-extrabold text-white shadow-[0_12px_32px_rgba(139,92,246,0.45)] transition-all hover:bg-[#7C3AED] active:scale-[0.98] cursor-pointer"
          >
            Mở Wrapped của tôi
          </button>
        </form>

        {/* Secondary Demo CTA */}
        <div className="mt-3">
          <button
            type="button"
            onClick={onPlayDemo}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-bold text-[#F4F4F5] transition-colors hover:bg-white/15 active:scale-[0.98] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current text-[#D9F99D]" />
            <span>Xem Demo Wrapped</span>
          </button>
        </div>

        {onOpenAdmin && (
          <div className="mt-5 flex justify-center">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenAdmin();
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white/85"
            >
              <Lock className="h-3 w-3" />
              <span>Quản trị viên (Admin)</span>
            </a>
          </div>
        )}
      </motion.div>
    </div>
  );
};
