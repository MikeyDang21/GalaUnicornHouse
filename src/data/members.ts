import {
  DocumentData,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  MAX_MEMBERS,
  MemberProfile,
  ProjectItem,
} from '../types';
import {
  deleteIdbCache,
  readIdbCache,
  writeIdbCache,
} from '../utils/idbCache';
import {
  OperationType,
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import {
  DEFAULT_UNICORN_GROUP,
  DEFAULT_UNICORN_ROLE,
  UNICORN_TRAIT_LABELS,
  applyActivitySyncToMember,
  createDefaultActivities,
  formatPositiveTopPercent,
  normalizeActivities,
  sanitizeUnicornIdentity,
  stripScoreImpact,
} from '../utils/unicornScoring';

const STORAGE_KEY = 'unicorn_wrapped_2026_members_v1';
export const UNRANKED_TOP_PERCENT = 'Chưa xếp';
export const DEFAULT_MEMBER_DAYS = 168;
export const DEFAULT_MEMBER_MINUTES = 241_920;
const PREVIOUS_DEFAULT_MINUTES = 237_600;
const LEGACY_DEFAULT_DAYS = new Set([120, 132, 148, 162, 165, 186, 195, 214]);

export function formatMemberNumber(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('vi-VN');
}

export function getMemberMinutes(
  member: Pick<MemberProfile, 'daysTogether' | 'minutesTogether'>
): number {
  const rawMinutes = Number(member.minutesTogether);
  const safeDays = Math.min(3660, Math.max(0, Math.round(Number(member.daysTogether) || 0)));
  if (Number.isFinite(rawMinutes) && rawMinutes >= 0) {
    const rounded = Math.round(rawMinutes);
    if (
      rounded === PREVIOUS_DEFAULT_MINUTES &&
      (safeDays === 0 || LEGACY_DEFAULT_DAYS.has(safeDays))
    ) {
      return DEFAULT_MEMBER_MINUTES;
    }
    return Math.min(52_704_000, rounded);
  }
  if (safeDays === 0 || LEGACY_DEFAULT_DAYS.has(safeDays)) {
    return DEFAULT_MEMBER_MINUTES;
  }
  return safeDays * 1440;
}

export const DEFAULT_BACK_TRAITS = [
  { label: UNICORN_TRAIT_LABELS[0], score: 96 },
  { label: UNICORN_TRAIT_LABELS[1], score: 94 },
  { label: UNICORN_TRAIT_LABELS[2], score: 98 },
] as const;

const ROSTER_AVATAR_PALETTES: readonly [string, string, string][] = [
  ['#FCA5A5', '#3B82F6', '#FBBF24'],
  ['#A5B4FC', '#65A30D', '#F87171'],
  ['#FBBF24', '#FCA5A5', '#3B82F6'],
  ['#65A30D', '#E0F2FE', '#3B82F6'],
  ['#F87171', '#A5B4FC', '#FBBF24'],
  ['#E0F2FE', '#3B82F6', '#F87171'],
];

const RAW_OFFICIAL_ROSTER_INPUT: readonly string[] = [
  'Trần Thị Tâm',
  'Nguyễn Hoàng Đức Phương',
  'Võ Việt Minh Đức',
  'Tạ Ngọc Thanh Thanh',
  'Nguyễn Thị Lan Anh',
  'Trần Minh Mẫn',
  'Ngô Sỹ Bảo Duy',
  'Nguyễn Duy Phương',
  'Huỳnh Thảo Duyên',
  'Mai Nhân Kiệt',
  'Nguyễn Thành Tài',
  'Nguyễn Thị Yến Linh',
  'Nguyễn Đức Huỳnh',
  'Trương Nhật Nam',
  'Đào Văn Tú',
  'Lý Minh Thư',
  'Phạm Hoàng Anh',
  'Trần Xuân Lộc',
  'Lê Nguyễn Hoàng Huy',
  'Ngô Thị Ý Nhi',
  'Nguyễn Tường Anh',
  'Phạm Ngọc Trâm',
  'Trần Nhật Huy',
  'Bùi Ái Thảo',
  'Bùi Trần Anh Khoa',
  'Trần Thị Khánh Trang',
  'Lê Minh Trí',
  'Vũ Thảo Hương',
  'Nguyễn Thị Khánh Ly',
  'Nguyễn Đăng Khoa',
  'Nguyễn Trọng Nghĩa',
  'Trần Hữu Phúc',
  'Cao Nguyễn Kim Ngân',
  'Nguyễn Tấn Hoàng Long',
  'Trần Tường Vy',
  'Hà Việt Dũng',
  'Hà Tuấn Nghĩa',
  'Trần Ngọc Đăng Khoa',
  'Nguyễn Duy Khang',
  'Vũ Hoàng Nguyên Khang',
  'Đặng Huỳnh Tấn Lộc',
  'Trần Hiếu Thảo',
  'Nguyễn Hữu Trí',
  'Phùng Tuấn Minh',
  'Đặng Thị Hiếu Ngọc',
  'Đặng Thế Hoàng Thịnh',
  'Trần Thị Hồng Ánh',
  'Liên Nguyễn Đức Huy',
  'Nguyễn Quốc Khánh',
];

export const SUONG_FULL_NAME = 'La Thị Kiều Sương';

function normalizeRosterKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function deduplicateRosterNames(names: readonly string[]): string[] {
  const seen = new Set<string>([normalizeRosterKey(SUONG_FULL_NAME)]);
  const uniqueOthers: string[] = [];
  for (const raw of names) {
    const clean = raw.trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = normalizeRosterKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueOthers.push(clean);
  }
  return [SUONG_FULL_NAME, ...uniqueOthers];
}

export const OFFICIAL_ROSTER_NAMES: readonly string[] =
  deduplicateRosterNames(RAW_OFFICIAL_ROSTER_INPUT);

function buildDefaultMilestones(
  role = DEFAULT_UNICORN_ROLE,
  department = DEFAULT_UNICORN_GROUP
): ProjectItem[] {
  return [
    {
      id: 'milestone-unicorn-family',
      name: 'Đồng hành cùng Đại gia đình Unicorn 2026',
      role,
      impact: 'Gắn kết & lan tỏa năng lượng tích cực',
      palette: ['#FCA5A5', '#FBBF24'],
    },
    {
      id: 'milestone-fptu-memories',
      name: 'Khoảnh khắc Thanh xuân FPTU 2026',
      role: department,
      impact: 'Lưu giữ kỷ niệm đáng nhớ cùng đồng đội',
      palette: ['#A5B4FC', '#3B82F6'],
    },
    {
      id: 'milestone-unicorn-2027',
      name: 'Hành trình Trưởng thành Unicorn 2026',
      role,
      impact: 'Sẵn sàng bứt phá năm mới 2027',
      palette: ['#65A30D', '#E0F2FE'],
    },
  ];
}

function makeUniqueRosterId(name: string, usedIds: Set<string>): string {
  const baseSlug =
    normalizeRosterKey(name)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'unicorn-member';
  let candidate = baseSlug;
  let counter = 2;
  while (usedIds.has(candidate)) {
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
  usedIds.add(candidate);
  return candidate;
}

export function createOfficialRosterMember(
  name: string,
  rank: number,
  totalCount: number,
  usedIds: Set<string>
): MemberProfile {
  const cleanRank = Math.min(MAX_MEMBERS, Math.max(1, Math.round(rank)));
  const topPercent = formatPositiveTopPercent(
    cleanRank - 1,
    Math.max(totalCount, cleanRank)
  );
  const palette = ROSTER_AVATAR_PALETTES[(cleanRank - 1) % ROSTER_AVATAR_PALETTES.length];
  const id = makeUniqueRosterId(name, usedIds);

  return {
    id,
    name: name.trim().replace(/\s+/g, ' '),
    mssv: '',
    role: DEFAULT_UNICORN_ROLE,
    department: DEFAULT_UNICORN_GROUP,
    portraitUrl: '',
    avatarSeed: cleanRank,
    avatarPalette: [...palette] as [string, string, string],
    introHeadline: '2026 là hành trình đáng nhớ cùng Unicorn',
    introSubline: 'Mỗi ngày đồng hành đều góp phần tạo nên dấu ấn rực rỡ.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Cùng đội ngũ chinh phục những cột mốc mới.',
    personality: {
      archetype: 'Chiến Binh Bền Bỉ',
      code: 'UNI-2026',
      tagline: 'Luôn sẵn sàng bùng nổ vì mục tiêu chung của Unicorn.',
      topTraitLabel: '% TOP ĐÓNG GÓP',
      topTraitValue: topPercent,
      energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
      energyScoreValue: '0',
      badgeText: 'ĐỒNG HÀNH',
      quote: 'Không ngừng tiến bước, không ngừng tạo giá trị.',
      backTraits: DEFAULT_BACK_TRAITS.map((t) => ({ ...t })),
    },
    projects: buildDefaultMilestones(),
    activities: createDefaultActivities(),
    rank: cleanRank,
    rankScore: '0',
    topPercent,
  };
}

const seedRosterIds = new Set<string>();
export const DEFAULT_MEMBERS: MemberProfile[] = OFFICIAL_ROSTER_NAMES.map(
  (name, idx) =>
    createOfficialRosterMember(
      name,
      idx + 1,
      OFFICIAL_ROSTER_NAMES.length,
      seedRosterIds
    )
);

export function loadMembers(): MemberProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MEMBERS;
    const parsed = JSON.parse(raw) as MemberProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MEMBERS;
    return parsed.slice(0, MAX_MEMBERS).map((m) => {
      const days = Math.round(Number(m.daysTogether) || 0);
      if (
        LEGACY_DEFAULT_DAYS.has(days) &&
        Number(m.minutesTogether) === days * 1440
      ) {
        const { minutesTogether: _legacyMin, ...rest } = m;
        return normalizeMemberProfile(rest as MemberProfile);
      }
      return normalizeMemberProfile(m);
    });
  } catch {
    return DEFAULT_MEMBERS;
  }
}

