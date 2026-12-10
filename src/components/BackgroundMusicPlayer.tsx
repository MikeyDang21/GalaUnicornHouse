import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { unlockAudioContext } from '../utils/soundEffects';
import { DEFAULT_THEME_TRACK, WrappedMusicTrack } from '../data/projectTracks';

export const WRAPPED_YT_VIDEO_ID = DEFAULT_THEME_TRACK.videoId;
const TARGET_YT_VOLUME = 85;

export interface MusicPlayerHandle {
  playWithFadeIn: () => void;
  loadTrack: (track: WrappedMusicTrack) => void;
  resetTrackMuted: () => void;
  unmuteAndPlay: () => void;
  muteAndPause: () => void;
  stop: () => void;
}

interface BackgroundMusicPlayerProps {
  isStoryActive: boolean;
  soundEnabled: boolean;
  themeTrack?: WrappedMusicTrack;
  onPlaybackStateChange?: (isPlaying: boolean) => void;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideoById?: (
    videoIdOrOptions:
      | string
      | {
          videoId: string;
          startSeconds?: number;
        },
    startSeconds?: number
  ) => void;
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
  ({ isStoryActive, soundEnabled, themeTrack = DEFAULT_THEME_TRACK, onPlaybackStateChange }, ref) => {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const activeRef = useRef(isStoryActive);
    const soundRef = useRef(soundEnabled);
    const gestureStartedRef = useRef(false);
    const isActuallyPlayingRef = useRef(false);
    const themeTrackRef = useRef<WrappedMusicTrack>(themeTrack);
    const currentTrackRef = useRef<WrappedMusicTrack>(themeTrack);
    const loadedVideoIdRef = useRef<string>(WRAPPED_YT_VIDEO_ID);
    const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);

    useEffect(() => {
      themeTrackRef.current = themeTrack;
      if (currentTrackRef.current.videoId === themeTrack.videoId) {
        currentTrackRef.current = themeTrack;
      }
    }, [themeTrack]);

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
      (resetFromStart: boolean, overrideTrack?: WrappedMusicTrack) => {
        unlockAudioContext();
        const targetTrack = overrideTrack ?? currentTrackRef.current;
        const startAt = Math.max(0, targetTrack.startSeconds || 0);
        const needsSwitch = loadedVideoIdRef.current !== targetTrack.videoId;

        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(TARGET_YT_VOLUME);

            if (needsSwitch && typeof ytPlayerRef.current.loadVideoById === 'function') {
              loadedVideoIdRef.current = targetTrack.videoId;
              ytPlayerRef.current.loadVideoById({
                videoId: targetTrack.videoId,
                startSeconds: startAt,
              });
              ytPlayerRef.current.playVideo();
              return;
            }

            if (resetFromStart) {
              ytPlayerRef.current.seekTo(startAt, true);
            }
            ytPlayerRef.current.playVideo();
            return;
          } catch {
            // Fall through to direct postMessage commands
          }
        }

        postYTCommand('unMute');
        postYTCommand('setVolume', [TARGET_YT_VOLUME]);
        if (needsSwitch) {
          loadedVideoIdRef.current = targetTrack.videoId;
          postYTCommand('loadVideoById', [{ videoId: targetTrack.videoId, startSeconds: startAt }]);
        } else if (resetFromStart) {
          postYTCommand('seekTo', [startAt, true]);
        }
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
          const theme = themeTrackRef.current;
          activeRef.current = true;
          soundRef.current = true;
          gestureStartedRef.current = true;
          currentTrackRef.current = theme;
          startPlayback(true, theme);
        },
        loadTrack: (track: WrappedMusicTrack) => {
          activeRef.current = true;
          soundRef.current = true;
          gestureStartedRef.current = true;
          currentTrackRef.current = track;
          startPlayback(true, track);
        },
        resetTrackMuted: () => {
          currentTrackRef.current = themeTrackRef.current;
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
          currentTrackRef.current = themeTrackRef.current;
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
                const desiredTrack = currentTrackRef.current;
                if (activeRef.current && soundRef.current) {
                  e.target.unMute();
                  e.target.setVolume(TARGET_YT_VOLUME);
                  if (
                    desiredTrack.videoId !== loadedVideoIdRef.current &&
                    typeof e.target.loadVideoById === 'function'
                  ) {
                    loadedVideoIdRef.current = desiredTrack.videoId;
                    e.target.loadVideoById({
                      videoId: desiredTrack.videoId,
                      startSeconds: Math.max(0, desiredTrack.startSeconds || 0),
                    });
                  }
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
                    e.target.seekTo(Math.max(0, currentTrackRef.current.startSeconds || 0), true);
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
