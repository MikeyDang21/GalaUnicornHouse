import {
  MemberProfile,
  PersonalityTrait,
  ProjectItem,
  UnicornActivityEntry,
  UnicornActivityId,
} from '../types';

export interface UnicornActivityDefinition {
  id: UnicornActivityId;
  title: string;
  slideTitle: string;
  badge?: string;
  description: string;
  rolePlaceholder: string;
  defaultRole: string;
  defaultPoints: number;
  palette: [string, string];
}

export const UNICORN_BASE_SCORE = 15_000;
export const UNICORN_ROLE_BONUS = 1_500;
export const ACTIVITY_POINT_PRESETS = [5_000, 8_000, 12_000] as const;
export const MAX_ACTIVITY_POINTS = 1_000_000;
export const MAX_TOTAL_ACTIVITIES = 30;

export const CUSTOM_ACTIVITY_PALETTES: readonly [string, string][] = [
  ['#38BDF8', '#A855F7'],
  ['#FB7185', '#FDE047'],
  ['#34D399', '#3B82F6'],
  ['#F472B6', '#60A5FA'],
];

export const VIBRANT_PROJECT_TILE_GRADIENTS: readonly [string, string, string][] = [
  ['#FF2E93', '#FF7B00', '#FFE600'],
  ['#00F5D4', '#00BBF9', '#7B2CBF'],
  ['#FF007F', '#8338EC', '#3A86FF'],
  ['#B5FF00', '#00E5A3', '#00B4D8'],
  ['#FF4D6D', '#FF9E00', '#FFE66D'],
  ['#C77DFF', '#F72585', '#4CC9F0'],
  ['#38EF7D', '#00D2FF', '#6A11CB'],
  ['#FF5400', '#FF006E', '#8338EC'],
];

export function getVibrantProjectTileColors(
  projectId: string,
  index = 0
): [string, string, string] {
  const idIndexMap: Record<string, number> = {
    'act-coc-nhap-ngu': 0,
    'act-trung-thu-cho-em': 1,
    'act-on-thi-tieng-anh': 2,
    'act-da-banh-unicorn': 3,
    'act-the-thao-khac': 4,
    'act-nhay-10-nam': 5,
    'act-su-kien-fu20': 6,
    'act-truc-orientation': 7,
  };
  if (projectId in idIndexMap) {
    return VIBRANT_PROJECT_TILE_GRADIENTS[
      (idIndexMap[projectId] + index) % VIBRANT_PROJECT_TILE_GRADIENTS.length
    ];
  }
  let hash = index * 7;
  for (let i = 0; i < projectId.length; i++) {
    hash = (hash * 31 + projectId.charCodeAt(i)) >>> 0;
  }
  return VIBRANT_PROJECT_TILE_GRADIENTS[
    hash % VIBRANT_PROJECT_TILE_GRADIENTS.length
  ];
}