export async function loadMembersFromIdbCache(): Promise<MemberProfile[] | null> {
  const cached = await readIdbCache<MemberProfile[]>(STORAGE_KEY);
  if (!Array.isArray(cached) || cached.length === 0) return null;
  return cached.slice(0, MAX_MEMBERS).map((m) => normalizeMemberProfile(m));
}

export function saveMembers(members: MemberProfile[]): boolean {
  const bounded = members.slice(0, MAX_MEMBERS);
  void writeIdbCache(STORAGE_KEY, bounded);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
    return true;
  } catch {
    try {
      const compact = bounded.map((m) => ({
        ...m,
        portraitUrl: '',
        projects: m.projects.map(({ imageUrl: _img, ...rest }) => rest),
        activities: m.activities?.map(({ imageUrl: _img, ...rest }) => rest),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore localStorage fallback errors; IndexedDB retains full portraits
    }
    return false;
  }
}

export function resetMembersToDefault(): MemberProfile[] {
  void deleteIdbCache(STORAGE_KEY);
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_MEMBERS;
}

export function createBlankMember(existingCount: number): MemberProfile {
  const idx = existingCount + 1;
  const base: MemberProfile = {
    id: `member-${Date.now().toString(36)}`,
    name: `Thành viên #${idx}`,
    mssv: `UNI2026${String(idx).padStart(2, '0')}`,
    role: DEFAULT_UNICORN_ROLE,
    department: DEFAULT_UNICORN_GROUP,
    portraitUrl: '',
    avatarSeed: idx,
    avatarPalette: ['#FCA5A5', '#3B82F6', '#FBBF24'],
    introHeadline: '2026 là hành trình đáng nhớ cùng Unicorn',
    introSubline: 'Mỗi ngày đồng hành đều góp phần tạo nên dấu ấn rực rỡ.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Cùng đội ngũ chinh phục những cột mốc mới.',
    personality: {
      archetype: 'Chiến Binh Bền Bỉ',
      code: 'UNI-2026',
      tagline: 'Luôn sẵn sàng bùng nổ vì mục tiêu chung của Unicorn.',
      topTraitLabel: '% TOP ĐÓNG GÓP',
      topTraitValue: '--',
      energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
      energyScoreValue: '15.000',
      badgeText: 'ĐỒNG HÀNH',
      quote: 'Không ngừng tiến bước, không ngừng tạo giá trị.',
      backTraits: DEFAULT_BACK_TRAITS.map((t) => ({ ...t })),
    },
    projects: [],
    activities: createDefaultActivities(),
    rank: 0,
    rankScore: '15.000',
    topPercent: UNRANKED_TOP_PERCENT,
  };
  return applyActivitySyncToMember(base);
}

export function normalizeVietnameseText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export type LookupOutcome =
  | { status: 'matched'; member: MemberProfile }
  | { status: 'ambiguous'; count: number }
  | { status: 'not_found' };

export function lookupMemberForEntry(
  members: MemberProfile[],
  rawName: string,
  rawMssv?: string
): LookupOutcome {
  const normName = normalizeVietnameseText(rawName);
  const normMssv = normalizeVietnameseText(rawMssv || '');

  if (!normName && !normMssv) {
    return { status: 'not_found' };
  }

  // If user directly typed an MSSV or both name + MSSV
  if (normMssv) {
    const byMssv = members.filter((m) => {
      const mCode = normalizeVietnameseText(m.mssv || '');
      const mId = normalizeVietnameseText(m.id);
      const codeMatch = mCode === normMssv || mId === normMssv;
      if (!normName) return codeMatch;
      return codeMatch && normalizeVietnameseText(m.name) === normName;
    });
    if (byMssv.length === 1) return { status: 'matched', member: byMssv[0] };
    if (byMssv.length > 1) return { status: 'ambiguous', count: byMssv.length };
  }

  // Exact normalized name match
  const exactMatches = members.filter(
    (m) => normalizeVietnameseText(m.name) === normName
  );
  if (exactMatches.length === 1) {
    return { status: 'matched', member: exactMatches[0] };
  }
  if (exactMatches.length > 1) {
    return { status: 'ambiguous', count: exactMatches.length };
  }

  // Fallback: also allow typing MSSV directly into the single input box
  const directMssvMatches = members.filter(
    (m) => m.mssv && normalizeVietnameseText(m.mssv) === normName
  );
  if (directMssvMatches.length === 1) {
    return { status: 'matched', member: directMssvMatches[0] };
  }

  return { status: 'not_found' };
}

export type MembersSyncStatus = 'cloud' | 'cloud-empty' | 'fallback';

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `member-${Date.now().toString(36)}`;
}

function clampString(val: unknown, fallback: string, maxLen: number): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.slice(0, maxLen);
}

