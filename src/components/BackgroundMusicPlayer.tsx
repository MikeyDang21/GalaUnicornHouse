import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { unlockAudioContext } from '../utils/soundEffects';

export const WRAPPED_YT_VIDEO_ID = 'xNh7ZPUcTVo';
const TARGET_YT_VOLUME = 85;

export interface MusicPlayerHandle {
  playWithFadeIn: () => void;
  unmuteAndPlay: () => void;
  muteAndPause: () => void;
  stop: () => void;
}

interface BackgroundMusicPlayerProps {
  isStoryActive: boolean;
  soundEnabled: boolean;
  onPlaybackStateChange?: (isPlaying: boolean) => void;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: {
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        UNSTARTED?: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED?: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const BackgroundMusicPlayer = forwardRef<MusicPlayerHandle, BackgroundMusicPlayerProps>(
  ({ isStoryActive, soundEnabled, onPlaybackStateChange }, ref) => {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const activeRef = useRef(isStoryActive);
    const soundRef = useRef(soundEnabled);
    const gestureStartedRef = useRef(false);
    const isActuallyPlayingRef = useRef(false);
    const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);

    useEffect(() => {
      activeRef.current = isStoryActive;
    }, [isStoryActive]);

    useEffect(() => {
      soundRef.current = soundEnabled;
    }, [soundEnabled]);

    useEffect(() => {
      onPlaybackStateChangeRef.current = onPlaybackStateChange;
    }, [onPlaybackStateChange]);

    const notifyPlaying = useCallback((playing: boolean) => {
      if (isActuallyPlayingRef.current === playing) return;
      isActuallyPlayingRef.current = playing;
      onPlaybackStateChangeRef.current?.(playing);
    }, []);

    const postYTCommand = useCallback((func: string, args: unknown[] = []) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          'https://www.youtube.com'
        );
      } catch {
        // Ignore cross-origin postMessage restrictions before iframe loads
      }
    }, []);

    const startPlayback = useCallback(
      (resetFromStart: boolean) => {
        unlockAudioContext();

        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            if (resetFromStart) {
              ytPlayerRef.current.seekTo(0, true);
            }
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(TARGET_YT_VOLUME);
            ytPlayerRef.current.playVideo();
            return;
          } catch {
            // Fall through to direct postMessage commands
          }
        }

        if (resetFromStart) {
          postYTCommand('seekTo', [0, true]);
        }
        postYTCommand('unMute');
        postYTCommand('setVolume', [TARGET_YT_VOLUME]);
        postYTCommand('playVideo');
      },
      [postYTCommand]
    );

    const pauseAndMute = useCallback(() => {
      notifyPlaying(false);

      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.mute();
          ytPlayerRef.current.pauseVideo();
          return;
        } catch {
          // Fall through to postMessage
        }
      }
      postYTCommand('mute');
      postYTCommand('pauseVideo');
    }, [notifyPlaying, postYTCommand]);

    useImperativeHandle(
      ref,
      () => ({
        playWithFadeIn: () => {
          activeRef.current = true;
          soundRef.current = true;
          gestureStartedRef.current = true;
          startPlayback(true);
        },
        unmuteAndPlay: () => {
          soundRef.current = true;
          if (activeRef.current) {
            gestureStartedRef.current = true;
            startPlayback(false);
          }
        },
        muteAndPause: () => {
          soundRef.current = false;
          gestureStartedRef.current = false;
          pauseAndMute();
        },
        stop: () => {
          activeRef.current = false;
          gestureStartedRef.current = false;
          pauseAndMute();
        },
      }),
      [pauseAndMute, startPlayback]
    );

    // Sync state changes (e.g. direct deep link /?member=... into story)
    useEffect(() => {
      if (!isStoryActive || !soundEnabled) {
        gestureStartedRef.current = false;
        pauseAndMute();
        return;
      }
      if (gestureStartedRef.current) {
        gestureStartedRef.current = false;
        return;
      }
      startPlayback(false);
    }, [isStoryActive, soundEnabled, pauseAndMute, startPlayback]);

    // Load YouTube IFrame Player API once and attach to the hidden 2x2 iframe
    useEffect(() => {
      if (typeof window === 'undefined') return;

      const initPlayer = () => {
        if (!window.YT?.Player || ytPlayerRef.current || !iframeRef.current) return;
        try {
          ytPlayerRef.current = new window.YT.Player('unicorn-yt-music', {
            events: {
              onReady: (e) => {
                ytReadyRef.current = true;
                if (activeRef.current && soundRef.current) {
                  e.target.unMute();
                  e.target.setVolume(TARGET_YT_VOLUME);
                  e.target.playVideo();
                } else {
                  e.target.mute();
                  e.target.pauseVideo();
                  notifyPlaying(false);
                }
              },
              onStateChange: (e) => {
                const PLAYING = window.YT?.PlayerState?.PLAYING ?? 1;
                const PAUSED = window.YT?.PlayerState?.PAUSED ?? 2;
                const ENDED = window.YT?.PlayerState?.ENDED ?? 0;
                const CUED = window.YT?.PlayerState?.CUED ?? 5;
                const UNSTARTED = window.YT?.PlayerState?.UNSTARTED ?? -1;

                if (e.data === PLAYING) {
                  notifyPlaying(Boolean(activeRef.current && soundRef.current));
                  return;
                }
                if (e.data === ENDED) {
                  if (activeRef.current && soundRef.current) {
                    e.target.seekTo(0, true);
                    e.target.playVideo();
                  } else {
                    notifyPlaying(false);
                  }
                  return;
                }
                if (e.data === PAUSED || e.data === CUED || e.data === UNSTARTED) {
                  notifyPlaying(false);
                }
              },
              onError: () => {
                notifyPlaying(false);
              },
            },
          });
        } catch {
          // Ignore YT API instantiation errors
        }
      };

      if (window.YT?.Player) {
        initPlayer();
      } else {
        const prevCallback = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          prevCallback?.();
          initPlayer();
        };

        if (!document.querySelector('script[data-yt-iframe-api="true"]')) {
          const tag = document.createElement('script');
          tag.src = 'https://www.youtube.com/iframe_api';
          tag.async = true;
          tag.dataset.ytIframeApi = 'true';
          document.head.appendChild(tag);
        }
      }

      return () => {
        try {
          ytPlayerRef.current?.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      };
    }, [notifyPlaying]);

    const embedSrc = useMemo(() => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const params = new URLSearchParams({
        enablejsapi: '1',
        autoplay: '1',
        mute: '1',
        loop: '1',
        playlist: WRAPPED_YT_VIDEO_ID,
        playsinline: '1',
        controls: '0',
        disablekb: '1',
        fs: '0',
        modestbranding: '1',
        rel: '0',
      });
      if (origin) params.set('origin', origin);
      return `https://www.youtube.com/embed/${WRAPPED_YT_VIDEO_ID}?${params.toString()}`;
    }, []);

    return (
      <iframe
        id="unicorn-yt-music"
        ref={iframeRef}
        title="2026 Spotify Wrapped Theme Music"
        src={embedSrc}
        width={2}
        height={2}
        allow="autoplay; encrypted-media; picture-in-picture"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 h-[2px] w-[2px] opacity-[0.001] border-0"
      />
    );
  }
);

BackgroundMusicPlayer.displayName = 'BackgroundMusicPlayer';
