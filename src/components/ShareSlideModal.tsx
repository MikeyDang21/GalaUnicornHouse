import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AlumniProfile, MemberProfile } from '../types';
import {
  renderAlumniSlidePngBlob,
  renderSlidePngBlob,
  SlideExportOptions,
} from '../utils/slideExporter';
import { getAlumniDisplayName } from '../data/alumni';
import { SpotifyToast } from './SpotifyToast';
import {
  copyMemberShareUrl,
  createSlidePngFilename,
  getMemberShareUrl,
  isIosDevice,
  saveImageToDevice,
  shareOrDownloadImageBlob,
} from '../utils/mobileShare';

export interface ShareInitialPayload {
  blob: Blob;
  slideIndex: number;
  feedbackText?: string;
}

interface ShareSlideModalProps {
  isOpen: boolean;
  onClose: () => void;
  member?: MemberProfile;
  alumni?: AlumniProfile;
  slideIndex: number;
  slideLabel: string;
  totalSlides?: number;
  exportOptions?: SlideExportOptions;
  initialPayload?: ShareInitialPayload | null;
}

export const ShareSlideModal: React.FC<ShareSlideModalProps> = ({
  isOpen,
  onClose,
  member,
  alumni,
  slideIndex,
  slideLabel,
  totalSlides,
  exportOptions,
  initialPayload,
}) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isIos = useMemo(() => isIosDevice(), []);

  const entityKind: 'member' | 'alumni' = alumni ? 'alumni' : 'member';
  const entityId = alumni ? alumni.id : member?.id ?? '';
  const entityDisplayName = alumni
    ? getAlumniDisplayName(alumni)
    : member?.name ?? 'Unicorn';
  const resolvedTotalSlides = totalSlides ?? (alumni ? 5 : 6);

  const shareUrl = useMemo(
    () => getMemberShareUrl(entityId, entityKind),
    [entityId, entityKind]
  );

  const filename = useMemo(
    () => createSlidePngFilename(entityId, slideIndex),
    [entityId, slideIndex]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const renderTargetBlob = useCallback(async (): Promise<Blob> => {
    if (alumni) {
      return renderAlumniSlidePngBlob(alumni, slideIndex, exportOptions);
    }
    if (member) {
      return renderSlidePngBlob(member, slideIndex, exportOptions);
    }
    throw new Error('Missing profile');
  }, [alumni, member, slideIndex, exportOptions]);

  useEffect(() => {
    if (!isOpen) {
      setFeedback(null);
      setCopiedLink(false);
      return;
    }

    let cancelled = false;
    let createdUrl = '';

    if (
      initialPayload &&
      initialPayload.slideIndex === slideIndex &&
      initialPayload.blob
    ) {
      createdUrl = URL.createObjectURL(initialPayload.blob);
      setBlob(initialPayload.blob);
      setPreviewUrl(createdUrl);
      setIsGenerating(false);
      setFeedback(initialPayload.feedbackText ?? null);

      return () => {
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    setIsGenerating(true);
    setBlob(null);
    setPreviewUrl('');
    setFeedback(null);

    renderTargetBlob()
      .then((rendered) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(rendered);
        setBlob(rendered);
        setPreviewUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback('Không thể tạo ảnh xem trước, vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [
    isOpen,
    renderTargetBlob,
    slideIndex,
    exportOptions?.slide3Flipped,
    exportOptions?.slide5Flipped,
    exportOptions?.alumniPhotoIndex,
    initialPayload,
  ]);

  const ensureBlob = async (): Promise<Blob> => {
    if (blob) return blob;
    const rendered = await renderTargetBlob();
    setBlob(rendered);
    return rendered;
  };

  const handleImageAction = async (intent: 'story' | 'save') => {
    if (isGenerating || isSharing) return;
    setIsSharing(true);
    try {
      const activeBlob = await ensureBlob();

      if (intent === 'save') {
        const outcome = await saveImageToDevice(
          activeBlob,
          entityId,
          filename,
          entityKind
        );
        if (outcome.status !== 'cancelled') {
          showToast(outcome.toastMessage);
          setFeedback(outcome.toastMessage);
        }
        return;
      }

      const result = await shareOrDownloadImageBlob(activeBlob, filename);
      if (result === 'shared') {
        setFeedback(
          'Đã mở bảng chia sẻ! Chọn Messenger, Zalo, Facebook hoặc Instagram để gửi ảnh.'
        );
      } else if (result === 'fallback-downloaded') {
        setFeedback(
          isIos
            ? 'Đã tải ảnh 9:16! Nhấn giữ vào ảnh ở trên để Lưu vào Ảnh (Photos).'
            : 'Đã tải ảnh 1080×1920 về máy của bạn!'
        );
      }
    } catch {
      setFeedback('Không thể xuất ảnh lúc này, vui lòng thử lại.');
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyMemberShareUrl(entityId, entityKind);
    if (ok) {
      setCopiedLink(true);
      setFeedback('Đã sao chép link trang Unicorn Wrapped!');
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      setFeedback(`Link trang: ${shareUrl}`);
    }
  };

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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/78 backdrop-blur-md p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 36, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] max-h-[94dvh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#16161B]/95 p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.88)]"
            style={{
              paddingBottom: 'max(20px, calc(env(safe-area-inset-bottom) + 14px))',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#D9F99D]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    Trang {slideIndex + 1}/{resolvedTotalSlides} · {slideLabel}
                  </span>
                </div>
                <h3 className="mt-1 font-display-wrapped text-[20px] font-extrabold text-white">
                  Chia sẻ &amp; Lưu ảnh 9:16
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

            {/* Crisp 9:16 Card Image Preview (long-press enabled for iOS Save to Photos) */}
            <div className="mt-4 flex flex-col items-center">
              <div className="relative h-[min(40dvh,300px)] aspect-[9/16] overflow-hidden rounded-2xl border border-white/20 bg-[#111114] shadow-[0_18px_48px_rgba(0,0,0,0.72)]">
                {isGenerating || !previewUrl ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white/[0.04]">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-[#D9F99D]" />
                    <span className="text-[11px] font-semibold text-white/60">
                      Đang tạo ảnh 1080×1920…
                    </span>
                  </div>
                ) : (
                  <img
                    src={previewUrl}
                    alt={`Unicorn Wrapped 2026 - ${entityDisplayName}`}
                    className="h-full w-full object-contain select-auto"
                    style={{ WebkitTouchCallout: 'default' }}
                  />
                )}
              </div>

              <p className="mt-2.5 text-center text-[11.5px] font-medium text-white/60">
                {isIos
                  ? 'Ảnh chuẩn 9:16 · Có thể nhấn giữ vào ảnh để Lưu vào Ảnh (Photos)'
                  : `Ảnh 1080×1920 sắc nét của ${entityDisplayName}`}
              </p>
            </div>

            {/* 2 Primary Action Buttons */}
            <div className="mt-4 flex flex-col gap-2.5">
              {/* Primary Lime CTA: Post to Story / Social Media via navigator.share */}
              <button
                type="button"
                onClick={() => void handleImageAction('story')}
                disabled={isGenerating || isSharing}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D9F99D] px-4 text-[14.5px] font-extrabold text-[#141414] shadow-[0_10px_28px_rgba(217,249,157,0.22)] transition-all hover:bg-[#ECFCCB] active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <Share2 className="h-4.5 w-4.5 stroke-[2.3]" />
                <span>
                  {isSharing ? 'Đang mở chia sẻ…' : 'Đăng lên Story / Mạng xã hội'}
                </span>
              </button>

              {/* Secondary Dark-Glass CTA: Save Image to Device */}
              <button
                type="button"
                onClick={() => void handleImageAction('save')}
                disabled={isGenerating || isSharing}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.22] bg-[rgba(15,15,20,0.82)] px-4 text-[13.5px] font-bold text-white backdrop-blur-[16px] transition-all hover:bg-[rgba(15,15,20,0.94)] active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>Lưu ảnh về máy</span>
              </button>
            </div>

            {/* Inline Status / iOS Fallback Hint */}
            {feedback && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[12px] text-white/90">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D9F99D]" />
                <p className="leading-[1.4]">{feedback}</p>
              </div>
            )}

            {/* Small Secondary Footer Button: Copy Page Link */}
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-white/65 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#D9F99D]" />
                    <span className="text-[#D9F99D]">Đã sao chép link trang</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép link trang</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>

          <SpotifyToast
            message={toastMessage}
            bottomOffsetClass="bottom-[max(20px,calc(env(safe-area-inset-bottom)+16px))]"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