export function normalizeMemberProfile(member: MemberProfile): MemberProfile {
  const safeId = sanitizeId(member.id);
  const safePalette: [string, string, string] = [
    clampString(member.avatarPalette?.[0], '#FCA5A5', 24),
    clampString(member.avatarPalette?.[1], '#3B82F6', 24),
    clampString(member.avatarPalette?.[2], '#FBBF24', 24),
  ];

  const rawProjects = Array.isArray(member.projects) && member.projects.length > 0
    ? member.projects.slice(0, 5)
    : DEFAULT_MEMBERS[0].projects;

  const safeProjects = rawProjects.map((p, idx) => {
    const cleanImageUrl = clampString(p?.imageUrl, '', 145_000);
    const projectId = clampString(p?.id, `p${idx + 1}`, 64) || `p${idx + 1}`;
    let projectName = clampString(p?.name, `Dự án #${idx + 1}`, 160);
    if (projectId === 'act-da-banh-unicorn' && projectName === 'Đá banh Nhà Unicorn') {
      projectName = 'Hội Thao Brothers & Sisters 2026';
    } else if (projectId === 'act-the-thao-khac' && projectName === 'Hoạt động Thể thao khác') {
      projectName = 'F-Camp';
    }
    const rawRole = typeof p?.role === 'string' ? stripScoreImpact(p.role) : 'Member';
    const rawImpact =
      typeof p?.impact === 'string' ? stripScoreImpact(p.impact) : 'Hoàn thành mục tiêu';
    return {
      id: projectId,
      name: projectName,
      role: clampString(rawRole, 'Member', 120),
      impact: clampString(rawImpact, 'Hoàn thành mục tiêu', 160),
      palette: [
        clampString(p?.palette?.[0], '#F87171', 24),
        clampString(p?.palette?.[1], '#FBBF24', 24),
      ] as [string, string],
      ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
    };
  });

  const rawTraits =
    Array.isArray(member.personality?.backTraits) &&
    member.personality.backTraits.length > 0
      ? member.personality.backTraits.slice(0, 5)
      : [...DEFAULT_BACK_TRAITS];

  const safeTraits = rawTraits.map((t, idx) => ({
    label: clampString(
      t?.label,
      DEFAULT_BACK_TRAITS[idx % DEFAULT_BACK_TRAITS.length].label,
      120
    ),
    score:
      typeof t?.score === 'number' && Number.isFinite(t.score)
        ? Math.min(100, Math.max(1, Math.round(t.score)))
        : DEFAULT_BACK_TRAITS[idx % DEFAULT_BACK_TRAITS.length].score,
  }));

  const rawRank = Number(member.rank);
  const isUnranked =
    member.topPercent === UNRANKED_TOP_PERCENT ||
    !Number.isFinite(rawRank) ||
    Math.round(rawRank) <= 0;
  const safeRank = isUnranked
    ? 0
    : Math.min(MAX_MEMBERS, Math.max(1, Math.round(rawRank)));

  const safeActivities = normalizeActivities(member.activities);
  const sanitizedIdentity = sanitizeUnicornIdentity(
    member.role,
    member.department,
    safeActivities
  );

  const rawDays = Math.min(
    3660,
    Math.max(0, Math.round(Number(member.daysTogether) || 0))
  );
  const rawMinutes = Number(member.minutesTogether);
  const hasExplicitMinutes =
    typeof member.minutesTogether === 'number' &&
    Number.isFinite(rawMinutes) &&
    rawMinutes >= 0;
  const isLegacyDefaultDay = rawDays === 0 || LEGACY_DEFAULT_DAYS.has(rawDays);
  const isPreviousDefaultMinutes =
    hasExplicitMinutes &&
    Math.round(rawMinutes) === PREVIOUS_DEFAULT_MINUTES &&
    isLegacyDefaultDay;
  const safeDaysTogether =
    (!hasExplicitMinutes || isPreviousDefaultMinutes) && isLegacyDefaultDay
      ? DEFAULT_MEMBER_DAYS
      : rawDays;
  const safeMinutesTogether =
    hasExplicitMinutes && !isPreviousDefaultMinutes
      ? Math.min(52_704_000, Math.round(rawMinutes))
      : isLegacyDefaultDay
        ? DEFAULT_MEMBER_MINUTES
        : safeDaysTogether * 1440;

  return {
    id: safeId,
    name: clampString(member.name, 'Thành viên Unicorn', 120) || 'Thành viên Unicorn',
    mssv: clampString(member.mssv, '', 64),
    role: clampString(sanitizedIdentity.role, DEFAULT_UNICORN_ROLE, 120) || DEFAULT_UNICORN_ROLE,
    department:
      clampString(sanitizedIdentity.department, DEFAULT_UNICORN_GROUP, 120) ||
      DEFAULT_UNICORN_GROUP,
    portraitUrl: clampString(member.portraitUrl, '', 499_999),
    avatarSeed: Number.isFinite(member.avatarSeed) ? Number(member.avatarSeed) : 1,
    avatarPalette: safePalette,
    introHeadline: clampString(member.introHeadline, '2026 là hành trình đáng nhớ', 240),
    introSubline: clampString(member.introSubline, 'Cùng đội ngũ Unicorn bứt phá giới hạn.', 400),
    daysTogether: safeDaysTogether,
    minutesTogether: safeMinutesTogether,
    daysSubline: clampString(member.daysSubline, 'Luôn sát cánh cùng đồng đội.', 400),
    personality: {
      archetype: clampString(member.personality?.archetype, 'Chiến Binh Bền Bỉ', 120),
      code: clampString(member.personality?.code, 'UNI-01', 40),
      tagline: clampString(member.personality?.tagline, 'Luôn tỏa sáng theo cách riêng.', 300),
      topTraitLabel: clampString(member.personality?.topTraitLabel, '% TOP ĐÓNG GÓP', 80),
      topTraitValue: clampString(member.personality?.topTraitValue, '1,0%', 40),
      energyScoreLabel: clampString(member.personality?.energyScoreLabel, 'CHỈ SỐ CỘNG HƯỞNG', 80),
      energyScoreValue: clampString(member.personality?.energyScoreValue, '15.000', 40),
      badgeText: clampString(member.personality?.badgeText, 'ĐỒNG HÀNH', 40),
      quote: clampString(member.personality?.quote, 'Không ngừng tiến bước.', 350),
      backTraits: safeTraits,
    },
    projects: safeProjects,
    activities: safeActivities,
    rank: safeRank,
    rankScore: clampString(member.rankScore, '15.000', 64),
    topPercent: clampString(member.topPercent, '1,0%', 32),
  };
}