export const UNICORN_ACTIVITIES: UnicornActivityDefinition[] = [
  {
    id: 'coc-nhap-ngu',
    title: 'Cóc Nhập Ngũ 2026',
    slideTitle: 'Cóc Nhập Ngũ 2026',
    badge: 'Sự kiện trọng điểm',
    description: 'Sự kiện trọng điểm gắn kết các thế hệ Nhà Unicorn',
    rolePlaceholder: 'Ban tổ chức, Hậu cần, Media, Chiến sĩ...',
    defaultRole: 'Chiến sĩ Cóc Nhập Ngũ',
    defaultPoints: 12_000,
    palette: ['#F87171', '#FBBF24'],
  },
  {
    id: 'nhay-10-nam',
    title: 'Nhảy kỷ niệm 10 năm Brothers & Sisters',
    slideTitle: 'Nhảy 10 năm Brothers & Sisters',
    badge: 'Sự kiện lớn',
    description: 'Tập luyện & trình diễn kỷ niệm 10 năm Brothers & Sisters',
    rolePlaceholder: 'Dancer chính, Biên đạo, Hậu cần tập luyện, Media...',
    defaultRole: 'Thành viên trình diễn',
    defaultPoints: 10_000,
    palette: ['#A5B4FC', '#EC4899'],
  },
  {
    id: 'su-kien-fu20',
    title: 'Sự kiện FU20 (Kỷ niệm 20 năm FPTU)',
    slideTitle: 'Sự kiện FU20 (20 năm FPTU)',
    description: 'Tham gia nhảy & đồng hành sự kiện kỷ niệm 20 năm FPTU',
    rolePlaceholder: 'Trình diễn, Hỗ trợ sự kiện, Truyền thông, Tham dự nhiệt tình...',
    defaultRole: 'Đồng hành cùng FU20',
    defaultPoints: 8_500,
    palette: ['#FBBF24', '#3B82F6'],
  },
  {
    id: 'truc-orientation',
    title: 'Trực Orientation (Tuần lễ định hướng FPTU)',
    slideTitle: 'Trực Orientation FPTU',
    description: 'Trực sảnh & hỗ trợ tân sinh viên tuần lễ định hướng FPTU',
    rolePlaceholder: 'Đội trưởng trực sảnh, Trực sảnh 4 ngày, Hỗ trợ tân sinh viên...',
    defaultRole: 'Hỗ trợ Tân sinh viên',
    defaultPoints: 8_000,
    palette: ['#3B82F6', '#65A30D'],
  },
  {
    id: 'trung-thu-cho-em',
    title: 'Trung Thu Cho Em (Bán bánh tráng gây quỹ & Thăm cô nhi viện)',
    slideTitle: 'Trung Thu Cho Em',
    description: 'Bán bánh tráng gây quỹ & trao quà cô nhi viện',
    rolePlaceholder: 'Bán bánh tráng NVH Sinh viên, Điều phối quà cô nhi viện...',
    defaultRole: 'Tình nguyện viên gây quỹ',
    defaultPoints: 7_500,
    palette: ['#FCA5A5', '#FBBF24'],
  },
  {
    id: 'on-thi-tieng-anh',
    title: 'Ôn thi Tiếng Anh đầu vào',
    slideTitle: 'Ôn thi Tiếng Anh đầu vào',
    description: 'Hỗ trợ khóa ôn thi Tiếng Anh đầu vào cho thành viên',
    rolePlaceholder: 'Mentor đứng lớp, Soạn tài liệu, Hỗ trợ kỹ thuật...',
    defaultRole: 'Đồng hành Ôn thi Tiếng Anh',
    defaultPoints: 6_500,
    palette: ['#65A30D', '#E0F2FE'],
  },
  {
    id: 'da-banh-unicorn',
    title: 'Hội Thao Brothers & Sisters 2026',
    slideTitle: 'Hội Thao Brothers & Sisters 2026',
    description: 'Thi đấu & cổ vũ Hội Thao truyền thống Brothers & Sisters',
    rolePlaceholder: 'Vận động viên, Cầu thủ, Hậu cần, Cổ động viên cháy hết mình...',
    defaultRole: 'Thành viên Hội Thao Brothers & Sisters',
    defaultPoints: 6_000,
    palette: ['#3B82F6', '#E0F2FE'],
  },
  {
    id: 'the-thao-khac',
    title: 'F-Camp',
    slideTitle: 'F-Camp',
    description: 'Trại tân sinh viên & gắn kết đại gia đình Nhà Unicorn',
    rolePlaceholder: 'Mentor nhà, Ban tổ chức, Hậu cần, Media, Thành viên tham gia...',
    defaultRole: 'Thành viên F-Camp',
    defaultPoints: 5_000,
    palette: ['#D9F99D', '#65A30D'],
  },
];

export const FIXED_ACTIVITY_IDS = new Set<string>(
  UNICORN_ACTIVITIES.map((d) => d.id)
);

