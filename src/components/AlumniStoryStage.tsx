import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
} from 'lucide-react';
import { AlumniProfile } from '../types';
import {
  FOUNDER_SLIDE_TRACKS,
  SHARED_SLIDE_TRACKS,
  WrappedMusicTrack,
} from '../data/projectTracks';
import {
  formatAlumniNumber,
  getAlumniDisplayName,
  getAlumniHonorGratitude,
  getEffectiveAlumniGalleryPhotos,
  isFounderAlumni,
} from '../data/alumni';
import { MemberPortrait } from './MemberPortrait';
import { UnicornMark } from './UnicornMark';
import { FoilPouchShader } from './FoilPouchShader';
import { PrismSparklesLayer } from './PrismSparklesLayer';
import { ShareInitialPayload, ShareSlideModal } from './ShareSlideModal';
import { SpotifyToast } from './SpotifyToast';
import { ShaderInteraction, ThermalVariant } from './ThermalShaderCanvas';
import { renderAlumniSlidePngBlob } from '../utils/slideExporter';
import { isIosDevice, saveImageToDevice } from '../utils/mobileShare';
import {
  playCardFlip,
  playFoilRustle,
  triggerMobileHaptic,
  unlockAudioContext,
} from '../utils/soundEffects';

interface AlumniStoryStageProps {
  alumni: AlumniProfile;
  musicPool?: WrappedMusicTrack[];
  founderSlideTracks?: WrappedMusicTrack[];
  soundEnabled: boolean;
  isMusicPlaying?: boolean;
  activeTrack?: WrappedMusicTrack | null;
  onSelectPhotoTrack?: (track: WrappedMusicTrack) => void;
  onToggleSound: () => void;
  onExit: () => void;
  onVariantChange: (variant: ThermalVariant) => void;
  onShaderInteraction?: (interaction: ShaderInteraction) => void;
  onShareOpenChange?: (isOpen: boolean) => void;
}

const ALUMNI_SHARED_TRACK_INDICES = [0, 1, 2, 3, 5];

const ALUMNI_SLIDE_VARIANTS: ThermalVariant[] = [
  'intro',
  'days',
  'pack',
  'poster',
  'pack',
];