function toFirestoreMemberDoc(
  member: MemberProfile,
  includeActivities = true,
  forceLegacyMinRank = false,
  includeMinutes = true
) {
  const clean = normalizeMemberProfile(member);
  const { activities, minutesTogether, ...rest } = clean;
  const firestoreRank =
    forceLegacyMinRank && clean.rank <= 0 ? MAX_MEMBERS : clean.rank;
  return {
    ...rest,
    rank: firestoreRank,
    ...(includeMinutes && typeof minutesTogether === 'number'
      ? { minutesTogether }
      : {}),
    ...(includeActivities && activities ? { activities } : {}),
    mssv: clean.mssv ?? '',
    visibility: 'public' as const,
    updatedAt: serverTimestamp(),
  };
}

function fromFirestoreMemberDoc(
  data: DocumentData,
  docId: string,
  localFallbackById?: Map<string, MemberProfile>
): MemberProfile | null {
  if (!data || typeof data !== 'object') return null;
  const resolvedId = typeof data.id === 'string' && data.id ? data.id : docId;
  const hasCloudActivities = Array.isArray(data.activities);
  const hasCloudMinutes =
    typeof data.minutesTogether === 'number' && Number.isFinite(data.minutesTogether);
  const localMatch = localFallbackById?.get(resolvedId);
  const cloudDays = Math.round(Number(data.daysTogether) || 0);
  const localMatchesDays =
    localMatch &&
    !LEGACY_DEFAULT_DAYS.has(cloudDays) &&
    typeof localMatch.minutesTogether === 'number' &&
    Math.round(localMatch.minutesTogether / 1440) === cloudDays;
  const candidate = {
    ...(data as Partial<MemberProfile>),
    id: resolvedId,
    ...(hasCloudMinutes
      ? {}
      : localMatchesDays
        ? { minutesTogether: localMatch.minutesTogether }
        : {}),
    ...(hasCloudActivities
      ? {}
      : localMatch?.activities
        ? { activities: localMatch.activities }
        : {}),
  } as MemberProfile;
  return normalizeMemberProfile(candidate);
}