export function isCustomActivityId(id: string): boolean {
  return !FIXED_ACTIVITY_IDS.has(id);
}

export function getCustomActivityPalette(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_ACTIVITY_PALETTES[hash % CUSTOM_ACTIVITY_PALETTES.length];
}

export function createCustomActivityEntry(
  title = '',
  defaultPoints = 5_000
): UnicornActivityEntry {
  const suffix = `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  return {
    id: `custom-${suffix}`,
    title: title.slice(0, 160),
    participated: true,
    role: '',
    points: clampActivityPoints(defaultPoints),
  };
}

export const UNICORN_TRAIT_LABELS = [
  'Nhiệt huyết & Lăn xả',
  'Tài năng & Sẻ chia',
  'Năng lượng & Gắn kết',
] as const;

export function formatScoreNumber(score: number): string {
  const safe = Math.max(0, Math.round(score));
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function stripScoreImpact(impact?: string): string {
  if (!impact) return '';
  return impact
    .replace(
      /(?:\(\s*(?:\+?\s*\d[\d.,]*\s*đ|\+\s*\d[\d.,]*\s*điểm)\s*\)|(?:^|[\s·])\s*(?:\+?\s*\d[\d.,]*\s*đ|\+\s*\d[\d.,]*\s*điểm)(?=$|[\s·,;)|/!?]))/gi,
      ' '
    )
    .replace(/^\s*·\s*|\s*·\s*$/g, '')
    .replace(/(\s*·\s*){2,}/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parseScoreNumber(formatted: string | number | undefined): number {
  if (typeof formatted === 'number' && Number.isFinite(formatted)) {
    return Math.max(0, Math.round(formatted));
  }
  if (typeof formatted !== 'string') return UNICORN_BASE_SCORE;
  const digits = formatted.replace(/[^\d]/g, '');
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : UNICORN_BASE_SCORE;
}

export function clampActivityPoints(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(MAX_ACTIVITY_POINTS, Math.max(0, Math.round(num)));
}

function getLegacyActivityPoints(entry: UnicornActivityEntry): number {
  let base = 0;
  switch (entry.id) {
    case 'coc-nhap-ngu':
      base = entry.level === 'core' ? 12_000 : 8_500;
      break;
    case 'nhay-10-nam':
      base = 10_000;
      break;
    case 'su-kien-fu20':
      base = 8_500;
      break;
    case 'truc-orientation': {
      const days = Math.min(14, Math.max(0, Math.round(Number(entry.days ?? 0) || 0)));
      base = days * 2_500;
      break;
    }
    case 'trung-thu-cho-em':
      base = 7_500;
      break;
    case 'on-thi-tieng-anh':
      base = 6_500;
      break;
    case 'da-banh-unicorn':
      base = 6_000;
      break;
    case 'the-thao-khac':
      base = 5_000;
      break;
  }
  const roleBonus = entry.role.trim().length > 0 ? UNICORN_ROLE_BONUS : 0;
  return base + roleBonus;
}

export function createDefaultActivities(): UnicornActivityEntry[] {
  return UNICORN_ACTIVITIES.map((def) => ({
    id: def.id,
    participated: false,
    role: '',
    points: def.defaultPoints,
  }));
}

export function normalizeActivities(
  raw?: UnicornActivityEntry[]
): UnicornActivityEntry[] {
  const byId = new Map<string, UnicornActivityEntry>();
  const customRaw: UnicornActivityEntry[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item.id === 'string') {
        if (FIXED_ACTIVITY_IDS.has(item.id)) {
          byId.set(item.id, item);
        } else {
          customRaw.push(item);
        }
      }
    }
  }

  const fixedNormalized: UnicornActivityEntry[] = UNICORN_ACTIVITIES.map((def) => {
    const found = byId.get(def.id);
    const participated = Boolean(found?.participated);
    const role = typeof found?.role === 'string' ? found.role.slice(0, 120) : '';
    const imageUrl =
      typeof found?.imageUrl === 'string' && found.imageUrl.length <= 145_000
        ? found.imageUrl
        : undefined;

    const hasCustomPoints =
      typeof found?.points === 'number' && Number.isFinite(found.points);
    const resolvedPoints = hasCustomPoints
      ? clampActivityPoints(found!.points)
      : participated && found
        ? getLegacyActivityPoints({
            id: def.id,
            participated: true,
            role,
            level: found.level,
            days: found.days,
          })
        : def.defaultPoints;

    return {
      id: def.id,
      participated,
      role,
      points: resolvedPoints,
      ...(found?.level === 'core' || found?.level === 'participant'
        ? { level: found.level }
        : {}),
      ...(typeof found?.days === 'number' && Number.isFinite(found.days)
        ? { days: Math.min(14, Math.max(0, Math.round(found.days))) }
        : {}),
      ...(imageUrl ? { imageUrl } : {}),
    };
  });

  const seenCustomIds = new Set<string>();
  const customNormalized: UnicornActivityEntry[] = [];
  const maxCustom = Math.max(0, MAX_TOTAL_ACTIVITIES - fixedNormalized.length);

  for (let i = 0; i < customRaw.length && customNormalized.length < maxCustom; i++) {
    const item = customRaw[i];
    const cleanId =
      item.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || `custom-${i + 1}`;
    if (FIXED_ACTIVITY_IDS.has(cleanId) || seenCustomIds.has(cleanId)) continue;
    seenCustomIds.add(cleanId);

    const title = typeof item.title === 'string' ? item.title.slice(0, 160) : '';
    const role = typeof item.role === 'string' ? item.role.slice(0, 120) : '';
    const participated = Boolean(item.participated);
    const points =
      typeof item.points === 'number' && Number.isFinite(item.points)
        ? clampActivityPoints(item.points)
        : 5_000;
    const imageUrl =
      typeof item.imageUrl === 'string' && item.imageUrl.length <= 145_000
        ? item.imageUrl
        : undefined;

    customNormalized.push({
      id: cleanId,
      title,
      participated,
      role,
      points,
      ...(imageUrl ? { imageUrl } : {}),
    });
  }

  return [...fixedNormalized, ...customNormalized];
}

export function getActivityPoints(entry: UnicornActivityEntry): number {
  if (!entry.participated) return 0;
  if (typeof entry.points === 'number' && Number.isFinite(entry.points)) {
    return clampActivityPoints(entry.points);
  }
  if (isCustomActivityId(entry.id)) {
    return 0;
  }
  return getLegacyActivityPoints(entry);
}

export interface ActivityCalculationResult {
  totalScore: number;
  formattedScore: string;
  participatedCount: number;
  backTraits: PersonalityTrait[];
  projects: ProjectItem[];
}

export const DEFAULT_UNICORN_ROLE = 'Thành viên trong nhà';
export const DEFAULT_UNICORN_GROUP = 'Unicorn House 2026';

const LEGACY_CORPORATE_ROLES = new Set([
  'lead product designer',
  'staff frontend engineer',
  'growth & brand lead',
  'ai systems engineer',
  'product manager',
  'motion & 3d designer',
  'unicorn builder',
  'unicorn member',
  'member',
]);

const LEGACY_CORPORATE_GROUPS = new Set([
  'product & design',
  'engineering',
  'growth & brand',
  'data & ai',
  'nhà unicorn',
  'unicorn house',
]);

export function deriveUnicornTitle(rawActivities?: UnicornActivityEntry[]): string {
  const activities = normalizeActivities(rawActivities);
  const byId = new Map(activities.map((a) => [a.id, a]));

  const coc = byId.get('coc-nhap-ngu');
  if (coc?.participated && getActivityPoints(coc) >= 11_000) return 'Chiến sĩ Cóc Nhập Ngũ';

  const nhay = byId.get('nhay-10-nam');
  if (nhay?.participated) return 'Dancer 10 Năm B&S';

  const tiengAnh = byId.get('on-thi-tieng-anh');
  if (tiengAnh?.participated) return 'Mentor trong nhà';

  if (coc?.participated) return 'Chiến sĩ Cóc Nhập Ngũ';

  const ori = byId.get('truc-orientation');
  if (ori?.participated) return 'Đội ngũ Orientation Unicorn';

  const trungThu = byId.get('trung-thu-cho-em');
  if (trungThu?.participated) return 'Trái tim Trung Thu Unicorn';

  const fu20 = byId.get('su-kien-fu20');
  if (fu20?.participated) return 'Dấu ấn FU20 Unicorn';

  const hoiThao = byId.get('da-banh-unicorn');
  if (hoiThao?.participated) return 'Tuyển thủ Hội Thao B&S';

  const fcamp = byId.get('the-thao-khac');
  if (fcamp?.participated) return 'Thành viên F-Camp Unicorn';

  return DEFAULT_UNICORN_ROLE;
}

export function sanitizeUnicornIdentity(
  rawRole: unknown,
  rawDepartment: unknown,
  activities?: UnicornActivityEntry[]
): { role: string; department: string } {
  const roleStr = typeof rawRole === 'string' ? rawRole.trim() : '';
  const deptStr = typeof rawDepartment === 'string' ? rawDepartment.trim() : '';

  const needsRoleUpgrade =
    !roleStr || LEGACY_CORPORATE_ROLES.has(roleStr.toLowerCase());
  const needsDeptUpgrade =
    !deptStr || LEGACY_CORPORATE_GROUPS.has(deptStr.toLowerCase());

  const normalizedRole = roleStr
    .replace(/nhà\s+unicorn/gi, 'trong nhà')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    role: needsRoleUpgrade ? deriveUnicornTitle(activities) : normalizedRole,
    department: needsDeptUpgrade ? DEFAULT_UNICORN_GROUP : deptStr,
  };
}

export function calculateFromActivities(
  rawActivities: UnicornActivityEntry[] | undefined,
  memberContext: Pick<MemberProfile, 'role' | 'department'>
): ActivityCalculationResult {
  const activities = normalizeActivities(rawActivities);
  const byId = new Map(activities.map((a) => [a.id, a]));

  let activityPointsSum = 0;
  let participatedCount = 0;

  for (const act of activities) {
    if (act.participated) {
      participatedCount += 1;
      activityPointsSum += getActivityPoints(act);
    }
  }

  const totalScore = UNICORN_BASE_SCORE + activityPointsSum;
  const formattedScore = formatScoreNumber(totalScore);

  const customParticipated = activities.filter(
    (a) => a.participated && isCustomActivityId(a.id)
  );
  const customBoost = customParticipated.reduce(
    (acc, act) => acc + Math.min(3, Math.max(1, getActivityPoints(act) / 5000)),
    0
  );

  // 1. Nhiệt huyết & Lăn xả (Cóc Nhập Ngũ + Trực Orientation + FU20 + hoạt động thêm) -> 82..99
  const coc = byId.get('coc-nhap-ngu');
  const ori = byId.get('truc-orientation');
  const fu20 = byId.get('su-kien-fu20');
  let rawEnthusiasm = customBoost * 0.45;
  if (coc?.participated) {
    const pts = getActivityPoints(coc);
    rawEnthusiasm += pts >= 11_000 ? 7 : Math.max(4, Math.min(7, pts / 1800));
    if (coc.role.trim()) rawEnthusiasm += 0.5;
  }
  if (ori?.participated) {
    const pts = getActivityPoints(ori);
    rawEnthusiasm += Math.min(7, Math.max(2, pts / 3500));
    if (ori.role.trim()) rawEnthusiasm += 0.5;
  }
  if (fu20?.participated) {
    const pts = getActivityPoints(fu20);
    rawEnthusiasm += Math.min(5, Math.max(3, pts / 2200));
    if (fu20.role.trim()) rawEnthusiasm += 0.5;
  }
  const scoreEnthusiasm = Math.min(
    99,
    Math.max(82, Math.round(82 + (rawEnthusiasm / 18.5) * 17))
  );

  // 2. Tài năng & Sẻ chia (Nhảy 10 năm + Trung Thu + Ôn thi Tiếng Anh + hoạt động thêm) -> 84..99
  const nhay = byId.get('nhay-10-nam');
  const trungThu = byId.get('trung-thu-cho-em');
  const tiengAnh = byId.get('on-thi-tieng-anh');
  let rawTalent = customBoost * 0.45;
  if (nhay?.participated) {
    rawTalent += Math.min(7, Math.max(4, getActivityPoints(nhay) / 2000));
    if (nhay.role.trim()) rawTalent += 0.5;
  }
  if (trungThu?.participated) {
    rawTalent += Math.min(6, Math.max(3.5, getActivityPoints(trungThu) / 1800));
    if (trungThu.role.trim()) rawTalent += 0.5;
  }
  if (tiengAnh?.participated) {
    rawTalent += Math.min(5, Math.max(3, getActivityPoints(tiengAnh) / 1800));
    if (tiengAnh.role.trim()) rawTalent += 0.5;
  }
  const scoreTalent = Math.min(
    99,
    Math.max(84, Math.round(84 + (rawTalent / 16.5) * 15))
  );

  // 3. Năng lượng & Gắn kết (Hội Thao B&S + F-Camp + Tổng số sự kiện góp mặt) -> 85..99
  const daBanh = byId.get('da-banh-unicorn');
  const theThao = byId.get('the-thao-khac');
  let rawEnergy = participatedCount * 1.0 + customBoost * 0.35;
  if (daBanh?.participated) {
    rawEnergy += Math.min(5.5, Math.max(3.5, getActivityPoints(daBanh) / 1600));
    if (daBanh.role.trim()) rawEnergy += 0.5;
  }
  if (theThao?.participated) {
    rawEnergy += Math.min(4.5, Math.max(3, getActivityPoints(theThao) / 1600));
    if (theThao.role.trim()) rawEnergy += 0.5;
  }
  const scoreEnergy = Math.min(
    99,
    Math.max(85, Math.round(85 + (rawEnergy / 16.0) * 14))
  );

  const backTraits: PersonalityTrait[] = [
    { label: UNICORN_TRAIT_LABELS[0], score: scoreEnthusiasm },
    { label: UNICORN_TRAIT_LABELS[1], score: scoreTalent },
    { label: UNICORN_TRAIT_LABELS[2], score: scoreEnergy },
  ];

  // Sync top participated activities (fixed + custom) into Slide 4 projects (up to 5)
  const defById = new Map(UNICORN_ACTIVITIES.map((d) => [d.id, d]));
  const participatedItems = activities
    .filter((a) => a.participated)
    .map((a) => ({
      entry: a,
      def: defById.get(a.id),
      points: getActivityPoints(a),
    }))
    .sort((a, b) => b.points - a.points);

  const syncedProjects: ProjectItem[] = participatedItems
    .slice(0, 5)
    .map(({ entry, def }) => {
      const slideTitle =
        def?.slideTitle ??
        (entry.title?.trim() || 'Hoạt động Nhà Unicorn 2026');
      const displayRole =
        entry.role.trim() || def?.defaultRole || 'Thành viên tham gia';
      const palette = def?.palette ?? getCustomActivityPalette(entry.id);

      return {
        id: `act-${entry.id}`,
        name: slideTitle,
        role: displayRole,
        impact: '',
        palette,
        ...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {}),
      };
    });

  // Pad to at least 3 meaningful milestones if member participated in < 3 events
  const fallbackMilestones: ProjectItem[] = [
    {
      id: 'milestone-unicorn-family',
      name: 'Đồng hành cùng Đại gia đình Unicorn 2026',
      role: memberContext.role || DEFAULT_UNICORN_ROLE,
      impact: 'Gắn kết & lan tỏa năng lượng tích cực',
      palette: ['#FCA5A5', '#FBBF24'],
    },
    {
      id: 'milestone-fptu-memories',
      name: 'Khoảnh khắc Thanh xuân FPTU 2026',
      role: memberContext.department || DEFAULT_UNICORN_GROUP,
      impact: 'Lưu giữ kỷ niệm đáng nhớ cùng đồng đội',
      palette: ['#A5B4FC', '#3B82F6'],
    },
    {
      id: 'milestone-unicorn-2027',
      name: 'Hành trình Trưởng thành Unicorn 2026',
      role: DEFAULT_UNICORN_ROLE,
      impact: 'Sẵn sàng bứt phá năm mới 2027',
      palette: ['#65A30D', '#E0F2FE'],
    },
  ];

  for (let i = 0; syncedProjects.length < 3 && i < fallbackMilestones.length; i++) {
    syncedProjects.push(fallbackMilestones[i]);
  }

  return {
    totalScore,
    formattedScore,
    participatedCount,
    backTraits,
    projects: syncedProjects.slice(0, 5),
  };
}

/**
 * Returns ALL participated events/activities for Wrapped Slide 4 & export,
 * while member.projects stays capped at 5 for Firestore rule compatibility and the Top 1-5 poster.
 */
export function getAllParticipatedProjects(member: MemberProfile): ProjectItem[] {
  const activities = normalizeActivities(member.activities);
  const defById = new Map(UNICORN_ACTIVITIES.map((d) => [d.id, d]));
  const participatedItems = activities
    .filter((a) => a.participated)
    .map((a) => ({
      entry: a,
      def: defById.get(a.id),
      points: getActivityPoints(a),
    }))
    .sort((a, b) => b.points - a.points);

  if (participatedItems.length === 0) {
    return member.projects;
  }

  const projectImageById = new Map(
    member.projects
      .filter((p) => Boolean(p.imageUrl))
      .map((p) => [p.id, p.imageUrl!])
  );

  return participatedItems.map(({ entry, def }) => {
    const slideTitle =
      def?.slideTitle ??
      (entry.title?.trim() || 'Hoạt động Nhà Unicorn 2026');
    const displayRole =
      entry.role.trim() || def?.defaultRole || 'Thành viên tham gia';
    const palette = def?.palette ?? getCustomActivityPalette(entry.id);
    const projId = `act-${entry.id}`;
    const resolvedImage = entry.imageUrl || projectImageById.get(projId);

    return {
      id: projId,
      name: slideTitle,
      role: displayRole,
      impact: '',
      palette,
      ...(resolvedImage ? { imageUrl: resolvedImage } : {}),
    };
  });
}

export function applyActivitySyncToMember(member: MemberProfile): MemberProfile {
  const activities = normalizeActivities(member.activities);
  const calc = calculateFromActivities(activities, member);
  const identity = sanitizeUnicornIdentity(member.role, member.department, activities);

  return {
    ...member,
    role: identity.role,
    department: identity.department,
    activities,
    rankScore: calc.formattedScore,
    projects: calc.projects,
    personality: {
      ...member.personality,
      energyScoreValue: calc.formattedScore,
      backTraits: calc.backTraits,
    },
  };
}

export function formatPositiveTopPercent(rankIndex: number, totalCount: number): string {
  if (totalCount <= 1 || rankIndex <= 0) return '0,5%';
  const ratio = rankIndex / Math.max(totalCount - 1, 1);
  const rawPct = 0.5 + ratio * 14.5; // 0.5% .. 15%
  if (rawPct >= 10) {
    const rounded = Math.round(rawPct);
    return `${rounded}%`;
  }
  const oneDecimal = Math.round(rawPct * 10) / 10;
  return `${String(oneDecimal).replace('.', ',')}%`;
}

export function isSuongLeader(
  member: Pick<MemberProfile, 'id' | 'name'>
): boolean {
  const normName = member.name
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  return (
    normName === 'la thi kieu suong' ||
    normName === 'chi suong' ||
    member.id === 'la-thi-kieu-suong'
  );
}

export function rebalanceManualMemberRank(
  members: MemberProfile[],
  updatedMember: MemberProfile
): { nextList: MemberProfile[]; changedIds: string[] } {
  const prev = members.find((m) => m.id === updatedMember.id);
  const hasCollision =
    updatedMember.rank > 0 &&
    members.some((m) => m.id !== updatedMember.id && m.rank === updatedMember.rank);
  const rankChanged = updatedMember.rank > 0 && updatedMember.rank !== prev?.rank;

  if (!hasCollision && !rankChanged) {
    return {
      nextList: members.map((m) =>
        m.id === updatedMember.id ? updatedMember : m
      ),
      changedIds: [updatedMember.id],
    };
  }

  const otherRanked = members
    .filter((m) => m.id !== updatedMember.id && m.rank > 0)
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      const aSuong = isSuongLeader(a);
      const bSuong = isSuongLeader(b);
      if (aSuong !== bSuong) return aSuong ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });

  const targetIdx = Math.min(
    otherRanked.length,
    Math.max(0, updatedMember.rank - 1)
  );
  const orderedRanked = [...otherRanked];
  orderedRanked.splice(targetIdx, 0, updatedMember);

  const totalRanked = orderedRanked.length;
  const userCustomizedTopPercent =
    Boolean(prev) &&
    updatedMember.topPercent !== prev!.topPercent &&
    updatedMember.topPercent !== 'Chưa xếp';

  const updatedRankedById = new Map<string, MemberProfile>();
  orderedRanked.forEach((m, idx) => {
    const nextRank = Math.min(50, idx + 1);
    const nextTopPercent =
      m.id === updatedMember.id && userCustomizedTopPercent
        ? m.topPercent
        : formatPositiveTopPercent(idx, totalRanked);
    updatedRankedById.set(m.id, {
      ...m,
      rank: nextRank,
      topPercent: nextTopPercent,
    });
  });

  const changedIds = new Set<string>([updatedMember.id]);
  const nextList = members.map((m) => {
    const updated = updatedRankedById.get(m.id);
    if (!updated) return m;
    if (
      m.id === updatedMember.id ||
      updated.rank !== m.rank ||
      updated.topPercent !== m.topPercent
    ) {
      changedIds.add(m.id);
    }
    return updated;
  });

  return { nextList, changedIds: Array.from(changedIds) };
}

export function rankAndScoreAllMembers(members: MemberProfile[]): MemberProfile[] {
  const recalculated = members.map((m, originalIdx) => {
    const synced = applyActivitySyncToMember(m);
    const numericScore = parseScoreNumber(synced.rankScore);
    const participatedCount = (synced.activities || []).filter((a) => a.participated).length;
    return {
      member: synced,
      isLeader: isSuongLeader(synced),
      numericScore,
      participatedCount,
      originalIdx,
    };
  });

  recalculated.sort((a, b) => {
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
    if (b.numericScore !== a.numericScore) return b.numericScore - a.numericScore;
    if (b.participatedCount !== a.participatedCount) {
      return b.participatedCount - a.participatedCount;
    }
    const bMins = b.member.minutesTogether ?? b.member.daysTogether * 1440;
    const aMins = a.member.minutesTogether ?? a.member.daysTogether * 1440;
    if (bMins !== aMins) {
      return bMins - aMins;
    }
    return a.originalIdx - b.originalIdx;
  });

  const total = recalculated.length;
  return recalculated.map((item, idx) => ({
    ...item.member,
    rank: Math.min(50, idx + 1),
    topPercent: formatPositiveTopPercent(idx, total),
  }));
}
