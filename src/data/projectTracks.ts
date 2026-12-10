export interface WrappedMusicTrack {
  videoId: string;
  title: string;
  artist: string;
  startSeconds: number;
}

export const DEFAULT_THEME_TRACK: WrappedMusicTrack = {
  videoId: 'xNh7ZPUcTVo',
  title: 'Spotify Wrapped 2026',
  artist: 'Unicorn Theme',
  startSeconds: 0,
};

export const PROJECT_MUSIC_POOL: WrappedMusicTrack[] = [
  {
    videoId: 'JgdXcwuggpU',
    title: 'Miền An Nhiên',
    artist: 'Phạm Minh Thành',
    startSeconds: 54,
  },
  {
    videoId: '9JsReRu1RoY',
    title: 'You Are The Reason',
    artist: 'Calum Scott',
    startSeconds: 102,
  },
  {
    videoId: 'f87EVco5hDo',
    title: 'Tự Sự (OpenVerse)',
    artist: 'CHANGG, Rhysmoker',
    startSeconds: 50,
  },
  {
    videoId: '4UcYDJc17FE',
    title: 'Thiên Lý Ơi',
    artist: 'JACK - J97',
    startSeconds: 0,
  },
  {
    videoId: 'NIJHqNWMtAw',
    title: 'Đừng Quên Tên Anh',
    artist: 'Hoa Vinh',
    startSeconds: 0,
  },
  {
    videoId: 'CyoymdGNxhg',
    title: 'We Don’t Know Everything',
    artist: 'Seachains ft. Dan Tran',
    startSeconds: 0,
  },
  {
    videoId: 'XsdoVvSMzD0',
    title: 'Wrong Times (Remake)',
    artist: 'puppy',
    startSeconds: 0,
  },
  {
    videoId: 'KWuyx6yZ21U',
    title: 'A Sky Full of Stars',
    artist: 'Coldplay',
    startSeconds: 0,
  },
  {
    videoId: 'ITy0m2xYlw4',
    title: 'Photograph',
    artist: 'Ed Sheeran',
    startSeconds: 0,
  },
];

/**
 * Picks `count` randomly shuffled tracks from PROJECT_MUSIC_POOL without repeats
 * (until the pool is exhausted).
 */
export function pickRandomTracksForProjects(count: number): WrappedMusicTrack[] {
  if (count <= 0) return [];
  const shuffled = [...PROJECT_MUSIC_POOL];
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
export function pickRandomAlumniTrack(usedVideoIds?: Set<string>): WrappedMusicTrack {
  let pool = PROJECT_MUSIC_POOL;
  if (usedVideoIds && usedVideoIds.size > 0) {
    const remaining = PROJECT_MUSIC_POOL.filter((t) => !usedVideoIds.has(t.videoId));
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
