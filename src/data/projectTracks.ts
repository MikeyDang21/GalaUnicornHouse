import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../lib/firebase';

export interface WrappedMusicTrack {
  videoId: string;
  title: string;
  artist: string;
  startSeconds: number;
}

export type TrackStartMap = Record<string, number>;

const MUSIC_STORAGE_KEY = 'unicorn_wrapped_2026_music_starts_v1';
const MUSIC_SETTINGS_DOC_PATH = 'settings/music';

export const DEFAULT_THEME_TRACK: WrappedMusicTrack = {
  videoId: 'xNh7ZPUcTVo',
  title: 'Spotify Wrapped 2026',
  artist: 'Unicorn Theme',
  startSeconds: 0,
};

export const MEMBER_SLIDE_LABELS: string[] = [
  'Slide 1 · Giữa cả thế giới',
  'Slide 2 · Khoảnh khắc đầu',
  'Slide 3 · Phút đồng hành',
  'Slide 4 · Thẻ tính cách',
  'Slide 5 · Dự án góp sức',
  'Slide 6 & 7 · Thẻ Tên & Poster',
];

export const MEMBER_SLIDE_TRACKS: WrappedMusicTrack[] = [
  {
    videoId: 'HhcTaxixdSI',
    title: 'Phép Màu (Đàn Cá Gỗ OST)',
    artist: 'MAYDAYs ft. Minh Tốc',
    startSeconds: 0,
  },
  {
    videoId: 'vciMg0s-Gos',
    title: 'Xuân Thì',
    artist: 'Phan Mạnh Quỳnh',
    startSeconds: 0,
  },
  {
    videoId: 'eP4lquNW3So',
    title: 'Một Thời',
    artist: 'Truant Fu',
    startSeconds: 0,
  },
  {
    videoId: '8octOoTbQE8',
    title: 'Tỏa Sáng Như Những Vì Sao',
    artist: 'LyLy',
    startSeconds: 0,
  },
  {
    videoId: 'd3hXxAAuP2U',
    title: 'Vỗ Tay',
    artist: 'Phương Ly',
    startSeconds: 0,
  },
  {
    videoId: '0MmOHdJddyE',
    title: 'Say Hi Never Say Goodbye',
    artist: '30 Anh Trai',
    startSeconds: 0,
  },
];

export const SHARED_SLIDE_LABELS: string[] = [
  'Slide 1 · Mở màn / Chào mừng',
  'Slide 2 · Khởi đầu / Ký ức',
  'Slide 3 · Bộ ảnh kỷ niệm',
  'Slide 4 · Thời gian đồng hành',
  'Slide 5 · Dự án góp sức',
  'Thẻ Tên Vinh Danh (Điệp khúc)',
];

export const SHARED_SLIDE_TRACKS: WrappedMusicTrack[] = [
  {
    videoId: '9_wGK7f91Ho',
    title: 'Thanh Xuân',
    artist: 'Da LAB',
    startSeconds: 0,
  },
  {
    videoId: 'mWMSKyqt8N0',
    title: 'Tháng Năm Đẹp Nhất Cuộc Đời',
    artist: 'Vũ Thịnh',
    startSeconds: 0,
  },
  {
    videoId: '6Lrb6Yf21m8',
    title: 'A Little Dream of Me',
    artist: 'Công Dương ft. Thảo Tâm',
    startSeconds: 0,
  },
  {
    videoId: 'q4Y9OZp9TlU',
    title: 'Một Ngày Nào Đó',
    artist: 'Hoàng Dũng ft. Đen & Bạn Nhạc',
    startSeconds: 0,
  },
  {
    videoId: 'vJhWVTLvzsI',
    title: 'Thanh Xuân Như Pháo Hoa Sao Trời',
    artist: 'Đỗ Hoàng Dương, Bảo Trâm Ryy',
    startSeconds: 0,
  },
  {
    videoId: '0MmOHdJddyE',
    title: 'Say Hi Never Say Goodbye',
    artist: '30 Anh Trai',
    startSeconds: 0,
  },
];

export const PROJECT_MUSIC_POOL: WrappedMusicTrack[] = SHARED_SLIDE_TRACKS;

