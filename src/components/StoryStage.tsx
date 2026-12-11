import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, Download, Share2 } from 'lucide-react';
import { MemberProfile } from '../types';
import { MEMBER_SLIDE_TRACKS, WrappedMusicTrack } from '../data/projectTracks';
import { ShaderInteraction, ThermalVariant } from './ThermalShaderCanvas';
import { UnicornMark } from './UnicornMark';
import { ShareInitialPayload, ShareSlideModal } from './ShareSlideModal';
import { SpotifyToast } from './SpotifyToast';
import { unlockAudioContext } from '../utils/soundEffects';
import { renderSlidePngBlob, SlideExportOptions } from '../utils/slideExporter';
import {
  isIosDevice,
  saveImageToDevice,
} from '../utils/mobileShare';
import { Slide0Globe } from './slides/Slide0Globe';
import { Slide1Intro } from './slides/Slide1Intro';
import { Slide2Days } from './slides/Slide2Days';
import { Slide3Personality } from './slides/Slide3Personality';
import { Slide4Projects } from './slides/Slide4Projects';
import { Slide5FoilPack } from './slides/Slide5FoilPack';
import { Slide6Poster } from './slides/Slide6Poster';

interface StoryStageProps {
  member: MemberProfile;
  musicPool?: WrappedMusicTrack[];
  soundEnabled: boolean;
  isMusicPlaying?: boolean;
  activeTrack?: WrappedMusicTrack | null;
  onSelectSlideTrack?: (track: WrappedMusicTrack) => void;
  onToggleSound: () => void;
  onExit: () => void;
  onRewindToIntroPack?: () => void;
  onVariantChange: (variant: ThermalVariant) => void;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onShareOpenChange?: (isOpen: boolean) => void;
}

const MEMBER_SLIDE_TRACK_INDICES = [0, 1, 2, 3, 4, 5, 5];

const SLIDE_VARIANTS: ThermalVariant[] = [
  'globe',
  'intro',
  'days',
  'personality',
  'projects',
  'pack',
  'poster',
];

const SLIDE_LABELS = [
  'Mở màn',
  'Khởi đầu',
  'Số phút đồng hành',
  'Thẻ tính cách',
  'Sự kiện đã tham gia',
  'Thẻ Vinh Danh',
  'Poster 9:16',
];

const verticalSlideVariants = {
  enter: (dir: number) => ({
    y: dir > 0 ? '26%' : '-26%',
    opacity: 0,
  }),
  center: {
    y: '0%',
    opacity: 1,
  },
  exit: (dir: number) => ({
    y: dir > 0 ? '-20%' : '20%',
    opacity: 0,
  }),
};

