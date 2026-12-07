import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { MemberProfile } from '../types';
import { renderSlidePngBlob } from '../utils/slideExporter';
import { triggerBlobDownload } from '../utils/posterExporter';

interface ShareSlideModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: MemberProfile;
  slideIndex: number;
  slideLabel: string;
}

type ShareFeedback = {
  platform: 'instagram' | 'facebook-story' | 'facebook' | 'tiktok' | 'download' | 'copy' | 'native';
  text: string;
  actionUrl?: string;
  actionLabel?: string;
  mobileSchemeUrl?: string;
  mobileSchemeLabel?: string;
};

export const ShareSlideModal: React.FC<ShareSlideModalProps> = ({
  isOpen,
  onClose,
  member,
  slideIndex,
  slideLabel,
}) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [feedback, setFeedback] = useState<ShareFeedback | null>(null);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?member=${encodeURIComponent(member.id)}`;
  }, [member.id]);

  const shareCaption = useMemo(() => {
    return `Unicorn Wrapped 2026 của ${member.name} — ${member.personality.archetype} (#${member.rank}/50) ✨ #UnicornWrapped2026 #UnicornHouse`;
  }, [member]);

  const filename = useMemo(() => {
    const suffix = slideIndex === 5 ? '' : `-slide-${slideIndex + 1}`;
    return `unicorn-wrapped-2026-${member.id}${suffix}.png`;
  }, [member.id, slideIndex]);

  useEffect(() => {
    if (!isOpen) {
      setFeedback(null);
      return;
    }

    let cancelled = false;
    let createdUrl = '';
    setIsGenerating(true);
    setBlob(null);
    setPreviewUrl('');

    renderSlidePngBlob(member, slideIndex)
      .then((rendered) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(rendered);
        setBlob(rendered);
        setPreviewUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            platform: 'download',
            text: 'Không thể tạo ảnh xem trước, hãy thử tải lại.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, member, slideIndex]);

  const ensureBlob = async (): Promise<Blob> => {
    if (blob) return blob;
    const rendered = await renderSlidePngBlob(member, slideIndex);
    setBlob(rendered);
    return rendered;
  };

  const copyTextQuietly = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const canShareFilesNatively = (file: File): boolean => {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };
    if (typeof nav.share !== 'function') return false;
    if (typeof nav.canShare === 'function') {
      try {
        return nav.canShare({ files: [file] });
      } catch {
        return false;
      }
    }
    return false;
  };

  const tryNativeFileShare = async (
    targetLabel: string
  ): Promise<'shared' | 'cancelled' | 'unsupported'> => {
    try {
      const activeBlob = await ensureBlob();
      const file = new File([activeBlob], filename, { type: 'image/png' });
      if (!canShareFilesNatively(file)) {
        return 'unsupported';
      }
      await navigator.share({
        files: [file],
        title: `Unicorn Wrapped 2026 · ${member.name}`,
        text: `${shareCaption} ${shareUrl}`,
      });
      setFeedback({
        platform: 'native',
        text: `Đã mở bảng chia sẻ tới ${targetLabel}!`,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      return 'unsupported';
    }
  };

  const handleDownloadOnly = async () => {
    const activeBlob = await ensureBlob();
    triggerBlobDownload(activeBlob, filename);
    setFeedback({
      platform: 'download',
      text: 'Đã tải ảnh 9:16 về thiết bị của bạn!',
    });
  };

  const handleCopyLink = async () => {
    const ok = await copyTextQuietly(`${shareCaption}\n${shareUrl}`);
    setFeedback({
      platform: 'copy',
      text: ok
        ? 'Đã sao chép liên kết & caption!'
        : `Liên kết của bạn: ${shareUrl}`,
    });
  };

  const handleShareInstagramStory = async () => {
    const res = await tryNativeFileShare('Instagram Story');
    if (res !== 'unsupported') return;

    const activeBlob = await ensureBlob();
    triggerBlobDownload(activeBlob, filename);
    await copyTextQuietly(shareCaption);

    setFeedback({
      platform: 'instagram',
      text: 'Đã tải ảnh 9:16 & chép caption! Mở Instagram Story và chọn ảnh vừa tải.',
      actionUrl: 'https://www.instagram.com/',
      actionLabel: 'Mở Instagram',
      mobileSchemeUrl: 'instagram://story-camera',
      mobileSchemeLabel: 'Mở app IG Story',
    });
  };

  const handleShareFacebookStory = async () => {
    const res = await tryNativeFileShare('Facebook Story');
    if (res !== 'unsupported') return;

    const activeBlob = await ensureBlob();
    triggerBlobDownload(activeBlob, filename);
    await copyTextQuietly(shareCaption);

    setFeedback({
      platform: 'facebook-story',
      text: 'Đã tải ảnh 9:16! Mở Facebook và chọn "Tạo tin (Story)" với ảnh vừa lưu.',
      actionUrl: 'https://www.facebook.com/stories/create',
      actionLabel: 'Tạo Facebook Story',
      mobileSchemeUrl: 'fb://facewebmodal/f?href=https://www.facebook.com/stories/create',
      mobileSchemeLabel: 'Mở app Facebook',
    });
  };

  const handleShareTikTok = async () => {
    const res = await tryNativeFileShare('TikTok');
    if (res !== 'unsupported') return;

    const activeBlob = await ensureBlob();
    triggerBlobDownload(activeBlob, filename);
    await copyTextQuietly(shareCaption);

    setFeedback({
      platform: 'tiktok',
      text: 'Đã tải ảnh 9:16 & chép hashtag! Đăng trực tiếp lên TikTok ngay.',
      actionUrl: 'https://www.tiktok.com/upload',
      actionLabel: 'Mở TikTok',
    });
  };

  const facebookFeedHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}&quote=${encodeURIComponent(shareCaption)}`;

  const hasWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 36, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#18181D]/95 p-5 pb-6 text-white shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
            style={{
              paddingBottom: 'max(24px, calc(env(safe-area-inset-bottom) + 16px))',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#D9F99D]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    Trang {slideIndex + 1}/6 · {slideLabel}
                  </span>
                </div>
                <h3 className="mt-1 font-display-wrapped text-[20px] font-extrabold text-white">
                  Chia sẻ & Lưu ảnh 9:16
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng bảng chia sẻ"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Compact 9:16 Preview + Summary */}
            <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <div className="relative h-[88px] w-[50px] shrink-0 overflow-hidden rounded-lg border border-white/20 bg-[#141414]">
                {isGenerating || !previewUrl ? (
                  <div className="h-full w-full animate-pulse bg-white/10" />
                ) : (
                  <img
                    src={previewUrl}
                    alt={`Xem trước ${slideLabel}`}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-extrabold text-white">
                  {member.name}
                </p>
                <p className="mt-0.5 text-[12px] text-white/70 line-clamp-2">
                  Ảnh chuẩn 9:16 (1080×1920) tối ưu cho Story Instagram, Facebook & TikTok.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadOnly}
                disabled={isGenerating}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#D9F99D] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải PNG</span>
              </button>
            </div>

            {/* Social Targets: IG Story, FB Story, TikTok, FB Post */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {/* Instagram Story */}
              <button
                type="button"
                onClick={handleShareInstagramStory}
                disabled={isGenerating}
                className="group flex items-center gap-2.5 rounded-2xl p-3 text-left text-white shadow-lg transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-50"
                style={{
                  background:
                    'linear-gradient(135deg, #F58529 0%, #DD2A7B 52%, #8134AF 100%)',
                }}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/25">
                  <InstagramIcon />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-extrabold leading-tight">
                    Instagram Story
                  </span>
                  <span className="block text-[10.5px] font-medium text-white/85">
                    Đăng thẳng lên Tin
                  </span>
                </span>
              </button>

              {/* Facebook Story */}
              <button
                type="button"
                onClick={handleShareFacebookStory}
                disabled={isGenerating}
                className="group flex items-center gap-2.5 rounded-2xl bg-[#1877F2] p-3 text-left text-white shadow-lg transition-transform hover:bg-[#166FE5] active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/20">
                  <FacebookIcon />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-extrabold leading-tight">
                    Facebook Story
                  </span>
                  <span className="block text-[10.5px] font-medium text-white/85">
                    Đăng lên Tin FB
                  </span>
                </span>
              </button>

              {/* TikTok */}
              <button
                type="button"
                onClick={handleShareTikTok}
                disabled={isGenerating}
                className="group flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#0D0D10] p-3 text-left text-white shadow-lg transition-colors hover:bg-[#16161C] active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <TikTokIcon />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-extrabold leading-tight">
                    TikTok
                  </span>
                  <span className="block text-[10.5px] font-medium text-white/70">
                    Lưu ảnh & đăng ngay
                  </span>
                </span>
              </button>

              {/* Facebook Feed / Link */}
              <a
                href={facebookFeedHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void copyTextQuietly(shareCaption);
                  setFeedback({
                    platform: 'facebook',
                    text: 'Đã mở chia sẻ bài viết Facebook!',
                  });
                }}
                className="group flex items-center gap-2.5 rounded-2xl border border-[#1877F2]/45 bg-[#1877F2]/15 p-3 text-left text-white transition-colors hover:bg-[#1877F2]/25 active:scale-[0.98]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1877F2]/30">
                  <FacebookIcon />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-extrabold leading-tight">
                    Facebook
                  </span>
                  <span className="block text-[10.5px] font-medium text-white/75">
                    Chia sẻ bài viết
                  </span>
                </span>
              </a>
            </div>

            {/* Inline status / direct deep-link action after choosing a platform */}
            {feedback && (
              <div className="mt-3.5 rounded-2xl border border-white/15 bg-white/[0.06] p-3 text-[12px] text-white/90">
                <div className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D9F99D]" />
                  <p className="leading-[1.4]">{feedback.text}</p>
                </div>
                {(feedback.actionUrl || feedback.mobileSchemeUrl) && (
                  <div className="mt-2.5 flex flex-wrap gap-2 pl-6">
                    {feedback.actionUrl && (
                      <a
                        href={feedback.actionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-white/25"
                      >
                        <span>{feedback.actionLabel}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {feedback.mobileSchemeUrl && (
                      <a
                        href={feedback.mobileSchemeUrl}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-1.5 text-[11.5px] font-bold text-white/90 hover:bg-white/10 sm:hidden"
                      >
                        <span>{feedback.mobileSchemeLabel}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Utility Footer: Copy link & System Share */}
            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[12.5px] font-bold text-white hover:bg-white/12 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Sao chép link</span>
              </button>

              {hasWebShare && (
                <button
                  type="button"
                  onClick={() => {
                    void tryNativeFileShare('ứng dụng khác');
                  }}
                  disabled={isGenerating}
                  className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[12.5px] font-bold text-white hover:bg-white/12 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Chia sẻ khác</span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const InstagramIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.1 1.45a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z" />
  </svg>
);

const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
    <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14c-.29-.04-1.3-.14-2.48-.14-2.45 0-4.13 1.5-4.13 4.24v2.36H7.4v3.2h2.78V22h3.32Z" />
  </svg>
);

const TikTokIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
    <path
      d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6c0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z"
      fill="#25F4EE"
      transform="translate(-0.6,-0.5)"
    />
    <path
      d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6c0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z"
      fill="#FE2C55"
      transform="translate(0.6,0.5)"
    />
    <path
      d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6c0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z"
      fill="#FFFFFF"
    />
  </svg>
);