export const FOUNDER_SLIDE_LABELS: string[] = [
  'Slide 1 · Chào mừng',
  'Slide 2 · Tri ân nền móng',
  'Slide 3 · Bộ ảnh kỷ niệm',
  'Slide 4 · Thời gian đồng hành',
  'Slide 5 · Thẻ Vinh Danh',
];

export const FOUNDER_SLIDE_TRACKS: WrappedMusicTrack[] = [
  {
    videoId: 'eP4lquNW3So',
    title: 'Một Thời',
    artist: 'Truant Fu',
    startSeconds: 0,
  },
  {
    videoId: 'HhcTaxixdSI',
    title: 'Phép Màu (Đàn Cá Gỗ OST)',
    artist: 'MAYDAYs ft. Minh Tốc',
    startSeconds: 0,
  },
  {
    videoId: 'KKQl-pIRQMY',
    title: 'Photograph',
    artist: 'Ed Sheeran',
    startSeconds: 0,
  },
  {
    videoId: 'xcn2UYtofpo',
    title: 'Nhớ Mãi Chuyến Đi Này',
    artist: 'Bùi Công Nam, Wren Evans, Tiến Luật, Diệu Nhi, Cầm',
    startSeconds: 0,
  },
  {
    videoId: 'J3IRYx3PzzM',
    title: 'Cảm Ơn Người Đã Thức Cùng Tôi',
    artist: 'Phùng Khánh Linh',
    startSeconds: 0,
  },
];

function dedupeTracksByVideoId(tracks: WrappedMusicTrack[]): WrappedMusicTrack[] {
  const seen = new Set<string>();
  const out: WrappedMusicTrack[] = [];
  for (const t of tracks) {
    if (seen.has(t.videoId)) continue;
    seen.add(t.videoId);
    out.push(t);
  }
  return out;
}

export const ALL_DEFAULT_MUSIC_TRACKS: WrappedMusicTrack[] = dedupeTracksByVideoId([
  DEFAULT_THEME_TRACK,
  ...MEMBER_SLIDE_TRACKS,
  ...SHARED_SLIDE_TRACKS,
  ...FOUNDER_SLIDE_TRACKS,
]);

export function sanitizeTrackStartSeconds(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(3600, Math.round(num)));
}

export function sanitizeTrackStartMap(raw: unknown): TrackStartMap {
  const result: TrackStartMap = {};
  if (!raw || typeof raw !== 'object') return result;
  const knownIds = new Set(ALL_DEFAULT_MUSIC_TRACKS.map((t) => t.videoId));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!knownIds.has(k)) continue;
    result[k] = sanitizeTrackStartSeconds(v);
  }
  return result;
}

export function getDefaultTrackStartSeconds(videoId: string): number {
  const found = ALL_DEFAULT_MUSIC_TRACKS.find((t) => t.videoId === videoId);
  return found ? found.startSeconds : 0;
}

export function formatSecondsToMmSs(totalSeconds: number): string {
  const safe = sanitizeTrackStartSeconds(totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseMmSsOrSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length !== 2) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) {
      return null;
    }
    return sanitizeTrackStartSeconds(mins * 60 + secs);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return sanitizeTrackStartSeconds(num);
}