export const StoryStage: React.FC<StoryStageProps> = ({
  member,
  musicPool,
  soundEnabled,
  isMusicPlaying,
  activeTrack = null,
  onSelectSlideTrack,
  onToggleSound,
  onExit,
  onRewindToIntroPack,
  onVariantChange,
  onShaderInteraction,
  onShareOpenChange,
}) => {
  const waveActive = isMusicPlaying ?? soundEnabled;
  const slideTracks = useMemo(
    () => (musicPool && musicPool.length > 0 ? musicPool : MEMBER_SLIDE_TRACKS),
    [musicPool]
  );
  const [{ index: slideIndex, dir }, setSlideState] = useState({ index: 0, dir: 1 });
  const visibleActiveTrack =
    slideTracks[MEMBER_SLIDE_TRACK_INDICES[slideIndex] ?? 0] ??
    slideTracks[0] ??
    null;
  const hasDynamicIsland = Boolean(visibleActiveTrack);
  const exportSlideIndex = Math.max(0, slideIndex - 1);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [slide3Flipped, setSlide3Flipped] = useState(false);
  const [slide5Flipped, setSlide5Flipped] = useState(false);
  const [shareInitialPayload, setShareInitialPayload] =
    useState<ShareInitialPayload | null>(null);
  const [downloadState, setDownloadState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const wheelLockRef = useRef<number>(0);
  const lastTrackKeyRef = useRef<string | null>(null);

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

  useEffect(() => {
    onShareOpenChange?.(isShareOpen);
  }, [isShareOpen, onShareOpenChange]);

  useEffect(() => {
    return () => {
      onShareOpenChange?.(false);
    };
  }, [onShareOpenChange]);

  useEffect(() => {
    if (visibleActiveTrack && soundEnabled) {
      const key = `${member.id}:${visibleActiveTrack.videoId}:${visibleActiveTrack.startSeconds}`;
      if (lastTrackKeyRef.current !== key) {
        lastTrackKeyRef.current = key;
        onSelectSlideTrack?.(visibleActiveTrack);
      }
    }
  }, [member.id, onSelectSlideTrack, soundEnabled, visibleActiveTrack]);

  useEffect(() => {
    onVariantChange(SLIDE_VARIANTS[slideIndex]);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
    setDownloadState('idle');
    setSlide3Flipped(false);
    setSlide5Flipped(false);
  }, [slideIndex, member.id, onVariantChange, onShaderInteraction]);

  const exportOptions: SlideExportOptions = {
    slide3Flipped,
    slide5Flipped,
  };

  const openShareModalWithFallback = useCallback(
    (blob: Blob, targetSlideIndex: number) => {
      setShareInitialPayload({
        blob,
        slideIndex: targetSlideIndex,
        feedbackText: isIosDevice()
          ? 'Nhấn giữ vào ảnh ở trên để Lưu vào Ảnh (Photos).'
          : 'Đã tải ảnh 1080×1920 về máy và sao chép đường dẫn!',
      });
      setIsShareOpen(true);
    },
    []
  );

  const handleSaveCurrentSlide = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (slideIndex === 0 || downloadState === 'saving') return;
      setDownloadState('saving');
      try {
        const blob = await renderSlidePngBlob(member, exportSlideIndex, {
          slide3Flipped,
          slide5Flipped,
        });
        const outcome = await saveImageToDevice(blob, member.id);
        if (outcome.status === 'cancelled') {
          setDownloadState('idle');
          return;
        }
        setDownloadState('saved');
        setTimeout(() => setDownloadState('idle'), 2200);
        showToast(outcome.toastMessage);
        if (outcome.status === 'ios-fallback-downloaded') {
          openShareModalWithFallback(blob, exportSlideIndex);
        }
      } catch {
        setDownloadState('idle');
      }
    },
    [
      downloadState,
      exportSlideIndex,
      member,
      openShareModalWithFallback,
      showToast,
      slide3Flipped,
      slide5Flipped,
      slideIndex,
    ]
  );

  const goToSlide = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(SLIDE_VARIANTS.length - 1, nextIdx));
    setSlideState((prev) => {
      if (clamped === prev.index) return prev;
      return { index: clamped, dir: clamped > prev.index ? 1 : -1 };
    });
  }, []);

  const goNext = useCallback(() => {
    setSlideState((prev) => {
      if (prev.index >= SLIDE_VARIANTS.length - 1) return prev;
      return { index: prev.index + 1, dir: 1 };
    });
  }, []);

  const goPrev = useCallback(() => {
    if (slideIndex <= 0) {
      onRewindToIntroPack?.();
      return;
    }
    setSlideState((prev) => {
      if (prev.index <= 0) return prev;
      return { index: prev.index - 1, dir: -1 };
    });
  }, [onRewindToIntroPack, slideIndex]);

  // Keyboard navigation (Vertical & Arrow keys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isShareOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsShareOpen(false);
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, isShareOpen, onExit]);

  // Vertical Touch Swipe (Swipe Up -> Next, Swipe Down -> Prev)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Require predominantly vertical swipe to prevent fighting horizontal card interactions
    if (Math.abs(dy) > 34 && Math.abs(dy) > Math.abs(dx) * 1.1) {
      if (soundEnabled) unlockAudioContext();
      if (dy < 0) goNext(); // Swipe Up -> Next slide
      else goPrev(); // Swipe Down -> Previous slide
    }
  };

  // Vertical Pointer Drag support for mouse/trackpad drag gestures
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return; // Handled cleanly by touch events above
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;

    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      if (soundEnabled) unlockAudioContext();
      if (dy < 0) goNext();
      else goPrev();
    }
  };

  // Mouse Wheel / Trackpad Vertical Scroll -> Slide transitions with debounce
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isShareOpen) return;
    if (Math.abs(e.deltaY) < 22 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 520) return;
    wheelLockRef.current = now;

    if (soundEnabled) unlockAudioContext();
    if (e.deltaY > 0) goNext();
    else goPrev();
  };

  return (
    <div
      onWheel={handleWheel}
      className="relative z-20 flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none"
    >
      {/* Pure Focused 9:16 Story Viewport (Full-bleed 100dvh mobile-first; clean 9:16 stage on wider screens) */}
      <div
        onClick={() => {
          if (soundEnabled) unlockAudioContext();
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="relative h-[100dvh] w-full overflow-hidden overscroll-none touch-none select-none md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16]"
      >
        {/* Top Chrome with iPhone Notch / Safe-Area Inset protection */}
        <div
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          style={{
            paddingTop: hasDynamicIsland
              ? 'max(10px, calc(env(safe-area-inset-top) + 6px))'
              : 'max(12px, calc(env(safe-area-inset-top) + 8px))',
          }}
          className={`absolute top-0 right-0 left-0 z-30 flex flex-col px-3.5 pb-1.5 ${
            hasDynamicIsland ? 'gap-1' : 'gap-2'
          }`}
        >
          {/* 7 Progress Segments */}
          <div className="flex items-center gap-1.5">
            {SLIDE_VARIANTS.map((v, idx) => (
              <button
                key={v}
                type="button"
                aria-label={`Đến trang ${idx + 1}: ${SLIDE_LABELS[idx]}`}
                onClick={() => goToSlide(idx)}
                className="group relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/25 cursor-pointer"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    idx <= slideIndex ? 'w-full bg-white' : 'w-0 bg-white'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* 3-slot compact controls */}
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onExit}
              aria-label="Quay lại trang chủ"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center justify-center">
              <UnicornMark
                className={`${
                  hasDynamicIsland || slideIndex === 0 ? 'h-10 w-10' : 'h-12 w-12'
                } ring-1 ring-white/55 shadow-[0_4px_16px_rgba(0,0,0,0.7)] transition-all`}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (
                  visibleActiveTrack &&
                  (!soundEnabled || !isMusicPlaying) &&
                  activeTrack?.videoId !== visibleActiveTrack.videoId
                ) {
                  lastTrackKeyRef.current = `${member.id}:${visibleActiveTrack.videoId}:${visibleActiveTrack.startSeconds}`;
                  onSelectSlideTrack?.(visibleActiveTrack);
                } else {
                  onToggleSound();
                }
              }}
              aria-label={waveActive ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
            >
              <MusicWaveIcon active={waveActive} />
            </button>
          </div>

          {/* Compact iPhone Dynamic Island Now-Playing Pill under Unicorn Logo */}
          <AnimatePresence>
            {visibleActiveTrack && (
              <div className="mt-0.5 flex justify-center pointer-events-none">
                <motion.button
                  key={visibleActiveTrack.videoId}
                  type="button"
                  onClick={() => {
                    if (
                      (!soundEnabled || !isMusicPlaying) &&
                      activeTrack?.videoId !== visibleActiveTrack.videoId
                    ) {
                      lastTrackKeyRef.current = `${member.id}:${visibleActiveTrack.videoId}:${visibleActiveTrack.startSeconds}`;
                      onSelectSlideTrack?.(visibleActiveTrack);
                    } else {
                      onToggleSound();
                    }
                  }}
                  initial={{ opacity: 0, scaleX: 0.45, scaleY: 0.72, y: -8 }}
                  animate={{ opacity: 1, scaleX: 1, scaleY: 1, y: 0 }}
                  exit={{ opacity: 0, scaleX: 0.45, scaleY: 0.72, y: -8 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  aria-label={`${waveActive ? 'Tạm dừng' : 'Phát tiếp'}: ${visibleActiveTrack.title} - ${visibleActiveTrack.artist}`}
                  className="pointer-events-auto flex max-w-[min(78vw,236px)] items-center gap-2 rounded-full bg-[#050507]/95 px-2.5 py-1 text-left text-white shadow-[0_8px_22px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.16)] backdrop-blur-xl transition-transform active:scale-[0.97] cursor-pointer"
                >
                  <span className="flex h-3 shrink-0 items-center gap-[2px]" aria-hidden="true">
                    {[
                      { min: 3, max: 10, dur: 0.68, delay: 0 },
                      { min: 4, max: 11, dur: 0.82, delay: 0.14 },
                      { min: 3, max: 9, dur: 0.74, delay: 0.26 },
                      { min: 4, max: 10, dur: 0.88, delay: 0.1 },
                    ].map((b, i) => (
                      <motion.span
                        key={i}
                        animate={waveActive ? { height: [b.min, b.max, b.min] } : { height: 2.5 }}
                        transition={
                          waveActive
                            ? { duration: b.dur, repeat: Infinity, delay: b.delay, ease: 'easeInOut' }
                            : { duration: 0.2 }
                        }
                        className={`w-[2px] rounded-full ${
                          waveActive
                            ? i % 2 === 0
                              ? 'bg-[#D9F99D]'
                              : 'bg-[#22D3EE]'
                            : 'bg-white/40'
                        }`}
                      />
                    ))}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] font-extrabold leading-[1.15] tracking-[-0.01em] text-white">
                      {visibleActiveTrack.title}
                    </span>
                    <span className="block truncate text-[9px] font-medium leading-[1.15] text-white/65">
                      {visibleActiveTrack.artist}
                    </span>
                  </span>
                </motion.button>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Active Slide Content with Smooth Vertical Slide Transition */}
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={`${member.id}-${slideIndex}`}
            custom={dir}
            variants={verticalSlideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              y: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.22 },
            }}
            className="h-full w-full"
          >
            {slideIndex === 0 && <Slide0Globe hasDynamicIsland={hasDynamicIsland} />}
            {slideIndex === 1 && (
              <Slide1Intro member={member} hasDynamicIsland={hasDynamicIsland} />
            )}
            {slideIndex === 2 && (
              <Slide2Days member={member} hasDynamicIsland={hasDynamicIsland} />
            )}
            {slideIndex === 3 && (
              <Slide3Personality
                member={member}
                soundEnabled={soundEnabled}
                hasDynamicIsland={hasDynamicIsland}
                onShaderInteraction={onShaderInteraction}
                onFlipChange={setSlide3Flipped}
              />
            )}
            {slideIndex === 4 && (
              <Slide4Projects
                member={member}
                hasDynamicIsland={hasDynamicIsland}
              />
            )}
            {slideIndex === 5 && (
              <Slide5FoilPack
                member={member}
                soundEnabled={soundEnabled}
                hasDynamicIsland={hasDynamicIsland}
                onShaderInteraction={onShaderInteraction}
                onFlipChange={setSlide5Flipped}
              />
            )}
            {slideIndex === 6 && (
              <Slide6Poster
                member={member}
                hasDynamicIsland={hasDynamicIsland}
                onOpenShare={() => {
                  setShareInitialPayload(null);
                  setIsShareOpen(true);
                }}
                onFallbackPreview={(blob) => openShareModalWithFallback(blob, 5)}
                onSavedToast={showToast}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom Navigation Bar */}
        {slideIndex === 0 ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            style={{
              bottom: 'max(18px, calc(env(safe-area-inset-bottom) + 14px))',
            }}
            className="pointer-events-none absolute right-0 left-0 z-30 flex items-end justify-start px-5"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (soundEnabled) unlockAudioContext();
                goNext();
              }}
              aria-label="Tiếp theo: Mở slide giới thiệu thành viên"
              className="pointer-events-auto group flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none"
            >
              <span className="text-[11px] font-bold tracking-[0.01em] text-white/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                Tiếp
              </span>
              <motion.span
                animate={{ y: [0, 4, 0] }}
                transition={{ duration: 1.65, repeat: Infinity, ease: 'easeInOut' }}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/18 bg-[#121216]/75 text-white shadow-[0_8px_20px_rgba(0,0,0,0.55)] backdrop-blur-md transition-transform group-hover:scale-105 group-active:scale-95"
              >
                <ArrowDown className="h-4.5 w-4.5 stroke-[2.2]" />
              </motion.span>
            </button>
          </div>
        ) : slideIndex < SLIDE_VARIANTS.length - 1 ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            style={{
              bottom: 'max(12px, calc(env(safe-area-inset-bottom) + 8px))',
            }}
            className="absolute right-0 left-0 z-30 flex items-center justify-between px-4 pointer-events-none"
          >
            {/* Left: Native Web Share / PNG Save for current slide */}
            <button
              type="button"
              onClick={handleSaveCurrentSlide}
              disabled={downloadState === 'saving'}
              aria-label="Lưu ảnh slide này"
              style={{
                background: 'rgba(15, 15, 20, 0.82)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.22)',
              }}
              className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold text-white shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-transform hover:brightness-110 active:scale-[0.97] cursor-pointer"
            >
              {downloadState === 'saved' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#D9F99D]" />
                  <span className="text-[#D9F99D]">Đã lưu</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>{downloadState === 'saving' ? 'Đang xuất...' : 'Lưu ảnh'}</span>
                </>
              )}
            </button>

            {/* Center: Bidirectional Swipe Affordances (Vuốt xuống ← / Vuốt lên →) */}
            <div className="pointer-events-auto flex items-center gap-2">
              <motion.button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (soundEnabled) unlockAudioContext();
                  goPrev();
                }}
                animate={{ y: [0, 4, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                aria-label="Vuốt xuống để xem lại trang trước"
                className="flex flex-col items-center gap-0.5 px-1.5 py-1 text-white/80 hover:text-white transition-colors cursor-pointer focus:outline-none"
              >
                <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt xuống
                </span>
              </motion.button>

              <motion.button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (soundEnabled) unlockAudioContext();
                  goNext();
                }}
                aria-label="Vuốt lên để xem trang tiếp theo"
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                className="flex flex-col items-center gap-0.5 px-1.5 py-1 text-white/95 hover:text-white cursor-pointer focus:outline-none"
              >
                <ArrowUp className="h-3.5 w-3.5 stroke-[2.5] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt lên
                </span>
              </motion.button>
            </div>

            {/* Right: Open High-Contrast Mobile Share Modal */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShareInitialPayload(null);
                setIsShareOpen(true);
              }}
              aria-label="Chia sẻ slide này"
              style={{
                background: 'rgba(15, 15, 20, 0.82)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.22)',
              }}
              className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold text-white shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition-transform hover:brightness-110 active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Chia sẻ</span>
            </button>
          </div>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            style={{
              bottom: 'max(10px, calc(env(safe-area-inset-bottom) + 6px))',
            }}
            className="absolute right-0 left-0 z-30 flex items-center justify-center pointer-events-none"
          >
            <motion.button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (soundEnabled) unlockAudioContext();
                goPrev();
              }}
              animate={{ y: [0, 4, 0] }}
              transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
              aria-label="Vuốt xuống để xem lại trang trước"
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 text-white/80 hover:text-white transition-colors cursor-pointer focus:outline-none"
            >
              <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
              <span className="text-[11px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                Vuốt xuống để xem lại
              </span>
            </motion.button>
          </div>
        )}
      </div>

      <ShareSlideModal
        isOpen={isShareOpen}
        onClose={() => {
          setIsShareOpen(false);
          setShareInitialPayload(null);
        }}
        member={member}
        slideIndex={exportSlideIndex}
        slideLabel={SLIDE_LABELS[Math.max(1, slideIndex)]}
        exportOptions={exportOptions}
        initialPayload={shareInitialPayload}
      />

      <SpotifyToast message={toastMessage} />
    </div>
  );
};

const WAVE_BARS = [
  { min: 4, max: 11, duration: 0.78, delay: 0 },
  { min: 6, max: 16, duration: 0.92, delay: 0.14 },
  { min: 5, max: 18, duration: 0.84, delay: 0.28 },
  { min: 6, max: 15, duration: 0.96, delay: 0.18 },
  { min: 4, max: 10, duration: 0.8, delay: 0.06 },
];

const MusicWaveIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <span className="flex h-[18px] items-center justify-center gap-[2.5px]" aria-hidden="true">
    {WAVE_BARS.map((bar, i) => (
      <motion.span
        key={i}
        animate={
          active
            ? {
                height: [
                  bar.min,
                  bar.max,
                  Math.round((bar.min + bar.max) * 0.55),
                  bar.max - 2,
                  bar.min,
                ],
              }
            : { height: 3 }
        }
        transition={
          active
            ? {
                duration: bar.duration,
                repeat: Infinity,
                delay: bar.delay,
                ease: 'easeInOut',
              }
            : { duration: 0.2 }
        }
        className={`w-[2.5px] rounded-full ${active ? 'bg-[#D9F99D]' : 'bg-white/45'}`}
      />
    ))}
  </span>
);
