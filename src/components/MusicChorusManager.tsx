import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Music,
  Play,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_THEME_TRACK,
  TrackStartMap,
  WrappedMusicTrack,
  formatSecondsToMmSs,
  getDefaultTrackStartSeconds,
  parseMmSsOrSeconds,
  sanitizeTrackStartSeconds,
} from '../data/projectTracks';

interface PreviewYTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  cueVideoById?: (opts: { videoId: string; startSeconds?: number }) => void;
  loadVideoById?: (opts: { videoId: string; startSeconds?: number }) => void;
  destroy: () => void;
}

interface MusicChorusEditorProps {
  selectedTrack: WrappedMusicTrack;
  founderSlideLabel?: string;
  draftStarts: TrackStartMap;
  isDirty: boolean;
  cloudBusy: boolean;
  statusMsg: string;
  statusTone: 'ok' | 'warn';
  onUpdateTrackStart: (videoId: string, nextSeconds: number) => void;
  onResetTrackDefault: (videoId: string) => void;
  onSaveAllMusic: () => void;
}

export const MusicChorusEditor: React.FC<MusicChorusEditorProps> = ({
  selectedTrack,
  founderSlideLabel,
  draftStarts,
  isDirty,
  cloudBusy,
  statusMsg,
  statusTone,
  onUpdateTrackStart,
  onResetTrackDefault,
  onSaveAllMusic,
}) => {
  const defaultSec = getDefaultTrackStartSeconds(selectedTrack.videoId);
  const currentChorusSec =
    typeof draftStarts[selectedTrack.videoId] === 'number'
      ? sanitizeTrackStartSeconds(draftStarts[selectedTrack.videoId])
      : defaultSec;

  const [timeInput, setTimeInput] = useState<string>(
    formatSecondsToMmSs(currentChorusSec)
  );
  const [livePlayheadSec, setLivePlayheadSec] = useState<number>(currentChorusSec);
  const [ytReady, setYtReady] = useState(false);
  const [capturedFlash, setCapturedFlash] = useState(false);

  const ytPlayerRef = useRef<PreviewYTPlayer | null>(null);
  const loadedVideoIdRef = useRef<string>('');
  const initialVideoIdRef = useRef<string>(selectedTrack.videoId);
  const initialStartRef = useRef<number>(currentChorusSec);

  useEffect(() => {
    setTimeInput(formatSecondsToMmSs(currentChorusSec));
  }, [currentChorusSec, selectedTrack.videoId]);

  const initialEmbedSrc = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      controls: '1',
      rel: '0',
      modestbranding: '1',
      start: String(initialStartRef.current),
    });
    if (origin) params.set('origin', origin);
    return `https://www.youtube.com/embed/${initialVideoIdRef.current}?${params.toString()}`;
  }, []);

  // Initialize YouTube Preview Player for this tab and clean up on tab leave
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let pollTimer: number | null = null;

    const attachPlayer = () => {
      if (cancelled || !window.YT?.Player || ytPlayerRef.current) return;
      const el = document.getElementById('admin-yt-chorus-preview');
      if (!el) return;
      try {
        loadedVideoIdRef.current = initialVideoIdRef.current;
        ytPlayerRef.current = new window.YT.Player('admin-yt-chorus-preview', {
          events: {
            onReady: () => {
              if (cancelled) return;
              setYtReady(true);
            },
          },
        }) as unknown as PreviewYTPlayer;
      } catch {
        // Ignore initialization errors if iframe hasn't finished mounting
      }
    };

    if (window.YT?.Player) {
      attachPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        attachPlayer();
      };
      if (!document.querySelector('script[data-yt-iframe-api="true"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        tag.dataset.ytIframeApi = 'true';
        document.head.appendChild(tag);
      }
    }

    pollTimer = window.setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      try {
        const t = player.getCurrentTime();
        if (Number.isFinite(t)) {
          setLivePlayheadSec(Math.max(0, Math.floor(t)));
        }
      } catch {
        // Ignore transient YT API read error
      }
    }, 250);

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore cleanup error
      }
      ytPlayerRef.current = null;
      setYtReady(false);
    };
  }, []);

  // Switch cued track cleanly when user picks another song in the left list
  useEffect(() => {
    if (!ytReady || !ytPlayerRef.current) return;
    if (loadedVideoIdRef.current === selectedTrack.videoId) return;
    loadedVideoIdRef.current = selectedTrack.videoId;
    setLivePlayheadSec(currentChorusSec);
    try {
      if (typeof ytPlayerRef.current.cueVideoById === 'function') {
        ytPlayerRef.current.cueVideoById({
          videoId: selectedTrack.videoId,
          startSeconds: currentChorusSec,
        });
      }
    } catch {
      // Ignore cue errors
    }
  }, [currentChorusSec, selectedTrack.videoId, ytReady]);

  const handleAuditionChorus = () => {
    const player = ytPlayerRef.current;
    if (!player) return;
    try {
      if (loadedVideoIdRef.current !== selectedTrack.videoId && player.loadVideoById) {
        loadedVideoIdRef.current = selectedTrack.videoId;
        player.loadVideoById({
          videoId: selectedTrack.videoId,
          startSeconds: currentChorusSec,
        });
      } else {
        player.seekTo(currentChorusSec, true);
      }
      player.playVideo();
    } catch {
      // Ignore YT API transient error
    }
  };

  const handleCaptureCurrentSecond = () => {
    let sec = livePlayheadSec;
    const player = ytPlayerRef.current;
    if (player && typeof player.getCurrentTime === 'function') {
      try {
        const raw = player.getCurrentTime();
        if (Number.isFinite(raw)) {
          sec = sanitizeTrackStartSeconds(Math.floor(raw));
        }
      } catch {
        // Fallback to last polled playhead
      }
    }
    onUpdateTrackStart(selectedTrack.videoId, sec);
    setTimeInput(formatSecondsToMmSs(sec));
    setCapturedFlash(true);
    window.setTimeout(() => setCapturedFlash(false), 1400);
  };

  const commitManualInput = () => {
    const parsed = parseMmSsOrSeconds(timeInput);
    if (parsed === null) {
      setTimeInput(formatSecondsToMmSs(currentChorusSec));
      return;
    }
    onUpdateTrackStart(selectedTrack.videoId, parsed);
    setTimeInput(formatSecondsToMmSs(parsed));
  };

  const isThemeTrack = selectedTrack.videoId === DEFAULT_THEME_TRACK.videoId;
  const isModifiedFromDefault = currentChorusSec !== defaultSec;

  return (
    <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#F9A8D4]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F9A8D4] border border-[#F9A8D4]/30">
              <Music className="h-3 w-3" />
              <span>
                {founderSlideLabel
                  ? `Nhạc riêng Chị Phương Hà · ${founderSlideLabel}`
                  : isThemeTrack
                    ? 'Nhạc nền mặc định'
                    : 'Nhạc dự án & Bộ ảnh Cựu TV'}
              </span>
            </span>
            {isModifiedFromDefault && (
              <span className="rounded-md bg-[#D9F99D]/15 px-2 py-0.5 text-[11px] font-bold text-[#D9F99D]">
                Đã tùy chỉnh ({formatSecondsToMmSs(currentChorusSec)})
              </span>
            )}
          </div>
          <h2 className="mt-1.5 font-display-wrapped text-[22px] font-extrabold text-white truncate">
            {selectedTrack.title}
          </h2>
          <p className="text-[12.5px] text-white/65">
            {selectedTrack.artist} · YouTube ID: {selectedTrack.videoId}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isModifiedFromDefault && (
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => onResetTrackDefault(selectedTrack.videoId)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Về mặc định ({formatSecondsToMmSs(defaultSec)})</span>
            </button>
          )}

          <button
            type="button"
            disabled={cloudBusy}
            onClick={onSaveAllMusic}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F9A8D4] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FBCFE8] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>
              {cloudBusy
                ? 'Đang lưu...'
                : isDirty
                  ? 'Lưu & Đồng bộ điệp khúc*'
                  : 'Lưu & Đồng bộ điệp khúc'}
            </span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-[13px] font-semibold ${
            statusTone === 'warn'
              ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FDE68A]'
              : 'border-[#D9F99D]/35 bg-[#D9F99D]/10 text-[#D9F99D]'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {/* Embedded YouTube Preview Player */}
      <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14.5px] font-extrabold text-white">
              Nghe thử &amp; tua đến đoạn điệp khúc
            </h3>
            <p className="text-[12px] text-white/60">
              Bấm Play trên video bên dưới, tua đến đúng giây bắt đầu điệp khúc rồi nhấn{' '}
              <strong className="text-[#F9A8D4]">Chọn giây đang phát làm điệp khúc</strong>.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-black/55 px-3 py-1.5 text-[12px] font-bold tabular-nums text-white/85">
            <Clock className="h-3.5 w-3.5 text-[#F9A8D4]" />
            <span>Đang phát: {formatSecondsToMmSs(livePlayheadSec)} ({livePlayheadSec}s)</span>
          </div>
        </div>

        <div className="mx-auto aspect-video w-full max-w-[560px] overflow-hidden rounded-xl border border-white/15 bg-black shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
          <iframe
            id="admin-yt-chorus-preview"
            title={`Nghe thử ${selectedTrack.title}`}
            src={initialEmbedSrc}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleCaptureCurrentSecond}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F9A8D4] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FBCFE8] active:scale-[0.98] transition-all cursor-pointer"
          >
            {capturedFlash ? (
              <>
                <Check className="h-4 w-4 stroke-[2.6]" />
                <span>Đã đặt điệp khúc tại {formatSecondsToMmSs(currentChorusSec)}!</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>
                  Chọn giây đang phát ({formatSecondsToMmSs(livePlayheadSec)}) làm điệp khúc
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAuditionChorus}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#F9A8D4]/45 bg-[#F9A8D4]/12 px-4 text-[12.5px] font-extrabold text-[#FBCFE8] hover:bg-[#F9A8D4]/22 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Nghe thử từ điệp khúc ({formatSecondsToMmSs(currentChorusSec)})</span>
          </button>
        </div>
      </div>

      {/* Fine-Tune Controls */}
      <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14.5px] font-extrabold text-white">
              Điều chỉnh chính xác thời điểm bắt đầu (điệp khúc)
            </h3>
            <p className="text-[12px] text-white/60">
              Nhập theo định dạng <code className="text-[#F9A8D4]">phút:giây</code> (VD: 01:42) hoặc tổng số giây (VD: 102).
            </p>
          </div>
          <div className="text-[12px] font-semibold text-white/55">
            Mặc định ban đầu: {formatSecondsToMmSs(defaultSec)} ({defaultSec}s)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              onBlur={commitManualInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitManualInput();
                }
              }}
              aria-label="Thời điểm bắt đầu điệp khúc (mm:ss hoặc giây)"
              className="h-10 w-32 rounded-lg border border-white/15 bg-white/8 px-3 text-center font-mono text-[14px] font-extrabold text-[#FBCFE8] focus:border-[#F9A8D4] focus:outline-none"
            />
            <span className="text-[12.5px] font-bold tabular-nums text-white/65">
              = {currentChorusSec} giây
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[-10, -5, -1, 1, 5, 10].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() =>
                  onUpdateTrackStart(
                    selectedTrack.videoId,
                    sanitizeTrackStartSeconds(currentChorusSec + delta)
                  )
                }
                className="h-9 rounded-lg border border-white/14 bg-white/6 px-2.5 text-[12px] font-extrabold text-white/85 hover:bg-white/14 cursor-pointer tabular-nums"
              >
                {delta > 0 ? `+${delta}s` : `${delta}s`}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