export function loadMusicTrackStarts(): TrackStartMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MUSIC_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeTrackStartMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveMusicTrackStarts(starts: TrackStartMap): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const clean = sanitizeTrackStartMap(starts);
    window.localStorage.setItem(MUSIC_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function getEffectiveThemeTrack(starts: TrackStartMap): WrappedMusicTrack {
  const override = starts[DEFAULT_THEME_TRACK.videoId];
  return {
    ...DEFAULT_THEME_TRACK,
    startSeconds:
      typeof override === 'number'
        ? sanitizeTrackStartSeconds(override)
        : DEFAULT_THEME_TRACK.startSeconds,
  };
}

export function getEffectiveMusicPool(starts: TrackStartMap): WrappedMusicTrack[] {
  return PROJECT_MUSIC_POOL.map((track) => {
    const override = starts[track.videoId];
    return {
      ...track,
      startSeconds:
        typeof override === 'number'
          ? sanitizeTrackStartSeconds(override)
          : track.startSeconds,
    };
  });
}

export function getAllEffectiveMusicTracks(starts: TrackStartMap): WrappedMusicTrack[] {
  return [getEffectiveThemeTrack(starts), ...getEffectiveMusicPool(starts)];
}

export function getEffectiveMemberSlideTracks(
  starts: TrackStartMap
): WrappedMusicTrack[] {
  return MEMBER_SLIDE_TRACKS.map((track) => {
    const override = starts[track.videoId];
    return {
      ...track,
      startSeconds:
        typeof override === 'number'
          ? sanitizeTrackStartSeconds(override)
          : track.startSeconds,
    };
  });
}

export function getEffectiveFounderSlideTracks(
  starts: TrackStartMap
): WrappedMusicTrack[] {
  return FOUNDER_SLIDE_TRACKS.map((track) => {
    const override = starts[track.videoId];
    return {
      ...track,
      startSeconds:
        typeof override === 'number'
          ? sanitizeTrackStartSeconds(override)
          : track.startSeconds,
    };
  });
}

export function subscribeMusicSettingsFromFirestore(
  onData: (starts: TrackStartMap) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => {};
  }

  const ref = doc(db, 'settings', 'music');
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      if (!data || typeof data.trackStarts !== 'object') return;
      const clean = sanitizeTrackStartMap(data.trackStarts);
      saveMusicTrackStarts(clean);
      onData(clean);
    },
    () => {
      // Fall back silently to localStorage/defaults if settings/music is not yet readable
    }
  );
}

export async function loadMusicSettingsOnceFromFirestore(): Promise<TrackStartMap | null> {
  if (!isFirebaseConfigured || !db) {
    return null;
  }
  try {
    const snapshot = await getDoc(doc(db, 'settings', 'music'));
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    if (!data || typeof data.trackStarts !== 'object') return null;
    const clean = sanitizeTrackStartMap(data.trackStarts);
    saveMusicTrackStarts(clean);
    return clean;
  } catch {
    return null;
  }
}

export async function saveMusicSettingsToFirestore(
  starts: TrackStartMap
): Promise<TrackStartMap> {
  const clean = sanitizeTrackStartMap(starts);
  saveMusicTrackStarts(clean);
  if (!db) {
    throw new Error('Firestore chưa được khởi tạo');
  }

  try {
    await setDoc(doc(db, 'settings', 'music'), {
      trackStarts: clean,
      visibility: 'public',
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, MUSIC_SETTINGS_DOC_PATH);
  }
}

/**
 * Picks `count` randomly shuffled tracks from `poolOverride` (or PROJECT_MUSIC_POOL)
 * without repeats (until the pool is exhausted).
 */
export function pickRandomTracksForProjects(
  count: number,
  poolOverride?: WrappedMusicTrack[]
): WrappedMusicTrack[] {
  if (count <= 0) return [];
  const sourcePool =
    poolOverride && poolOverride.length > 0 ? poolOverride : PROJECT_MUSIC_POOL;
  const shuffled = [...sourcePool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const result: WrappedMusicTrack[] = [];
  for (let i = 0; i < count; i++) {
    result.push(shuffled[i % shuffled.length]);
  }
  return result;
}

/**
 * Picks one random track from PROJECT_MUSIC_POOL for an alumni story session,
 * avoiding tracks in `usedVideoIds` until the entire pool has been cycled.
 */
export function pickRandomAlumniTrack(
  usedVideoIds?: Set<string>,
  poolOverride?: WrappedMusicTrack[]
): WrappedMusicTrack {
  const sourcePool =
    poolOverride && poolOverride.length > 0 ? poolOverride : PROJECT_MUSIC_POOL;
  let pool = sourcePool;
  if (usedVideoIds && usedVideoIds.size > 0) {
    const remaining = sourcePool.filter((t) => !usedVideoIds.has(t.videoId));
    if (remaining.length > 0) {
      pool = remaining;
    } else {
      usedVideoIds.clear();
    }
  }
  const picked = pool[Math.floor(Math.random() * pool.length)];
  usedVideoIds?.add(picked.videoId);
  return picked;
}