export function subscribeMembersFromFirestore(
  onMembers: (members: MemberProfile[]) => void,
  onSyncStatus?: (status: MembersSyncStatus) => void
): () => void {
  if (!db) {
    onSyncStatus?.('fallback');
    return () => {};
  }

  void testConnection();

  const membersQuery = query(
    collection(db, 'members'),
    where('visibility', '==', 'public'),
    limit(MAX_MEMBERS)
  );

  const unsubscribe = onSnapshot(
    membersQuery,
    (snapshot) => {
      if (snapshot.empty) {
        onSyncStatus?.('cloud-empty');
        return;
      }

      const localById = new Map(loadMembers().map((m) => [m.id, m]));
      const parsed = snapshot.docs
        .map((d) => fromFirestoreMemberDoc(d.data(), d.id, localById))
        .filter((m): m is MemberProfile => m !== null)
        .sort((a, b) => {
          const ar = a.rank > 0 ? a.rank : Number.MAX_SAFE_INTEGER;
          const br = b.rank > 0 ? b.rank : Number.MAX_SAFE_INTEGER;
          if (ar !== br) return ar - br;
          return a.name.localeCompare(b.name, 'vi');
        })
        .slice(0, MAX_MEMBERS);

      if (parsed.length > 0) {
        saveMembers(parsed);
        onMembers(parsed);
        onSyncStatus?.('cloud');
      } else {
        onSyncStatus?.('fallback');
      }
    },
    (error) => {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'members');
      console.warn('Firestore members listener fallback active:', JSON.stringify(info));
      onSyncStatus?.('fallback');
    }
  );

  return unsubscribe;
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && code.includes('permission-denied')) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient permissions');
}

