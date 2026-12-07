import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  setAmbientMusicDucked,
  startAmbientMusic,
  stopAmbientMusic,
  unlockAudioContext,
} from '../utils/soundEffects';

export const WRAPPED_YT_VIDEO_ID = 'xNh7ZPUcTVo';
const TARGET_YT_VOLUME = 75;

export interface MusicPlayerHandle {
  playWithFadeIn: () => void;
  unmuteAndPlay: () => void;
  muteAndPause: () => void;
  stop: () => void;
}

interface BackgroundMusicPlayerProps {
  isStoryActive: boolean;
  soundEnabled: boolean;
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
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const BackgroundMusicPlayer = forwardRef<MusicPlayerHandle, BackgroundMusicPlayerProps>(
  ({ isStoryActive, soundEnabled }, ref) => {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const ytPlayingRef = useRef(false);
    const fadeTimerRef = useRef<number | null>(null);
    const activeRef = useRef(isStoryActive);
    const soundRef = useRef(soundEnabled);

    useEffect(() => {
      activeRef.current = isStoryActive;
    }, [isStoryActive]);

    useEffect(() => {
      soundRef.current = soundEnabled;
    }, [soundEnabled]);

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

    const clearFadeTimer = useCallback(() => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    }, []);

    const fadeVolumeIn = useCallback(() => {
      clearFadeTimer();
      let vol = 0;
      const stepMs = 70;
      const steps = 20; // ~1.4s smooth fade-in from 0 to 75%
      const increment = TARGET_YT_VOLUME / steps;

      if (ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.setVolume(0);
      }
      postYTCommand('setVolume', [0]);

      fadeTimerRef.current = window.setInterval(() => {
        if (!activeRef.current || !soundRef.current) {
          clearFadeTimer();
          return;
        }
        vol = Math.min(TARGET_YT_VOLUME, vol + increment);
        const rounded = Math.round(vol);
        if (ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.setVolume(rounded);
        }
        postYTCommand('setVolume', [rounded]);

        if (vol >= TARGET_YT_VOLUME) {
          clearFadeTimer();
        }
      }, stepMs);
    }, [clearFadeTimer, postYTCommand]);

    const startPlayback = useCallback(
      (resetFromStart: boolean) => {
        unlockAudioContext();
        // Start Web Audio ambient synth immediately as gentle intro/fallback; ducks as soon as YT plays
        startAmbientMusic(ytPlayingRef.current);

        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            if (resetFromStart) {
              ytPlayerRef.current.seekTo(0, true);
            }
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(0);
            ytPlayerRef.current.playVideo();
          } catch {
            // fallback to postMessage
          }
        }
        if (resetFromStart) {
          postYTCommand('seekTo', [0, true]);
        }
        postYTCommand('unMute');
        postYTCommand('setVolume', [0]);
        postYTCommand('playVideo');
        fadeVolumeIn();
      },
      [fadeVolumeIn, postYTCommand]
    );

    const pauseAndMute = useCallback(() => {
      clearFadeTimer();
      ytPlayingRef.current = false;
      stopAmbientMusic();

      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.mute();
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      postYTCommand('mute');
      postYTCommand('pauseVideo');
    }, [clearFadeTimer, postYTCommand]);

    useImperativeHandle(
      ref,
      () => ({
        playWithFadeIn: () => {
          activeRef.current = true;
          soundRef.current = true;
          startPlayback(true);
        },
        unmuteAndPlay: () => {
          soundRef.current = true;
          if (activeRef.current) {
            startPlayback(false);
          }
        },
        muteAndPause: () => {
          soundRef.current = false;
          pauseAndMute();
        },
        stop: () => {
          activeRef.current = false;
          pauseAndMute();
        },
      }),
      [pauseAndMute, startPlayback]
    );

    // Sync state changes (e.g. direct deep link /?member=... into story)
    useEffect(() => {
      if (!isStoryActive) {
        pauseAndMute();
        return;
      }
      if (soundEnabled) {
        startPlayback(false);
      } else {
        pauseAndMute();
      }
    }, [isStoryActive, soundEnabled, pauseAndMute, startPlayback]);

    // Load YouTube IFrame Player API once and attach to the hidden 1x1 iframe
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
                  e.target.setVolume(0);
                  e.target.playVideo();
                  fadeVolumeIn();
                } else {
                  e.target.mute();
                  e.target.pauseVideo();
                }
              },
              onStateChange: (e) => {
                const PLAYING = window.YT?.PlayerState?.PLAYING ?? 1;
                const ENDED = window.YT?.PlayerState?.ENDED ?? 0;
                if (e.data === PLAYING && activeRef.current && soundRef.current) {
                  ytPlayingRef.current = true;
                  // Duck fallback ambient synth cleanly while YouTube plays
                  setAmbientMusicDucked(true);
                } else if (e.data === ENDED && activeRef.current && soundRef.current) {
                  e.target.seekTo(0, true);
                  e.target.playVideo();
                } else if (e.data !== PLAYING) {
                  ytPlayingRef.current = false;
                  if (activeRef.current && soundRef.current) {
                    setAmbientMusicDucked(false);
                  }
                }
              },
              onError: () => {
                ytPlayingRef.current = false;
                if (activeRef.current && soundRef.current) {
                  startAmbientMusic(false);
                }
              },
            },
          });
        } catch {
          // Ambient synth remains active if YT API fails to instantiate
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
        clearFadeTimer();
        stopAmbientMusic();
        try {
          ytPlayerRef.current?.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      };
    }, [clearFadeTimer, fadeVolumeIn]);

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
        width={1}
        height={1}
        allow="autoplay; encrypted-media"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 h-[1px] w-[1px] opacity-0 border-0"
      />
    );
  }
);

BackgroundMusicPlayer.displayName = 'BackgroundMusicPlayer';