const ALUMNI_SLIDE_LABELS = [
  'Chào mừng trở về',
  'Dẫn nhập kỷ niệm',
  'Bộ ảnh kỷ niệm',
  'Thời gian đồng hành',
  'Thẻ Tên Vinh Danh 3D',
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

export const AlumniStoryStage: React.FC<AlumniStoryStageProps> = ({
  alumni,
  musicPool,
  founderSlideTracks,
  soundEnabled,
  isMusicPlaying,
  activeTrack = null,
  onSelectPhotoTrack,
  onToggleSound,
  onExit,
  onVariantChange,
  onShaderInteraction,
  onShareOpenChange,
}) => {
  const waveActive = isMusicPlaying ?? soundEnabled;
  const isFounder = useMemo(() => isFounderAlumni(alumni), [alumni]);
  const fullName = useMemo(() => getAlumniDisplayName(alumni, true), [alumni]);
  const founderDisplayName = useMemo(
    () => getAlumniDisplayName(alumni, false),
    [alumni]
  );
  const formattedMinutes = useMemo(
    () => formatAlumniNumber(alumni.minutesTogether),
    [alumni.minutesTogether]
  );

  const galleryPhotos = useMemo(
    () => getEffectiveAlumniGalleryPhotos(alumni),
    [alumni]
  );

  const sharedTracks = useMemo(() => {
    if (musicPool && musicPool.length > 0) {
      return musicPool;
    }
    return SHARED_SLIDE_TRACKS;
  }, [musicPool]);

  const founderTracks = useMemo(() => {
    if (founderSlideTracks && founderSlideTracks.length > 0) {
      return founderSlideTracks;
    }
    return FOUNDER_SLIDE_TRACKS;
  }, [founderSlideTracks]);

  const [{ index: pageIndex, dir }, setPageState] = useState({ index: 0, dir: 1 });
  const [packPhase, setPackPhase] = useState<'sealed' | 'ripping' | 'revealed'>('sealed');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [photoDir, setPhotoDir] = useState(1);
  const [tearProgress, setTearProgress] = useState(0);
  const [glare, setGlare] = useState({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const visibleActiveTrack = isFounder
    ? founderTracks[pageIndex] ?? founderTracks[0] ?? null
    : pageIndex === 1
      ? founderTracks.find((t) => t.videoId === 'eP4lquNW3So') ??
        founderTracks[0] ??
        sharedTracks[1] ??
        null
      : sharedTracks[ALUMNI_SHARED_TRACK_INDICES[pageIndex] ?? 0] ??
        sharedTracks[0] ??
        null;
  const hasDynamicIsland = Boolean(visibleActiveTrack);

  // Count-up display for Page 4
  const [minutesCount, setMinutesCount] = useState(alumni.minutesTogether);

  const [isShareOpen, setIsShareOpen] = useState(false);
  const [failedFounderUrl, setFailedFounderUrl] = useState<string | null>(null);
  const [shareInitialPayload, setShareInitialPayload] =
    useState<ShareInitialPayload | null>(null);
  const [downloadState, setDownloadState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const packDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const packRef = useRef<HTMLDivElement | null>(null);
  const memoryCardRef = useRef<HTMLDivElement | null>(null);
  const honorCardRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const ripTimerRef = useRef<number | null>(null);
  const lastPhotoTrackKeyRef = useRef<string | null>(null);

  // Play each slide's dedicated track continuously across slides (opening the photo pack never interrupts slide music).
  useEffect(() => {
    if (visibleActiveTrack && soundEnabled) {
      const key = `${alumni.id}:${pageIndex}:${visibleActiveTrack.videoId}:${visibleActiveTrack.startSeconds}`;
      if (lastPhotoTrackKeyRef.current !== key) {
        lastPhotoTrackKeyRef.current = key;
        onSelectPhotoTrack?.(visibleActiveTrack);
      }
    }
  }, [
    alumni.id,
    onSelectPhotoTrack,
    pageIndex,
    soundEnabled,
    visibleActiveTrack,
  ]);

  const isMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768);

  const orbitParticles = useMemo(() => {
    const colors = ['#CFFAFE', '#06B6D4', '#8B5CF6', '#FBBF24', '#FFFFFF'];
    const count = isMobile ? 12 : 24;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const radiusX = 36 + (i % 4) * 6;
      const radiusY = 38 + (i % 3) * 5;
      return {
        id: i,
        x: 50 + Math.cos(angle) * radiusX,
        y: 50 + Math.sin(angle) * radiusY,
        dx: Math.round(Math.cos(angle + 1.2) * 14),
        dy: Math.round(Math.sin(angle + 1.2) * 14),
        size: i % 4 === 0 ? 4 : i % 2 === 0 ? 2.5 : 1.8,
        color: colors[i % colors.length],
        duration: 3.4 + (i % 5) * 0.65,
        delay: (i % 7) * 0.3,
      };
    });
  }, [isMobile]);

  const confettiBurst = useMemo(() => {
    const colors = ['#CFFAFE', '#FDE68A', '#DDD6FE', '#FCE7F3', '#67E8F9', '#A7F3D0', '#FFFFFF'];
    const count = isMobile ? 16 : 24;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.15;
      const dist = 120 + (i % 5) * 38;
      return {
        id: i,
        tx: Math.cos(angle) * dist,
        ty: Math.sin(angle) * dist - 40,
        rot: (i % 2 === 0 ? 1 : -1) * (160 + (i % 4) * 75),
        w: 7 + (i % 3) * 4,
        h: 4 + (i % 2) * 4,
        color: colors[i % colors.length],
        isDiamond: i % 3 === 0,
      };
    });
  }, [isMobile]);

  const cardGlitter = useMemo(() => {
    const count = isMobile ? 22 : 42;
    return Array.from({ length: count }, (_, i) => {
      const s1 = ((i * 71 + 19) % 100) / 100;
      const s2 = ((i * 43 + 53) % 100) / 100;
      return {
        x: 6 + s1 * 80,
        y: 22 + s2 * 74,
        size: i % 5 === 0 ? 2.6 : i % 2 === 0 ? 1.8 : 1.2,
        delay: (i % 8) * 0.28,
        opacity: 0.32 + (i % 4) * 0.17,
      };
    });
  }, [isMobile]);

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
      if (ripTimerRef.current !== null) {
        window.clearTimeout(ripTimerRef.current);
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
    onVariantChange(ALUMNI_SLIDE_VARIANTS[pageIndex]);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
    setDownloadState('idle');
    setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, [pageIndex, alumni.id, onVariantChange, onShaderInteraction]);

  // Reset gallery index cleanly if custom photos list changes
  useEffect(() => {
    setPhotoIdx(0);
  }, [alumni.id, galleryPhotos.length]);

  // Animate Page 4 counter smoothly
  useEffect(() => {
    if (pageIndex !== 3) return;
    const targetMins = Math.max(0, alumni.minutesTogether);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setMinutesCount(targetMins);
      return;
    }

    setMinutesCount(0);
    const duration = 1200;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setMinutesCount(Math.round(eased * targetMins));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pageIndex, alumni.minutesTogether]);

  const goToPage = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(ALUMNI_SLIDE_VARIANTS.length - 1, nextIdx));
    setPageState((prev) => {
      if (clamped === prev.index) return prev;
      return { index: clamped, dir: clamped > prev.index ? 1 : -1 };
    });
  }, []);

  const goNext = useCallback(() => {
    setPageState((prev) => {
      if (prev.index >= ALUMNI_SLIDE_VARIANTS.length - 1) return prev;
      return { index: prev.index + 1, dir: 1 };
    });
  }, []);

  const goPrev = useCallback(() => {
    setPageState((prev) => {
      if (prev.index <= 0) return prev;
      return { index: prev.index - 1, dir: -1 };
    });
  }, []);

  const triggerOpenPack = useCallback(() => {
    if (packPhase !== 'sealed') return;
    if (soundEnabled) unlockAudioContext();
    triggerMobileHaptic(18);
    setPackPhase('ripping');
    setTearProgress(1);
    onShaderInteraction?.({ nx: 0, ny: 0, impulse: 1 });
    playFoilRustle(soundEnabled);
    ripTimerRef.current = window.setTimeout(() => {
      triggerMobileHaptic([55, 35, 90]);
      setPackPhase('revealed');
      setPhotoIdx(0);
      setPhotoDir(1);
      window.setTimeout(() => {
        onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
      }, 650);
    }, 560);
  }, [onShaderInteraction, packPhase, soundEnabled]);

  const goNextPhoto = useCallback(() => {
    if (galleryPhotos.length === 0) return;
    if (soundEnabled) unlockAudioContext();
    playCardFlip(soundEnabled);
    setPhotoDir(1);
    setPhotoIdx((prev) => (prev + 1) % galleryPhotos.length);
  }, [galleryPhotos.length, soundEnabled]);

  const goPrevPhoto = useCallback(() => {
    if (galleryPhotos.length === 0) return;
    if (soundEnabled) unlockAudioContext();
    playCardFlip(soundEnabled);
    setPhotoDir(-1);
    setPhotoIdx((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length);
  }, [galleryPhotos.length, soundEnabled]);

  const handleResetPack = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (soundEnabled) unlockAudioContext();
      setPackPhase('sealed');
      setTearProgress(0);
      setPhotoIdx(0);
    },
    [soundEnabled]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isShareOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsShareOpen(false);
        }
        return;
      }
      if (pageIndex === 2 && packPhase === 'revealed') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNextPhoto();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrevPhoto();
          return;
        }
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
  }, [goNext, goNextPhoto, goPrev, goPrevPhoto, isShareOpen, onExit, packPhase, pageIndex]);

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

  const handleSaveCurrentPage = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (downloadState === 'saving') return;
      setDownloadState('saving');
      try {
        const blob = await renderAlumniSlidePngBlob(alumni, pageIndex, {
          alumniPhotoIndex: photoIdx,
        });
        const outcome = await saveImageToDevice(
          blob,
          alumni.id,
          undefined,
          'alumni'
        );
        if (outcome.status === 'cancelled') {
          setDownloadState('idle');
          return;
        }
        setDownloadState('saved');
        setTimeout(() => setDownloadState('idle'), 2200);
        showToast(outcome.toastMessage);
        if (outcome.status === 'ios-fallback-downloaded') {
          openShareModalWithFallback(blob, pageIndex);
        }
      } catch {
        setDownloadState('idle');
      }
    },
    [alumni, downloadState, openShareModalWithFallback, pageIndex, photoIdx, showToast]
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isShareOpen) return;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isShareOpen || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = touchStartRef.current.y - t.clientY;
    touchStartRef.current = null;

    if (
      pageIndex === 2 &&
      packPhase === 'revealed' &&
      Math.abs(dx) > 28 &&
      Math.abs(dx) > Math.abs(dy) * 1.05
    ) {
      if (dx < 0) goNextPhoto();
      else goPrevPhoto();
      return;
    }

    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.1) {
      if (dy > 0) goNext();
      else goPrev();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isShareOpen || e.pointerType === 'touch') return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isShareOpen || e.pointerType === 'touch' || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = pointerStartRef.current.y - e.clientY;
    pointerStartRef.current = null;

    if (
      pageIndex === 2 &&
      packPhase === 'revealed' &&
      Math.abs(dx) > 32 &&
      Math.abs(dx) > Math.abs(dy) * 1.05
    ) {
      if (dx < 0) goNextPhoto();
      else goPrevPhoto();
      return;
    }

    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.1) {
      if (dy > 0) goNext();
      else goPrev();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isShareOpen) return;
    if (Math.abs(e.deltaY) <= 18 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const now = performance.now();
    if (now - wheelLockRef.current < 480) return;
    wheelLockRef.current = now;
    if (e.deltaY > 0) goNext();
    else goPrev();
  };

  const handlePackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (packPhase !== 'sealed') return;
    e.stopPropagation();
    if (soundEnabled) unlockAudioContext();
    packDragStartRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = packRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const nx = (px - 0.5) * 2;
      const ny = (0.5 - py) * 2;
      setGlare({ nx, ny, rx: ny * 9, ry: nx * 11 });
      onShaderInteraction?.({
        nx,
        ny,
        impulse: packPhase === 'ripping' ? 1 : 0,
      });
    }

    if (packPhase === 'sealed' && packDragStartRef.current) {
      const dx = Math.abs(e.clientX - packDragStartRef.current.x);
      const dy = Math.abs(e.clientY - packDragStartRef.current.y);
      if (dy > dx * 1.15 && dy > 24) {
        packDragStartRef.current = null;
        setTearProgress(0);
        return;
      }
      const prog = Math.min(1, dx / 85);
      setTearProgress(prog);
      if (prog >= 0.65) {
        packDragStartRef.current = null;
        triggerOpenPack();
      }
    }
  };

  const handlePackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (packPhase !== 'sealed') return;
    if (packDragStartRef.current) {
      const dx = Math.abs(e.clientX - packDragStartRef.current.x);
      const dy = Math.abs(e.clientY - packDragStartRef.current.y);
      packDragStartRef.current = null;
      if (dx < 10 && dy < 10) {
        e.stopPropagation();
        triggerOpenPack();
      } else {
        setTearProgress(0);
      }
    }
  };

  const handleTiltMove = (
    ref: React.RefObject<HTMLDivElement | null>,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setCardTilt({
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 16,
      gx: px * 100,
      gy: py * 100,
    });
    onShaderInteraction?.({
      nx: (px - 0.5) * 2,
      ny: (0.5 - py) * 2,
      impulse: 0,
    });
  };

  const activePhoto =
    galleryPhotos.length > 0
      ? galleryPhotos[photoIdx] ?? galleryPhotos[0]
      : null;

  return (
    <div className="relative z-20 flex h-[100dvh] w-full items-center justify-center overflow-hidden">
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="relative h-[100dvh] w-full overflow-hidden overscroll-none touch-none select-none md:h-[min(94dvh,850px)] md:w-auto md:aspect-[9/16] md:rounded-[28px] md:shadow-[0_32px_90px_rgba(0,0,0,0.8)] md:ring-1 md:ring-white/15"
      >
        {/* Top Segmented Progress Bars + Header (5 pages) */}
        <header
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          style={{
            paddingTop: hasDynamicIsland
              ? 'max(10px, calc(env(safe-area-inset-top) + 6px))'
              : 'max(14px, calc(env(safe-area-inset-top) + 10px))',
          }}
          className={`absolute top-0 right-0 left-0 z-30 flex flex-col px-3.5 ${
            hasDynamicIsland ? 'gap-1' : 'gap-2'
          }`}
        >
          <div className="flex items-center gap-1.5">
            {ALUMNI_SLIDE_VARIANTS.map((_, idx) => {
              const completed = idx < pageIndex;
              const current = idx === pageIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPage(idx);
                  }}
                  aria-label={`Đi tới trang ${idx + 1}: ${ALUMNI_SLIDE_LABELS[idx]}`}
                  className="group flex-1 py-1.5 cursor-pointer"
                >
                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#F9A8D4]/25">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        completed || current ? 'w-full bg-[#F9A8D4]' : 'w-0 bg-[#F9A8D4]'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onExit}
              aria-label="Quay lại trang chủ"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-[#FBCFE8] backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center justify-center">
              <UnicornMark
                className={`${
                  hasDynamicIsland ? 'h-10 w-10' : 'h-12 w-12'
                } ring-1 ring-[#F9A8D4]/55 shadow-[0_4px_16px_rgba(0,0,0,0.7)] transition-all`}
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
                  onSelectPhotoTrack?.(visibleActiveTrack);
                } else {
                  onToggleSound();
                }
              }}
              aria-label={waveActive ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-[#FBCFE8] backdrop-blur-md transition-colors hover:bg-black/55 cursor-pointer"
            >
              <span
                className="flex h-[18px] items-center justify-center gap-[2.5px]"
                aria-hidden="true"
              >
                {[6, 13, 17, 11, 7].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: waveActive ? `${h}px` : '3px' }}
                    className={`w-[2.5px] rounded-full transition-all ${
                      waveActive ? 'bg-[#FF79C6]' : 'bg-[#F9A8D4]/45'
                    }`}
                  />
                ))}
              </span>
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
                      onSelectPhotoTrack?.(visibleActiveTrack);
                    } else {
                      onToggleSound();
                    }
                  }}
                  initial={{ opacity: 0, scaleX: 0.45, scaleY: 0.72, y: -8 }}
                  animate={{ opacity: 1, scaleX: 1, scaleY: 1, y: 0 }}
                  exit={{ opacity: 0, scaleX: 0.45, scaleY: 0.72, y: -8 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  aria-label={`${waveActive ? 'Tạm dừng' : 'Phát tiếp'}: ${visibleActiveTrack.title} - ${visibleActiveTrack.artist}`}
                  className="pointer-events-auto flex max-w-[min(78vw,236px)] items-center gap-2 rounded-full bg-[#050507]/95 px-2.5 py-1 text-left text-[#FBCFE8] shadow-[0_8px_22px_rgba(0,0,0,0.8),0_0_0_1px_rgba(249,168,212,0.28)] backdrop-blur-xl transition-transform active:scale-[0.97] cursor-pointer"
                >
                  <span className="flex h-3 shrink-0 items-center gap-[2px]" aria-hidden="true">
                    {[
                      { h: 10, dur: 0.68, delay: 0 },
                      { h: 11, dur: 0.82, delay: 0.14 },
                      { h: 9, dur: 0.74, delay: 0.26 },
                      { h: 10, dur: 0.88, delay: 0.1 },
                    ].map((b, i) => (
                      <span
                        key={i}
                        style={
                          waveActive
                            ? {
                                height: `${b.h}px`,
                                animationDuration: `${b.dur}s`,
                                animationDelay: `${b.delay}s`,
                              }
                            : { height: '2.5px' }
                        }
                        className={`w-[2px] rounded-full ${
                          waveActive
                            ? `eq-wave-bar ${i % 2 === 0 ? 'bg-[#FF79C6]' : 'bg-[#F9A8D4]'}`
                            : 'bg-[#F9A8D4]/40'
                        }`}
                      />
                    ))}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] font-extrabold leading-[1.15] tracking-[-0.01em] text-[#FBCFE8]">
                      {visibleActiveTrack.title}
                    </span>
                    <span className="block truncate text-[9px] font-medium leading-[1.15] text-[#F9A8D4]/75">
                      {visibleActiveTrack.artist}
                    </span>
                  </span>
                </motion.button>
              </div>
            )}
          </AnimatePresence>
        </header>

        {/* Active Alumni Page Content */}
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={`${alumni.id}-alumni-${pageIndex}`}
            custom={dir}
            variants={verticalSlideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="h-full w-full"
          >
            {/* PAGE 1: Chào mừng trở về */}
            {pageIndex === 0 && (
              <div
                style={{
                  paddingTop: hasDynamicIsland
                    ? 'max(118px, calc(env(safe-area-inset-top) + 104px))'
                    : 'max(74px, calc(env(safe-area-inset-top) + 60px))',
                  paddingBottom: 'max(78px, calc(env(safe-area-inset-bottom) + 66px))',
                }}
                className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] z-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 76% 58% at 50% 62%, rgba(20,20,20,0.88) 0%, rgba(20,20,20,0.48) 58%, rgba(20,20,20,0) 100%)',
                  }}
                />
                <PrismSparklesLayer layer="background" />

                {isFounder ? (
                  alumni.portraitUrl && failedFounderUrl !== alumni.portraitUrl ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: 18 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      className="relative z-10 mb-[clamp(14px,2.4dvh,24px)] flex max-h-[clamp(176px,25.5dvh,244px)] max-w-[85%] items-center justify-center rounded-[18px] p-[3.5px] shadow-[0_24px_60px_rgba(236,72,153,0.48),0_0_28px_rgba(34,211,238,0.34)]"
                      style={{
                        background:
                          'linear-gradient(135deg, #FDE047 0%, #FB7185 28%, #EC4899 52%, #8B5CF6 76%, #22D3EE 100%)',
                      }}
                    >
                      <div className="flex max-h-[clamp(168px,24.5dvh,236px)] max-w-full items-center justify-center overflow-hidden rounded-[14.5px] bg-[#141418]/55">
                        <img
                          src={alumni.portraitUrl}
                          alt={founderDisplayName}
                          referrerPolicy="no-referrer"
                          decoding="async"
                          onError={() => setFailedFounderUrl(alumni.portraitUrl)}
                          className="block h-auto w-auto max-h-[clamp(168px,24.5dvh,236px)] max-w-full object-contain"
                        />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: 18 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      className="relative z-10 mb-[clamp(14px,2.4dvh,24px)] h-[clamp(150px,22dvh,212px)] w-[clamp(150px,22dvh,212px)] rounded-[18px] p-[3.5px] shadow-[0_24px_60px_rgba(236,72,153,0.48),0_0_28px_rgba(34,211,238,0.34)]"
                      style={{
                        background:
                          'linear-gradient(135deg, #FDE047 0%, #FB7185 28%, #EC4899 52%, #8B5CF6 76%, #22D3EE 100%)',
                      }}
                    >
                      <MemberPortrait
                        member={{ ...alumni, name: founderDisplayName }}
                        className="h-full w-full"
                        roundedClass="rounded-[14.5px]"
                        fit="contain"
                        alt={founderDisplayName}
                      />
                    </motion.div>
                  )
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9, y: 18 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 mb-[clamp(16px,2.8dvh,28px)] h-[clamp(150px,22dvh,212px)] w-[clamp(150px,22dvh,212px)] rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
                  >
                    <MemberPortrait
                      member={{ ...alumni, name: fullName }}
                      className="h-full w-full ring-2 ring-[#F9A8D4]/55"
                      roundedClass="rounded-full"
                      alt={fullName}
                    />
                  </motion.div>
                )}

                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 flex w-full max-w-[96%] flex-col items-center"
                >
                  <span className="mb-2 text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#F9A8D4]">
                    UNICORN WRAPPED 2026
                  </span>

                  {(() => {
                    const welcomeDisplayName = isFounder ? founderDisplayName : fullName;
                    const nameSize =
                      welcomeDisplayName.length >= 25
                        ? 'clamp(17.5px, 4.7vw, 23px)'
                        : welcomeDisplayName.length >= 20
                          ? 'clamp(19.5px, 5.3vw, 26px)'
                          : welcomeDisplayName.length >= 16
                            ? 'clamp(22px, 5.9vw, 29px)'
                            : 'clamp(25px, 6.6vw, 33px)';
                    return (
                      <h1 className="font-display-wrapped flex w-full flex-col items-center text-[clamp(22px,3.4dvh,29px)] leading-[1.26] font-extrabold tracking-[-0.025em] text-[#FBCFE8] drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                        <span>Chào mừng</span>
                        <span
                          className="unicorn-brand-shimmer my-0.5 block max-w-full whitespace-nowrap px-1"
                          style={{ fontSize: nameSize }}
                        >
                          {welcomeDisplayName}
                        </span>
                        <span className="text-balance">
                          {isFounder
                            ? 'đến với thế giới nhà Unicorn'
                            : 'trở về với nhà Unicorn'}
                        </span>
                      </h1>
                    );
                  })()}
                </motion.div>
              </div>
            )}

            {/* PAGE 2: Dẫn nhập kỷ niệm */}
            {pageIndex === 1 && (
              <div
                style={{
                  paddingTop: hasDynamicIsland
                    ? 'max(118px, calc(env(safe-area-inset-top) + 104px))'
                    : 'max(74px, calc(env(safe-area-inset-top) + 60px))',
                  paddingBottom: 'max(78px, calc(env(safe-area-inset-bottom) + 66px))',
                }}
                className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 80% 52% at 50% 50%, rgba(20,20,24,0.62) 0%, rgba(20,20,24,0.26) 58%, rgba(20,20,24,0) 100%)',
                  }}
                />
                <PrismSparklesLayer layer="background" />

                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 max-w-[345px] space-y-4"
                >
                  <div className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#F9A8D4]">
                    {isFounder ? 'Tri ân người đặt nền móng' : 'Ký ức đồng hành'}
                  </div>

                  {isFounder ? (
                    <h1 className="font-display-wrapped text-[clamp(20.5px,3.2dvh,27px)] leading-[1.34] font-black tracking-[-0.025em] text-[#FBCFE8] text-balance drop-shadow-[0_2px_16px_rgba(244,114,182,0.34)]">
                      Từ tận đáy lòng, chúng em trân quý từng viên gạch đầu tiên và tất cả yêu thương mà{' '}
                      <span
                        className="text-[#FF79C6]"
                        style={{ textShadow: '0 0 18px rgba(244, 114, 182, 0.55)' }}
                      >
                        chị
                      </span>{' '}
                      đã dày công tạo dựng.
                    </h1>
                  ) : (
                    <h1 className="font-display-wrapped text-[clamp(20px,3.15dvh,27px)] leading-[1.34] font-black tracking-[-0.025em] text-[#FBCFE8] text-balance drop-shadow-[0_2px_16px_rgba(244,114,182,0.32)]">
                      Hãy cùng nhau xem lại những khoảnh khắc{' '}
                      <span
                        className="inline-block whitespace-nowrap text-[#FF79C6]"
                        style={{ textShadow: '0 0 18px rgba(244, 114, 182, 0.55)' }}
                      >
                        {fullName}
                      </span>{' '}
                      đã đồng hành cùng{' '}
                      <span className="text-[#F9A8D4]">nhà Unicorn</span> trong những năm qua.
                    </h1>
                  )}
                </motion.div>
              </div>
            )}

            {/* PAGE 3: Bộ ảnh kỷ niệm (Túi thẻ Khui Bộ Ảnh Kỷ Niệm) */}
            {pageIndex === 2 && (
              <div
                style={{
                  paddingTop: hasDynamicIsland
                    ? 'max(118px, calc(env(safe-area-inset-top) + 104px))'
                    : 'max(72px, calc(env(safe-area-inset-top) + 56px))',
                  paddingBottom: 'max(76px, calc(env(safe-area-inset-bottom) + 64px))',
                }}
                className="relative flex h-full w-full flex-col items-center justify-center px-3 overflow-hidden"
              >
                <PrismSparklesLayer layer="background" />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                >
                  {orbitParticles.map((p) => (
                    <span
                      key={p.id}
                      className="orbit-particle-float absolute rounded-full"
                      style={
                        {
                          left: `${p.x}%`,
                          top: `${p.y}%`,
                          width: `${p.size}px`,
                          height: `${p.size}px`,
                          backgroundColor: p.color,
                          boxShadow: isMobile ? 'none' : `0 0 10px ${p.color}`,
                          animationDuration: `${p.duration}s`,
                          animationDelay: `${-p.delay}s`,
                          '--orbit-dx': `${p.dx}px`,
                          '--orbit-dy': `${p.dy}px`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>

                {packPhase === 'ripping' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.3 }}
                      animate={{ opacity: [0, 1, 0], scale: [0.4, 2.2, 2.8] }}
                      transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
                      className="h-64 w-64 rounded-full blur-2xl"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(251,191,36,0.85) 35%, rgba(6,182,212,0.75) 68%, transparent 100%)',
                      }}
                    />
                    {confettiBurst.map((c) => (
                      <motion.span
                        key={c.id}
                        initial={{ x: 0, y: -60, scale: 0.4, rotate: 0, opacity: 1 }}
                        animate={{
                          x: c.tx,
                          y: c.ty,
                          scale: [0.6, 1.25, 0.2],
                          rotate: c.rot,
                          opacity: [1, 1, 0],
                        }}
                        transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute"
                        style={{
                          width: `${c.w}px`,
                          height: `${c.h}px`,
                          backgroundColor: c.color,
                          borderRadius: c.isDiamond ? '1px' : '2px',
                          transform: c.isDiamond ? 'rotate(45deg)' : undefined,
                          boxShadow: `0 0 12px ${c.color}`,
                        }}
                      />
                    ))}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {packPhase !== 'revealed' ? (
                    <motion.div
                      key="alumni-foil-pack-sealed"
                      initial={{ opacity: 0, scale: 0.92, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.86, y: 30 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="relative z-10 flex flex-col items-center"
                    >
                      <motion.div
                        animate={
                          packPhase === 'sealed'
                            ? { y: [0, -10, 0, 6, 0], rotateZ: [-0.45, 0.45, -0.45] }
                            : { y: 0, rotateZ: 0 }
                        }
                        transition={
                          packPhase === 'sealed'
                            ? {
                                y: { duration: 3.1, repeat: Infinity, ease: 'easeInOut' },
                                rotateZ: {
                                  duration: 4.2,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                },
                              }
                            : { duration: 0.18 }
                        }
                        style={{ perspective: 1200 }}
                      >
                        <motion.div
                          ref={packRef}
                          onPointerDown={handlePackPointerDown}
                          onPointerMove={handlePackPointerMove}
                          onPointerUp={handlePackPointerUp}
                          onPointerLeave={() => {
                            setGlare({ nx: 0.08, ny: 0.14, rx: 0, ry: 0 });
                            if (packPhase === 'sealed') setTearProgress(0);
                          }}
                          animate={{ rotateX: glare.rx, rotateY: glare.ry }}
                          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                          className="relative flex flex-col w-[clamp(248px,37.5dvh,314px)] h-[clamp(346px,51.5dvh,438px)] cursor-grab active:cursor-grabbing touch-pan-y drop-shadow-[0_28px_60px_rgba(0,0,0,0.72)]"
                          style={{ transformStyle: 'preserve-3d' }}
                        >
                          <PrismSparklesLayer layer="foreground" variant="card" />

                          <motion.div
                            animate={
                              packPhase === 'ripping'
                                ? { y: -72, x: 28, rotate: -13, opacity: 0 }
                                : {
                                    y: -tearProgress * 14,
                                    rotate: -tearProgress * 3.5,
                                    opacity: 1,
                                  }
                            }
                            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                            className="relative z-20 h-[28px] shrink-0 w-full overflow-hidden border-b border-slate-900/15"
                          >
                            <FoilPouchShader
                              mode="top-crimp"
                              tiltX={glare.nx}
                              tiltY={glare.ny}
                            />
                            <motion.div
                              aria-hidden="true"
                              animate={{ x: ['-100%', '220%'] }}
                              transition={{
                                duration: 2.1,
                                repeat: Infinity,
                                ease: 'easeInOut',
                                repeatDelay: 0.4,
                              }}
                              className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/80 to-transparent skew-x-[-20deg]"
                            />
                            <div
                              className="absolute bottom-0 left-0 h-[2px] bg-[#0A0A0A]/45 transition-all"
                              style={{ width: `${Math.max(12, tearProgress * 100)}%` }}
                            />
                          </motion.div>

                          <div className="relative z-10 flex-1 min-h-0 w-full overflow-hidden">
                            <FoilPouchShader
                              mode="pouch-body"
                              tiltX={glare.nx}
                              tiltY={glare.ny}
                              className="absolute inset-0"
                            />

                            <div className="absolute top-4 right-2.5 flex flex-col items-center justify-start gap-1.5 text-[#831843] z-10 pointer-events-none">
                              <UnicornMark className="h-11 w-11 ring-1 ring-[#831843]/35 shadow-sm" />
                              <div
                                className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[clamp(22px,3.5dvh,29px)] leading-none font-extrabold tracking-[-0.025em] uppercase"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                <span className="text-[#831843]">2026</span>
                                <span className="text-[#9D174D]">WRAPPED</span>
                              </div>
                            </div>

                            <div className="relative z-10 flex h-full flex-col justify-between px-5 pt-7 pb-9 text-[#831843] pointer-events-none">
                              <div
                                className="pr-14 font-condensed-wrapped text-left text-[clamp(32px,5.1dvh,43px)] text-[#831843]"
                                style={{
                                  fontWeight: 800,
                                  lineHeight: 0.98,
                                  letterSpacing: '-0.025em',
                                }}
                              >
                                <div>Bộ Ảnh</div>
                                <div>Kỷ Niệm</div>
                                <div>Unicorn</div>
                              </div>

                              <div className="flex items-end justify-between text-[#831843]">
                                <span
                                  className="font-condensed-wrapped text-[18px] leading-none uppercase tracking-[-0.025em]"
                                  style={{ fontWeight: 800 }}
                                >
                                  BỘ THẺ
                                </span>
                                <span
                                  className="font-condensed-wrapped tabular-nums text-[18px] leading-none tracking-[-0.025em]"
                                  style={{ fontWeight: 800 }}
                                >
                                  {galleryPhotos.length > 0
                                    ? `${galleryPhotos.length} ẢNH`
                                    : 'RIÊNG BIỆT'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </motion.div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerOpenPack();
                        }}
                        className="mt-4 flex flex-col items-center text-center cursor-pointer focus:outline-none"
                      >
                        <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#FBCFE8]">
                          Khui Bộ Ảnh Kỷ Niệm
                        </span>
                        <span className="mt-0.5 text-[14px] italic text-[#F9A8D4]/85">
                          *vuốt hoặc chạm để mở*
                        </span>
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="alumni-foil-pack-revealed"
                      initial={{ opacity: 0, y: 40, scale: 0.88 }}
                      animate={{
                        opacity: 1,
                        x: [0, -5, 5, -3, 2, 0],
                        y: [36, -6, 3, -1, 0],
                        scale: [0.88, 1.04, 0.99, 1],
                      }}
                      transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
                      className="relative z-10 flex w-full flex-col items-center"
                    >
                      <p className="mb-1.5 text-[13.5px] font-extrabold tracking-[-0.02em] text-[#F9A8D4]">
                        Khoảnh khắc cùng{' '}
                        <span className="text-[#FF79C6]">Nhà Unicorn</span>
                      </p>

                      <div
                        ref={memoryCardRef}
                        onPointerMove={(e) => handleTiltMove(memoryCardRef, e)}
                        onPointerLeave={() => {
                          setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
                          onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
                        }}
                        className={`perspective-1200 relative max-w-[94%] ${
                          hasDynamicIsland
                            ? 'w-[clamp(278px,41dvh,356px)] h-[clamp(334px,49dvh,448px)]'
                            : 'w-[clamp(290px,43dvh,372px)] h-[clamp(356px,52dvh,472px)]'
                        }`}
                      >
                        <PrismSparklesLayer layer="foreground" variant="card" />
                        <motion.div
                          initial={{ y: 50, rotate: -3 }}
                          animate={{
                            y: 0,
                            rotate: 0,
                            rotateY: cardTilt.ry,
                            rotateX: cardTilt.rx,
                          }}
                          transition={{
                            y: { type: 'spring', stiffness: 180, damping: 18 },
                            rotateY: { type: 'spring', stiffness: 185, damping: 20 },
                            rotateX: { type: 'spring', stiffness: 220, damping: 24 },
                          }}
                          className="relative h-full w-full shadow-[0_28px_60px_rgba(0,0,0,0.68)]"
                          style={{
                            overflow: 'hidden',
                            isolation: 'isolate',
                            WebkitMaskImage: '-webkit-radial-gradient(white, black)',
                            borderTopLeftRadius: '72px',
                            borderTopRightRadius: '14px',
                            borderBottomRightRadius: '14px',
                            borderBottomLeftRadius: '14px',
                            border: isFounder
                              ? '1.5px solid rgba(254, 240, 138, 0.72)'
                              : '1px solid rgba(255, 255, 255, 0.35)',
                            background: isFounder
                              ? 'linear-gradient(135deg, #FDE047 0%, #FB7185 24%, #EC4899 48%, #8B5CF6 74%, #06B6D4 100%)'
                              : 'linear-gradient(150deg, #FDE68A 0%, #A7F3D0 22%, #6366F1 60%, #4C1D95 100%)',
                          }}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-28 mix-blend-screen transition-opacity duration-150"
                            style={{
                              background: isFounder
                                ? `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(254,240,138,0.58) 0%, rgba(236,72,153,0.24) 34%, rgba(34,211,238,0.16) 56%, transparent 72%)`
                                : `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.48) 0%, rgba(167,243,208,0.16) 32%, transparent 62%)`,
                            }}
                          />

                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                          >
                            {cardGlitter.map((dot, idx) => (
                              <span
                                key={idx}
                                className={`glitter-twinkle absolute rounded-full ${
                                  isFounder && idx % 3 === 0
                                    ? 'bg-[#FEF08A]'
                                    : isFounder && idx % 3 === 1
                                      ? 'bg-[#67E8F9]'
                                      : 'bg-white'
                                }`}
                                style={
                                  {
                                    left: `${dot.x}%`,
                                    top: `${dot.y}%`,
                                    width: `${dot.size}px`,
                                    height: `${dot.size}px`,
                                    boxShadow:
                                      !isMobile && dot.size > 2
                                        ? '0 0 6px rgba(255,255,255,0.9)'
                                        : 'none',
                                    animationDuration: `${2.1 + (idx % 4) * 0.45}s`,
                                    animationDelay: `${-dot.delay}s`,
                                    '--glitter-low': String((dot.opacity * 0.3).toFixed(2)),
                                    '--glitter-high': String(dot.opacity.toFixed(2)),
                                  } as React.CSSProperties
                                }
                              />
                            ))}
                          </div>

                          <div
                            className={`absolute top-0 right-0 bottom-0 w-[48px] flex flex-col items-center justify-between py-3 z-20 ${
                              isFounder
                                ? 'bg-[#FFFDF5]/50 border-l border-[#FDE047]/65 text-[#701A75]'
                                : 'bg-white/35 border-l border-[#F9A8D4]/35 text-[#831843]'
                            }`}
                          >
                            <div className="flex flex-col items-center gap-1.5 shrink-0">
                              <UnicornMark className="w-9 h-9 ring-1 ring-[#831843]/35 shadow-sm" />
                              <div
                                className="font-condensed-wrapped whitespace-nowrap shrink-0 text-[15.5px] leading-none font-extrabold tracking-[-0.025em] uppercase"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                2026 WRAPPED
                              </div>
                            </div>
                            <div className="w-5 h-[1px] shrink-0 bg-[#831843]/30" />
                            <div
                              className="whitespace-nowrap shrink-0 text-[9px] font-extrabold tracking-[0.1em] uppercase opacity-85"
                              style={{ writingMode: 'vertical-rl' }}
                            >
                              KHOẢNH KHẮC
                            </div>
                            <div className="w-5 h-[1px] shrink-0 bg-[#831843]/30" />
                            <div
                              className="whitespace-nowrap shrink-0 text-[11px] font-extrabold tabular-nums"
                              style={{ writingMode: 'vertical-rl' }}
                            >
                              {galleryPhotos.length > 0
                                ? `${String(photoIdx + 1).padStart(2, '0')} / ${galleryPhotos.length}`
                                : '00 / 00'}
                            </div>
                          </div>

                          {activePhoto ? (
                            <div className="relative z-10 flex h-full flex-col justify-between pr-[56px] pl-4.5 pt-5 pb-4 text-[#FBCFE8]">
                              <div className="relative flex w-full flex-1 min-h-0 items-center justify-center">
                                <AnimatePresence mode="wait" initial={false}>
                                  <motion.div
                                    key={activePhoto.src}
                                    initial={{ opacity: 0, x: photoDir > 0 ? 18 : -18 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: photoDir > 0 ? -18 : 18 }}
                                    transition={{ duration: 0.22, ease: 'easeOut' }}
                                    className="flex h-full w-full items-center justify-center"
                                  >
                                    {isFounder ? (
                                      <div
                                        className="flex max-h-full max-w-full items-center justify-center rounded-[18px] p-[3px] shadow-[0_14px_34px_rgba(236,72,153,0.42),0_0_20px_rgba(34,211,238,0.28)]"
                                        style={{
                                          background:
                                            'linear-gradient(135deg, #FDE047 0%, #FF4DA6 36%, #22D3EE 72%, #A855F7 100%)',
                                        }}
                                      >
                                        <img
                                          src={activePhoto.src}
                                          alt={`Khoảnh khắc cùng ${fullName} số ${activePhoto.order}`}
                                          draggable={false}
                                          className="h-auto w-auto max-h-full max-w-full rounded-[15px] object-contain select-none"
                                        />
                                      </div>
                                    ) : (
                                      <img
                                        src={activePhoto.src}
                                        alt={`Khoảnh khắc cùng ${fullName} số ${activePhoto.order}`}
                                        draggable={false}
                                        className="h-auto w-auto max-h-full max-w-full rounded-2xl object-contain shadow-[0_12px_28px_rgba(15,23,42,0.38)] select-none"
                                      />
                                    )}
                                  </motion.div>
                                </AnimatePresence>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    goPrevPhoto();
                                  }}
                                  aria-label="Ảnh trước"
                                  className="absolute inset-y-0 left-0 z-20 w-1/3 cursor-pointer focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    goNextPhoto();
                                  }}
                                  aria-label="Ảnh tiếp theo"
                                  className="absolute inset-y-0 right-0 z-20 w-2/3 cursor-pointer focus:outline-none"
                                />
                              </div>

                              <div className="pt-2.5">
                                <div
                                  className={`mb-1 inline-flex items-center rounded-md px-2.5 py-1 text-[11.5px] leading-none font-black tabular-nums ring-1 ${
                                    isFounder
                                      ? 'bg-[#2E1065]/70 text-[#FEF08A] ring-[#FDE047]/45'
                                      : 'bg-[#0F172A]/45 text-[#F9A8D4] ring-[#F9A8D4]/30'
                                  }`}
                                >
                                  ẢNH {String(photoIdx + 1).padStart(2, '0')} /{' '}
                                  {galleryPhotos.length}
                                </div>
                                <h3
                                  className={`font-condensed-wrapped font-extrabold leading-[1.15] drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${
                                    isFounder ? 'text-white' : 'text-[#FBCFE8]'
                                  }`}
                                  style={{ fontSize: 'clamp(1.3rem, 5.2vw, 1.72rem)' }}
                                >
                                  Ký ức Nhà{' '}
                                  <span
                                    className={isFounder ? 'text-[#FEF08A]' : 'text-[#FF79C6]'}
                                    style={{
                                      textShadow: isFounder
                                        ? '0 2px 14px rgba(253, 224, 71, 0.55), 0 2px 8px rgba(0, 0, 0, 0.45)'
                                        : '0 2px 14px rgba(244, 114, 182, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)',
                                    }}
                                  >
                                    Unicorn
                                  </span>
                                </h3>
                                <p
                                  className={`mt-0.5 text-[12px] leading-[1.35] font-semibold ${
                                    isFounder ? 'text-white/95' : 'text-[#F9A8D4]'
                                  }`}
                                >
                                  Cùng {isFounder ? founderDisplayName : fullName} · Chạm ảnh để xem tiếp
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="relative z-10 flex h-full flex-col items-center justify-center pr-[56px] pl-5 py-6 text-center text-[#FBCFE8]">
                              <div className="mb-4 h-24 w-24 rounded-full ring-2 ring-[#F9A8D4] shadow-[0_12px_28px_rgba(15,23,42,0.45)] overflow-hidden">
                                <MemberPortrait
                                  member={{ ...alumni, name: fullName }}
                                  className="h-full w-full"
                                  roundedClass="rounded-full"
                                  alt={fullName}
                                />
                              </div>
                              <div className="mb-2 inline-flex items-center rounded-md bg-[#0F172A]/45 px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.06em] text-[#F9A8D4] ring-1 ring-[#F9A8D4]/30">
                                Bộ ảnh kỷ niệm riêng
                              </div>
                              <h3 className="font-display-wrapped text-[19px] leading-[1.24] font-extrabold text-[#FBCFE8] drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
                                Ký ức riêng của {fullName}
                              </h3>
                              <p className="mt-2 max-w-[230px] text-[12.5px] leading-[1.48] font-medium text-[#F9A8D4]/90">
                                Bộ ảnh kỷ niệm riêng đang được Admin cập nhật cho hồ sơ của bạn.
                              </p>
                            </div>
                          )}
                        </motion.div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        className="mt-2.5 flex items-center gap-2.5"
                      >
                        {galleryPhotos.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={goPrevPhoto}
                              aria-label="Xem ảnh trước"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/14 text-[#FBCFE8] hover:bg-white/25 active:scale-95 transition-all cursor-pointer"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <span className="min-w-[68px] text-center text-[12px] font-bold tabular-nums text-[#FBCFE8]">
                              {photoIdx + 1} / {galleryPhotos.length}
                            </span>
                            <button
                              type="button"
                              onClick={goNextPhoto}
                              aria-label="Xem ảnh tiếp theo"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/14 text-[#FBCFE8] hover:bg-white/25 active:scale-95 transition-all cursor-pointer"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleResetPack}
                          className="ml-1 px-2.5 py-1 text-[12px] font-semibold text-[#F9A8D4]/85 hover:text-[#FBCFE8] transition-colors cursor-pointer"
                        >
                          Khui lại
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* PAGE 4: Thời gian đồng hành + lời tri ân poster */}
            {pageIndex === 3 && (
              <div
                style={{
                  paddingTop: hasDynamicIsland
                    ? 'max(118px, calc(env(safe-area-inset-top) + 104px))'
                    : 'max(74px, calc(env(safe-area-inset-top) + 60px))',
                  paddingBottom: 'max(80px, calc(env(safe-area-inset-bottom) + 66px))',
                }}
                className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[78%] z-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 84% 66% at 50% 56%, rgba(20,20,20,0.86) 0%, rgba(20,20,20,0.46) 62%, rgba(20,20,20,0) 100%)',
                  }}
                />
                <PrismSparklesLayer layer="background" />

                <div className="relative z-10 flex w-full max-w-[346px] flex-col items-center">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45 }}
                    className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#F9A8D4]"
                  >
                    Thời gian đồng hành
                  </motion.div>

                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-3 flex flex-col items-center justify-center"
                  >
                    <span
                      className="font-display-wrapped bg-gradient-to-b from-[#FCE7F3] via-[#FBCFE8] to-[#FF79C6] bg-clip-text tabular-nums text-[clamp(46px,8.2dvh,72px)] leading-[1.04] font-extrabold tracking-[-0.04em] text-transparent select-none"
                      style={{
                        filter: 'drop-shadow(0 0 28px rgba(244, 114, 182, 0.52))',
                      }}
                    >
                      {formatAlumniNumber(minutesCount)}
                    </span>
                    <span
                      className="mt-1.5 font-display-wrapped text-[clamp(24px,3.6dvh,32px)] font-extrabold text-[#FF79C6]"
                      style={{
                        textShadow: '0 0 20px rgba(244, 114, 182, 0.45)',
                      }}
                    >
                      phút
                    </span>
                  </motion.div>

                  {/* Poster Tribute Section */}
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.25 }}
                    className="mt-8 w-full border-t border-[#FF79C6]/30 pt-6 text-center"
                  >
                    <div className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-[#F9A8D4]">
                      Trân trọng
                    </div>

                    <p className="mt-2 font-display-wrapped text-[clamp(16px,2.45dvh,20px)] leading-[1.35] font-extrabold text-[#FBCFE8] text-balance">
                      {isFounder
                        ? `${formattedMinutes} phút đồng hành cùng dự án`
                        : `${formattedMinutes} phút đồng hành cùng nhà Unicorn`}
                    </p>

                    <p className="mt-2.5 text-[clamp(12.5px,1.8dvh,13.5px)] font-medium leading-[1.52] text-[#F9A8D4] text-balance">
                      {isFounder
                        ? 'Trân trọng cảm ơn chị vì đã gửi gắm cả tâm huyết và yêu thương, trở thành điểm tựa vững vàng trong từng khoảnh khắc tuyệt vời của dự án.'
                        : 'Cảm ơn vì luôn là một mảnh ghép rất đáng trân quý với mỗi khoảnh khắc tuyệt vời của nhà Unicorn.'}
                    </p>
                  </motion.div>
                </div>
              </div>
            )}

            {/* PAGE 5: Thẻ Tên Vinh Danh 3D */}
            {pageIndex === 4 && (
              <div
                style={{
                  paddingTop: hasDynamicIsland
                    ? 'max(106px, calc(env(safe-area-inset-top) + 92px))'
                    : 'max(70px, calc(env(safe-area-inset-top) + 56px))',
                  paddingBottom: isFounder
                    ? 'max(54px, calc(env(safe-area-inset-bottom) + 46px))'
                    : 'max(64px, calc(env(safe-area-inset-bottom) + 52px))',
                }}
                className="relative flex h-full w-full flex-col items-center justify-center px-3 overflow-hidden"
              >
                <PrismSparklesLayer layer="background" />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                >
                  {orbitParticles.map((p) => (
                    <span
                      key={p.id}
                      className="orbit-particle-float absolute rounded-full"
                      style={
                        {
                          left: `${p.x}%`,
                          top: `${p.y}%`,
                          width: `${p.size}px`,
                          height: `${p.size}px`,
                          backgroundColor: p.color,
                          boxShadow: isMobile ? 'none' : `0 0 10px ${p.color}`,
                          animationDuration: `${p.duration}s`,
                          animationDelay: `${-p.delay}s`,
                          '--orbit-dx': `${p.dx}px`,
                          '--orbit-dy': `${p.dy}px`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 flex w-full flex-col items-center"
                >
                  <p className="mb-1.5 text-[13.5px] font-extrabold tracking-[-0.02em] text-[#F9A8D4]">
                    Thẻ Tên Vinh Danh 2026
                  </p>

                  {/* 3D Asymmetric Holographic Card + Rainbow-Rimmed 4-Point Prism Stars */}
                  <div
                    ref={honorCardRef}
                    onPointerMove={(e) => handleTiltMove(honorCardRef, e)}
                    onPointerLeave={() => {
                      setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
                      onShaderInteraction?.({ nx: 0, ny: 0, impulse: 0 });
                    }}
                    className={`perspective-1200 relative max-w-[94%] ${
                      isFounder
                        ? 'w-[clamp(284px,40.5dvh,360px)] h-[clamp(242px,35.5dvh,324px)]'
                        : 'w-[clamp(292px,43dvh,368px)] h-[clamp(392px,57.5dvh,516px)]'
                    }`}
                  >
                    <PrismSparklesLayer layer="foreground" variant="card" />
                    <motion.div
                      animate={{
                        rotateY: cardTilt.ry,
                        rotateX: cardTilt.rx,
                      }}
                      transition={{
                        rotateY: { type: 'spring', stiffness: 185, damping: 20 },
                        rotateX: { type: 'spring', stiffness: 220, damping: 24 },
                      }}
                      className="relative h-full w-full shadow-[0_28px_60px_rgba(0,0,0,0.68)]"
                      style={{
                        overflow: 'hidden',
                        isolation: 'isolate',
                        WebkitMaskImage: '-webkit-radial-gradient(white, black)',
                        borderTopLeftRadius: '72px',
                        borderTopRightRadius: '14px',
                        borderBottomRightRadius: '14px',
                        borderBottomLeftRadius: '14px',
                        border: isFounder
                          ? '1.5px solid rgba(254, 240, 138, 0.72)'
                          : '1px solid rgba(255, 255, 255, 0.35)',
                        background: isFounder
                          ? 'linear-gradient(135deg, #FDE047 0%, #FB7185 24%, #EC4899 48%, #8B5CF6 74%, #06B6D4 100%)'
                          : 'linear-gradient(150deg, #FDE68A 0%, #A7F3D0 22%, #6366F1 60%, #4C1D95 100%)',
                      }}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-28 mix-blend-screen transition-opacity duration-150"
                        style={{
                          background: isFounder
                            ? `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(254,240,138,0.58) 0%, rgba(236,72,153,0.24) 34%, rgba(34,211,238,0.16) 56%, transparent 72%)`
                            : `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.48) 0%, rgba(167,243,208,0.16) 32%, transparent 62%)`,
                        }}
                      />

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                      >
                        {cardGlitter.map((dot, idx) => (
                          <span
                            key={idx}
                            className={`glitter-twinkle absolute rounded-full ${
                              isFounder && idx % 3 === 0
                                ? 'bg-[#FEF08A]'
                                : isFounder && idx % 3 === 1
                                  ? 'bg-[#67E8F9]'
                                  : 'bg-white'
                            }`}
                            style={
                              {
                                left: `${dot.x}%`,
                                top: `${dot.y}%`,
                                width: `${dot.size}px`,
                                height: `${dot.size}px`,
                                boxShadow:
                                  !isMobile && dot.size > 2
                                    ? '0 0 6px rgba(255,255,255,0.9)'
                                    : 'none',
                                animationDuration: `${2.1 + (idx % 4) * 0.45}s`,
                                animationDelay: `${-dot.delay}s`,
                                '--glitter-low': String((dot.opacity * 0.3).toFixed(2)),
                                '--glitter-high': String(dot.opacity.toFixed(2)),
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </div>

                      {/* Right Vertical Strip (No Rank #1-50) */}
                      <div
                        className={`absolute top-0 right-0 bottom-0 w-[48px] flex flex-col items-center justify-between ${
                          isFounder
                            ? 'py-2.5 bg-[#FFFDF5]/52 border-l border-[#FDE047]/70 text-[#701A75]'
                            : 'py-3 bg-white/35 border-l border-[#F9A8D4]/35 text-[#831843]'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <UnicornMark
                            className={`${
                              isFounder ? 'w-8 h-8 ring-1 ring-[#701A75]/40' : 'w-9 h-9 ring-1 ring-[#831843]/35'
                            } shadow-sm`}
                          />
                          <div
                            className={`font-condensed-wrapped whitespace-nowrap shrink-0 leading-none font-extrabold tracking-[-0.025em] uppercase ${
                              isFounder ? 'text-[13.5px]' : 'text-[15.5px]'
                            }`}
                            style={{ writingMode: 'vertical-rl' }}
                          >
                            2026 WRAPPED
                          </div>
                        </div>
                        <div className="w-5 h-[1px] shrink-0 bg-[#831843]/30" />
                        <div
                          className={`whitespace-nowrap shrink-0 font-extrabold tracking-[0.1em] uppercase opacity-85 ${
                            isFounder ? 'text-[8.5px]' : 'text-[9.5px]'
                          }`}
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          VINH DANH
                        </div>
                        <div className="w-5 h-[1px] shrink-0 bg-[#831843]/30" />
                        <div
                          className={`whitespace-nowrap shrink-0 font-extrabold uppercase tracking-wider ${
                            isFounder ? 'text-[9.5px]' : 'text-[10.5px]'
                          }`}
                          style={{ writingMode: 'vertical-rl' }}
                        >
                          UNICORN
                        </div>
                      </div>

                      {/* Centered Honor Card Body: Portrait + Name + Card Title + Days Together */}
                      <div
                        className={`relative z-10 flex h-full flex-col items-center justify-between pr-[52px] pl-3.5 text-center text-[#FBCFE8] ${
                          isFounder ? 'pt-3.5 pb-3.5' : 'pt-4 pb-3.5'
                        }`}
                      >
                        {isFounder ? (
                          alumni.portraitUrl && failedFounderUrl !== alumni.portraitUrl ? (
                            <div
                              className="relative flex max-h-[clamp(76px,11.2dvh,106px)] max-w-[198px] items-center justify-center rounded-[14px] p-[3px] shadow-[0_12px_30px_rgba(236,72,153,0.5),0_0_20px_rgba(34,211,238,0.34)]"
                              style={{
                                background:
                                  'linear-gradient(135deg, #FDE047 0%, #FB7185 28%, #EC4899 52%, #8B5CF6 76%, #22D3EE 100%)',
                              }}
                            >
                              <div className="flex max-h-[clamp(70px,10.5dvh,100px)] max-w-[192px] items-center justify-center overflow-hidden rounded-[11px] bg-[#141418]/55">
                                <img
                                  src={alumni.portraitUrl}
                                  alt={founderDisplayName}
                                  referrerPolicy="no-referrer"
                                  decoding="async"
                                  onError={() => setFailedFounderUrl(alumni.portraitUrl)}
                                  className="block h-auto w-auto max-h-[clamp(70px,10.5dvh,100px)] max-w-[192px] object-contain"
                                />
                              </div>
                            </div>
                          ) : (
                            <div
                              className="relative h-[clamp(66px,9.6dvh,92px)] w-[clamp(66px,9.6dvh,92px)] rounded-[14px] p-[3px] shadow-[0_14px_34px_rgba(236,72,153,0.48),0_0_20px_rgba(34,211,238,0.32)]"
                              style={{
                                background:
                                  'linear-gradient(135deg, #FDE047 0%, #FB7185 28%, #EC4899 52%, #8B5CF6 76%, #22D3EE 100%)',
                              }}
                            >
                              <MemberPortrait
                                member={{ ...alumni, name: founderDisplayName }}
                                className="h-full w-full"
                                roundedClass="rounded-[11px]"
                                fit="contain"
                                alt={founderDisplayName}
                              />
                            </div>
                          )
                        ) : (
                          <div className="relative h-[clamp(72px,10.5dvh,108px)] w-[clamp(72px,10.5dvh,108px)] rounded-full p-[3px] bg-gradient-to-br from-[#FFE4F3] via-[#F9A8D4] to-[#FF79C6] shadow-[0_14px_34px_rgba(15,23,42,0.38)]">
                            <MemberPortrait
                              member={alumni}
                              className="h-full w-full"
                              roundedClass="rounded-full"
                              alt={alumni.name}
                            />
                          </div>
                        )}

                        <div className="w-full space-y-1.5">
                          <div
                            className={`inline-flex items-center rounded-md px-2.5 py-1 text-[10px] leading-none font-extrabold uppercase tracking-[0.08em] ring-1 ${
                              isFounder
                                ? 'bg-[#2E1065]/74 text-[#FEF08A] ring-[#FDE047]/65'
                                : 'bg-[#0F172A]/45 text-[#F9A8D4] ring-[#F9A8D4]/30'
                            }`}
                          >
                            {isFounder ? 'Khách mời đặc biệt' : 'Vinh danh nhà Unicorn'}
                          </div>

                          {(() => {
                            const cardDisplayName = isFounder
                              ? founderDisplayName
                              : alumni.name;
                            const cardNameSize =
                              cardDisplayName.length >= 22
                                ? 'clamp(0.95rem, 3.85vw, 1.26rem)'
                                : cardDisplayName.length >= 18
                                  ? 'clamp(1.06rem, 4.2vw, 1.4rem)'
                                  : cardDisplayName.length >= 14
                                    ? 'clamp(1.16rem, 4.6vw, 1.54rem)'
                                    : 'clamp(1.28rem, 5vw, 1.66rem)';
                            return (
                              <h3
                                className={`font-condensed-wrapped whitespace-nowrap font-extrabold leading-[1.15] ${
                                  isFounder
                                    ? 'text-white drop-shadow-[0_2px_12px_rgba(88,28,135,0.75)]'
                                    : 'text-[#FCE7F3] drop-shadow-[0_2px_12px_rgba(244,114,182,0.45)]'
                                }`}
                                style={{ fontSize: cardNameSize }}
                              >
                                {cardDisplayName}
                              </h3>
                            );
                          })()}

                          <div
                            className={`mx-auto w-full rounded-xl border backdrop-blur-md ${
                              isFounder
                                ? 'border-[#FDE047]/65 bg-[#2E1065]/72 px-2 py-1.5'
                                : 'border-[#F9A8D4]/50 bg-[#0F172A]/58 px-2.5 py-1.5'
                            }`}
                          >
                            <div
                              className={`font-display-wrapped font-extrabold leading-[1.25] text-balance ${
                                isFounder
                                  ? 'text-[clamp(11px,1.6dvh,13.5px)] text-[#FEF08A]'
                                  : 'text-[clamp(13px,1.95dvh,16px)] text-[#FF9ED8]'
                              }`}
                            >
                              {alumni.cardTitle}
                            </div>
                          </div>

                          {!isFounder && (
                            <p className="mx-auto max-w-full pt-0.5 text-[clamp(9.4px,1.35dvh,11.4px)] leading-[1.35] font-medium text-[#FCE7F3]/95 text-balance drop-shadow-[0_1px_4px_rgba(15,23,42,0.55)]">
                              {getAlumniHonorGratitude(alumni)}
                            </p>
                          )}
                        </div>

                        <div
                          className={`w-full border-t pt-2 ${
                            isFounder ? 'border-[#FEF08A]/55' : 'border-[#F9A8D4]/45'
                          }`}
                        >
                          <div
                            className={`text-[9.5px] font-bold uppercase tracking-[0.08em] ${
                              isFounder ? 'text-[#FEF08A]' : 'text-[#F9A8D4]'
                            }`}
                          >
                            Thời gian đồng hành
                          </div>
                          <div
                            className={`mt-0.5 font-condensed-wrapped tabular-nums leading-none font-extrabold ${
                              isFounder ? 'text-[21px] text-white' : 'text-[22px] text-[#FBCFE8]'
                            }`}
                          >
                            {formattedMinutes} phút
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </div>

                  {/* Full Founder Gratitude Card Below 3D Honor Card */}
                  {isFounder && (
                    <div className="mt-2 w-[clamp(284px,42dvh,356px)] max-w-[94%] rounded-2xl border border-[#F9A8D4]/38 bg-[#0F172A]/72 px-3 py-2 text-center shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-md">
                      <p className="text-[clamp(10.5px,1.48dvh,12px)] leading-[1.4] font-medium text-[#FCE7F3]">
                        Trân trọng cảm ơn Chị Lê Thanh Phương Hà - người đã đặt nền móng vững chắc và lặng lẽ sưởi ấm từng khoảnh khắc của dự án suốt những năm qua. Chúng em luôn biết ơn những giá trị tử tế mà chị đã kiến tạo, để mỗi thế hệ Unicorn đi qua đều mang theo một phần ký ức thật đẹp về chị.
                      </p>
                    </div>
                  )}

                  {/* Direct Save + Share Action Buttons on Page 5 */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => e.stopPropagation()}
                    className={`${isFounder ? 'mt-2' : 'mt-2.5'} flex items-center justify-center gap-2.5`}
                  >
                    <button
                      type="button"
                      onClick={(e) => void handleSaveCurrentPage(e)}
                      disabled={downloadState === 'saving'}
                      style={{
                        background: 'rgba(15, 15, 20, 0.88)',
                        border: '1px solid rgba(249, 168, 212, 0.52)',
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold text-[#FBCFE8] shadow-[0_8px_24px_rgba(244,114,182,0.22)] backdrop-blur-md transition-transform hover:bg-black/92 active:scale-[0.97] cursor-pointer disabled:opacity-60"
                    >
                      {downloadState === 'saved' ? (
                        <>
                          <Check className="h-4 w-4 stroke-[2.6] text-[#FF79C6]" />
                          <span className="text-[#FF79C6]">Đã lưu</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4 stroke-[2.3]" />
                          <span>
                            {downloadState === 'saving' ? 'Đang tạo...' : 'Lưu ảnh'}
                          </span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShareInitialPayload(null);
                        setIsShareOpen(true);
                      }}
                      style={{
                        background: 'rgba(15, 15, 20, 0.88)',
                        border: '1px solid rgba(249, 168, 212, 0.36)',
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold text-[#FBCFE8] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-transform hover:bg-black/92 active:scale-[0.97] cursor-pointer"
                    >
                      <Share2 className="h-4 w-4 stroke-[2.3]" />
                      <span>Chia sẻ</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom Navigation Bar across all 5 Alumni Pages */}
        <div
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          style={{
            bottom: 'max(14px, calc(env(safe-area-inset-bottom) + 10px))',
          }}
          className="absolute right-0 left-0 z-30 flex items-center justify-between px-4 pointer-events-none"
        >
          {pageIndex < 4 ? (
            <button
              type="button"
              onClick={(e) => void handleSaveCurrentPage(e)}
              disabled={downloadState === 'saving'}
              style={{
                background: 'rgba(15, 15, 20, 0.86)',
                border: '1px solid rgba(249, 168, 212, 0.36)',
              }}
              className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-extrabold text-[#FBCFE8] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all hover:bg-[rgba(15,15,20,0.94)] active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {downloadState === 'saved' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#FF79C6]" />
                  <span className="text-[#FF79C6]">Đã lưu</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {downloadState === 'saving' ? 'Đang tạo...' : 'Lưu ảnh'}
                  </span>
                </>
              )}
            </button>
          ) : (
            <div className="w-[82px]" />
          )}

          <div className="pointer-events-auto flex items-center justify-center gap-3.5">
            {pageIndex > 0 && (
              <motion.button
                type="button"
                onClick={goPrev}
                animate={{ y: [0, 3, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="flex flex-col items-center gap-0.5 px-1.5 py-0.5 text-[#F9A8D4] hover:text-[#FBCFE8] cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt xuống
                </span>
              </motion.button>
            )}

            {pageIndex < ALUMNI_SLIDE_VARIANTS.length - 1 && (
              <motion.button
                type="button"
                onClick={goNext}
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="flex flex-col items-center gap-0.5 px-1.5 py-0.5 text-[#FBCFE8] hover:text-[#FCE7F3] cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5 stroke-[2.4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                <span className="text-[10.5px] font-bold tracking-[-0.01em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                  Vuốt lên
                </span>
              </motion.button>
            )}
          </div>

          {pageIndex < 4 ? (
            <button
              type="button"
              onClick={() => {
                setShareInitialPayload(null);
                setIsShareOpen(true);
              }}
              style={{
                background: 'rgba(15, 15, 20, 0.86)',
                border: '1px solid rgba(249, 168, 212, 0.36)',
              }}
              className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-extrabold text-[#FBCFE8] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all hover:bg-[rgba(15,15,20,0.94)] active:scale-95 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Chia sẻ</span>
            </button>
          ) : (
            <div className="w-[82px]" />
          )}
        </div>

        <SpotifyToast message={toastMessage} />

        <ShareSlideModal
          isOpen={isShareOpen}
          onClose={() => {
            setIsShareOpen(false);
            setShareInitialPayload(null);
          }}
          alumni={alumni}
          slideIndex={pageIndex}
          slideLabel={ALUMNI_SLIDE_LABELS[pageIndex]}
          totalSlides={5}
          exportOptions={{ alumniPhotoIndex: photoIdx }}
          initialPayload={shareInitialPayload}
        />
      </div>
    </div>
  );
};