export async function saveMemberToFirestore(
  member: MemberProfile
): Promise<{ member: MemberProfile; activitiesSynced: boolean }> {
  const clean = normalizeMemberProfile(member);
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const firestoreDb = db;
  const path = `members/${clean.id}`;
  const writeAttempt = async (
    includeActivities: boolean,
    forceLegacyMinRank: boolean,
    includeMinutes: boolean
  ) => {
    await setDoc(
      doc(firestoreDb, 'members', clean.id),
      toFirestoreMemberDoc(clean, includeActivities, forceLegacyMinRank, includeMinutes),
      { merge: true }
    );
  };

  try {
    await writeAttempt(true, false, true);
    return { member: clean, activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      const fallbacks: Array<[boolean, boolean, boolean]> = [
        [true, false, false],
        ...(clean.rank <= 0
          ? [
              [true, true, true] as [boolean, boolean, boolean],
              [true, true, false] as [boolean, boolean, boolean],
            ]
          : []),
        [false, clean.rank <= 0, false],
      ];
      for (const [incAct, legRank, incMin] of fallbacks) {
        try {
          await writeAttempt(incAct, legRank, incMin);
          return { member: clean, activitiesSynced: incAct };
        } catch (fallbackError) {
          if (!isPermissionDeniedError(fallbackError)) {
            handleFirestoreError(fallbackError, OperationType.WRITE, path);
          }
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMemberFromFirestore(memberId: string): Promise<void> {
  const cleanId = sanitizeId(memberId);
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const path = `members/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'members', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncMembersBatchToFirestore(
  members: MemberProfile[],
  onlyIds?: string[]
): Promise<{ activitiesSynced: boolean }> {
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const firestoreDb = db;
  const idFilter =
    Array.isArray(onlyIds) && onlyIds.length > 0 ? new Set(onlyIds) : null;
  const bounded = members
    .slice(0, MAX_MEMBERS)
    .filter((m) => !idFilter || idFilter.has(m.id));
  if (bounded.length === 0) {
    return { activitiesSynced: true };
  }

  const commitBatch = async (
    includeActivities: boolean,
    forceLegacyMinRank: boolean,
    includeMinutes: boolean
  ) => {
    const batch = writeBatch(firestoreDb);
    for (const member of bounded) {
      const payload = toFirestoreMemberDoc(
        member,
        includeActivities,
        forceLegacyMinRank,
        includeMinutes
      );
      batch.set(doc(firestoreDb, 'members', payload.id), payload);
    }
    await batch.commit();
  };

  try {
    await commitBatch(true, false, true);
    return { activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      const fallbacks: Array<[boolean, boolean, boolean]> = [
        [true, false, false],
        [true, true, true],
        [true, true, false],
        [false, true, false],
      ];
      for (const [incAct, legRank, incMin] of fallbacks) {
        try {
          await commitBatch(incAct, legRank, incMin);
          return { activitiesSynced: incAct };
        } catch (fallbackError) {
          if (!isPermissionDeniedError(fallbackError)) {
            handleFirestoreError(fallbackError, OperationType.WRITE, 'members');
          }
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, 'members');
  }
}

export async function resetMembersInFirestore(
  currentMembers: MemberProfile[]
): Promise<{ members: MemberProfile[]; activitiesSynced: boolean }> {
  const defaults = resetMembersToDefault();
  if (!db) {
    return { members: defaults, activitiesSynced: false };
  }
  const firestoreDb = db;
  const defaultIds = new Set(defaults.map((m) => m.id));

  const commitReset = async (includeActivities: boolean, includeMinutes: boolean) => {
    const batch = writeBatch(firestoreDb);
    for (const existing of currentMembers) {
      if (!defaultIds.has(existing.id)) {
        batch.delete(doc(firestoreDb, 'members', sanitizeId(existing.id)));
      }
    }
    for (const defMember of defaults) {
      const payload = toFirestoreMemberDoc(defMember, includeActivities, false, includeMinutes);
      batch.set(doc(firestoreDb, 'members', payload.id), payload);
    }
    await batch.commit();
  };

  try {
    await commitReset(true, true);
    return { members: defaults, activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      for (const [incAct, incMin] of [
        [true, false],
        [false, false],
      ] as const) {
        try {
          await commitReset(incAct, incMin);
          return { members: defaults, activitiesSynced: incAct };
        } catch (fallbackError) {
          if (!isPermissionDeniedError(fallbackError)) {
            handleFirestoreError(fallbackError, OperationType.WRITE, 'members');
          }
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, 'members');
  }
}

export interface RosterSyncOutcome {
  nextMembers: MemberProfile[];
  changedIds: string[];
  updatedCount: number;
  addedCount: number;
  renamedSuong: boolean;
}

function isSuongCandidate(name: string): boolean {
  const norm = normalizeVietnameseText(name);
  if (norm === normalizeVietnameseText(SUONG_FULL_NAME)) return true;
  if (norm === 'suong') return true;
  const tokens = norm.split(' ');
  return tokens.includes('suong');
}

export async function fetchMemberByIdFromFirestore(
  memberId: string
): Promise<MemberProfile | null> {
  if (!db) return null;
  const cleanId = sanitizeId(memberId);
  const ref = doc(db, 'members', cleanId);
  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data || data.visibility !== 'public') return null;
    const localById = new Map(loadMembers().map((m) => [m.id, m]));
    return fromFirestoreMemberDoc(data, snap.id, localById);
  } catch (error) {
    const info = buildFirestoreErrorInfo(error, OperationType.GET, `members/${cleanId}`);
    console.warn('Firestore single member fetch fallback active:', JSON.stringify(info));
    return null;
  }
}

export async function fetchMembersSnapshotFromFirestore(): Promise<MemberProfile[]> {
  if (!db) return loadMembers();
  const snap = await getDocs(
    query(
      collection(db, 'members'),
      where('visibility', '==', 'public'),
      limit(MAX_MEMBERS)
    )
  );
  if (snap.empty) return [];
  const localById = new Map(loadMembers().map((m) => [m.id, m]));
  return snap.docs
    .map((d) => fromFirestoreMemberDoc(d.data(), d.id, localById))
    .filter((m): m is MemberProfile => m !== null)
    .sort((a, b) => {
      const ar = a.rank > 0 ? a.rank : Number.MAX_SAFE_INTEGER;
      const br = b.rank > 0 ? b.rank : Number.MAX_SAFE_INTEGER;
      if (ar !== br) return ar - br;
      return a.name.localeCompare(b.name, 'vi');
    })
    .slice(0, MAX_MEMBERS);
}

export async function loadPublicMembersOnceFromFirestore(): Promise<{
  members: MemberProfile[] | null;
  status: MembersSyncStatus;
}> {
  if (!db) {
    return { members: null, status: 'fallback' };
  }
  try {
    const parsed = await fetchMembersSnapshotFromFirestore();
    if (parsed.length === 0) {
      return { members: null, status: 'cloud-empty' };
    }
    saveMembers(parsed);
    return { members: parsed, status: 'cloud' };
  } catch (error) {
    const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'members');
    console.warn('Firestore members one-time fetch fallback active:', JSON.stringify(info));
    return { members: null, status: 'fallback' };
  }
}

export function buildSyncedOfficialRosterMembers(
  existingMembers: MemberProfile[]
): RosterSyncOutcome {
  const suongNorm = normalizeVietnameseText(SUONG_FULL_NAME);
  const usedIds = new Set<string>(existingMembers.map((m) => m.id));

  // Locate existing "La Thị Kiều Sương" or incomplete "Sương"
  const suongMatch =
    existingMembers.find((m) => normalizeVietnameseText(m.name) === suongNorm) ??
    existingMembers.find((m) => isSuongCandidate(m.name)) ??
    null;

  const otherExisting = existingMembers
    .filter((m) => !suongMatch || m.id !== suongMatch.id)
    .sort((a, b) => {
      const ar = a.rank > 0 ? a.rank : Number.MAX_SAFE_INTEGER;
      const br = b.rank > 0 ? b.rank : Number.MAX_SAFE_INTEGER;
      if (ar !== br) return ar - br;
      return a.name.localeCompare(b.name, 'vi');
    });

  const existingOtherNorms = new Set(
    otherExisting.map((m) => normalizeVietnameseText(m.name))
  );

  const missingOtherNames = OFFICIAL_ROSTER_NAMES.filter((name) => {
    const norm = normalizeVietnameseText(name);
    if (norm === suongNorm) return false;
    return !existingOtherNorms.has(norm);
  });

  const suongAlreadyRankOneAndExact = Boolean(
    suongMatch &&
      suongMatch.name.trim() === SUONG_FULL_NAME &&
      suongMatch.rank === 1
  );

  if (suongAlreadyRankOneAndExact && missingOtherNames.length === 0) {
    return {
      nextMembers: existingMembers,
      changedIds: [],
      updatedCount: 0,
      addedCount: 0,
      renamedSuong: false,
    };
  }

  const changedIds = new Set<string>();
  let updatedCount = 0;
  let addedCount = 0;
  let renamedSuong = false;

  const availableSlotsForNew = Math.max(
    0,
    MAX_MEMBERS - (otherExisting.length + 1)
  );
  const namesToAdd = missingOtherNames.slice(0, availableSlotsForNew);
  const finalTotal = Math.min(
    MAX_MEMBERS,
    1 + otherExisting.length + namesToAdd.length
  );

  // 1. La Thị Kiều Sương at Rank #1
  let nextSuong: MemberProfile;
  if (suongMatch) {
    const needsRename = suongMatch.name.trim() !== SUONG_FULL_NAME;
    const needsRankOne = suongMatch.rank !== 1;
    if (needsRename) renamedSuong = true;
    const rankOneTopPercent = formatPositiveTopPercent(0, finalTotal);
    if (needsRename || needsRankOne) {
      updatedCount += 1;
      changedIds.add(suongMatch.id);
    }
    nextSuong = {
      ...suongMatch,
      name: SUONG_FULL_NAME,
      rank: 1,
      topPercent:
        suongMatch.topPercent === UNRANKED_TOP_PERCENT || needsRankOne
          ? rankOneTopPercent
          : suongMatch.topPercent,
    };
  } else {
    nextSuong = createOfficialRosterMember(
      SUONG_FULL_NAME,
      1,
      finalTotal,
      usedIds
    );
    addedCount += 1;
    changedIds.add(nextSuong.id);
  }

  // 2. Existing non-Sương members shifted down cleanly when Sương takes Rank #1
  let shiftedOthers: MemberProfile[];
  if (!suongAlreadyRankOneAndExact) {
    shiftedOthers = otherExisting.map((m, idx) => {
      const targetRank = Math.min(MAX_MEMBERS, idx + 2);
      const nextTopPercent =
        m.topPercent === UNRANKED_TOP_PERCENT
          ? formatPositiveTopPercent(targetRank - 1, finalTotal)
          : m.topPercent;
      if (m.rank !== targetRank || m.topPercent !== nextTopPercent) {
        updatedCount += 1;
        changedIds.add(m.id);
      }
      return {
        ...m,
        rank: targetRank,
        topPercent: nextTopPercent,
      };
    });
  } else {
    shiftedOthers = otherExisting;
  }

  // 3. New members continuing rank sequentially after existing members up to 50
  const maxExistingRank = shiftedOthers.reduce(
    (max, m) => (m.rank > max ? m.rank : max),
    1
  );
  const newMembers: MemberProfile[] = namesToAdd.map((name, idx) => {
    const assignedRank = Math.min(MAX_MEMBERS, maxExistingRank + 1 + idx);
    const created = createOfficialRosterMember(
      name,
      assignedRank,
      finalTotal,
      usedIds
    );
    addedCount += 1;
    changedIds.add(created.id);
    return created;
  });

  const nextMembers = [nextSuong, ...shiftedOthers, ...newMembers].slice(
    0,
    MAX_MEMBERS
  );

  return {
    nextMembers,
    changedIds: Array.from(changedIds),
    updatedCount,
    addedCount,
    renamedSuong,
  };
}

