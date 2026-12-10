import {
  DocumentData,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MAX_MEMBERS, MemberProfile, UnicornActivityEntry } from '../types';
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
  normalizeActivities,
  rankAndScoreAllMembers,
  sanitizeUnicornIdentity,
} from '../utils/unicornScoring';

const STORAGE_KEY = 'unicorn_wrapped_2026_members_v1';
export const UNRANKED_TOP_PERCENT = 'Chưa xếp';
export const DEFAULT_MEMBER_DAYS = 165;
export const DEFAULT_MEMBER_MINUTES = 237_600;
const LEGACY_DEFAULT_DAYS = new Set([120, 132, 148, 162, 186, 195, 214]);

export function formatMemberNumber(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('vi-VN');
}

export function getMemberMinutes(
  member: Pick<MemberProfile, 'daysTogether' | 'minutesTogether'>
): number {
  const rawMinutes = Number(member.minutesTogether);
  if (Number.isFinite(rawMinutes) && rawMinutes >= 0) {
    return Math.min(52_704_000, Math.round(rawMinutes));
  }
  const safeDays = Math.min(3660, Math.max(0, Math.round(Number(member.daysTogether) || 0)));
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

function buildSeedActivities(
  overrides: Array<Partial<UnicornActivityEntry> & { id: UnicornActivityEntry['id'] }>
): UnicornActivityEntry[] {
  const map = new Map(overrides.map((o) => [o.id, o]));
  return createDefaultActivities().map((base) => {
    const ov = map.get(base.id);
    if (!ov) return base;
    return {
      ...base,
      ...ov,
      participated: ov.participated ?? true,
    };
  });
}

const RAW_DEFAULT_MEMBERS: MemberProfile[] = [
  {
    id: 'minh-anh',
    name: 'Minh Anh',
    mssv: 'UNI202601',
    role: 'Dancer 10 Năm B&S',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 1,
    avatarPalette: ['#FCA5A5', '#3B82F6', '#FBBF24'],
    introHeadline: '2026 là năm bạn tỏa sáng hết mình cùng Unicorn',
    introSubline: 'Từ những buổi tập xuyên tối đến 5 dấu ấn rực rỡ nhất năm.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Vượt qua 84% đồng đội về độ bền bỉ trong mọi mùa sự kiện.',
    personality: {
      archetype: 'Kiến Trúc Sư Ánh Sáng',
      code: 'UNI-03',
      tagline: 'Biến mọi khoảnh khắc sân khấu thành kỷ niệm rực rỡ nhất.',
      topTraitLabel: '% TOP SÁNG TẠO',
      topTraitValue: '0,6%',
      energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
      energyScoreValue: '67.773',
      badgeText: 'ĐỒNG HÀNH',
      quote: 'Chi tiết nhỏ tạo nên cảm xúc lớn — và cảm xúc là thứ giữ người ta ở lại.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 96 },
        { label: 'Năng lượng & Độ mặn', score: 94 },
        { label: 'Gắn kết đồng đội', score: 98 },
      ],
    },
    projects: [
      {
        id: 'act-coc-nhap-ngu',
        name: 'Cóc Nhập Ngũ 2026',
        role: 'Media & Thiết kế ấn phẩm',
        impact: 'Nòng cốt +13.500đ',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'act-nhay-10-nam',
        name: 'Nhảy 10 năm Brothers & Sisters',
        role: 'Dancer chính',
        impact: '+11.500 điểm',
        palette: ['#A5B4FC', '#EC4899'],
      },
      {
        id: 'act-su-kien-fu20',
        name: 'Sự kiện FU20 (20 năm FPTU)',
        role: 'Hỗ trợ sự kiện & Hình ảnh',
        impact: '+10.000 điểm',
        palette: ['#FBBF24', '#3B82F6'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'coc-nhap-ngu', level: 'core', role: 'Media & Thiết kế ấn phẩm' },
      { id: 'nhay-10-nam', role: 'Dancer chính' },
      { id: 'su-kien-fu20', role: 'Hỗ trợ sự kiện & Hình ảnh' },
      { id: 'truc-orientation', days: 5, role: 'Hỗ trợ tân sinh viên' },
      { id: 'trung-thu-cho-em', role: 'Bán bánh tráng NVH Sinh viên' },
    ]),
    rank: 3,
    rankScore: '67.773',
    topPercent: '0,6%',
  },
  {
    id: 'hoang-nam',
    name: 'Hoàng Nam',
    mssv: 'UNI202602',
    role: 'Chiến sĩ Cóc Nhập Ngũ',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 2,
    avatarPalette: ['#A5B4FC', '#65A30D', '#F87171'],
    introHeadline: 'Nhiệt huyết hết mình, có mặt ở mọi mặt trận Unicorn',
    introSubline: 'Mỗi sự kiện 2026 đều mang đậm dấu ấn lăn xả của bạn.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Luôn có mặt ở mọi cột mốc quan trọng nhất của đại gia đình.',
    personality: {
      archetype: 'Phù Thủy 60FPS',
      code: 'UNI-01',
      tagline: 'Không có animation nào giật lag khi đi qua đôi tay bạn.',
      topTraitLabel: '% TOP HIỆU NĂNG',
      topTraitValue: '0,3%',
      energyScoreLabel: 'ĐIỂM ĐÓNG GÓP',
      energyScoreValue: '84.120',
      badgeText: 'XUẤT SẮC',
      quote: 'Tối ưu từng mili-giây để người dùng cảm nhận sự mượt mà vô hình.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 97 },
        { label: 'Năng lượng & Độ mặn', score: 92 },
        { label: 'Gắn kết đồng đội', score: 95 },
      ],
    },
    projects: [
      {
        id: 'act-truc-orientation',
        name: 'Trực Orientation FPTU',
        role: 'Đội trưởng trực sảnh',
        impact: '10 ngày trực +26.500đ',
        palette: ['#3B82F6', '#65A30D'],
      },
      {
        id: 'act-coc-nhap-ngu',
        name: 'Cóc Nhập Ngũ 2026',
        role: 'Ban tổ chức',
        impact: 'Nòng cốt +13.500đ',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'act-nhay-10-nam',
        name: 'Nhảy 10 năm Brothers & Sisters',
        role: 'Dancer chính',
        impact: '+11.500 điểm',
        palette: ['#A5B4FC', '#EC4899'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'coc-nhap-ngu', level: 'core', role: 'Ban tổ chức' },
      { id: 'nhay-10-nam', role: 'Dancer chính' },
      { id: 'su-kien-fu20', role: 'Trình diễn sân khấu' },
      { id: 'truc-orientation', days: 10, role: 'Đội trưởng trực sảnh' },
      { id: 'on-thi-tieng-anh', role: 'Mentor đứng lớp' },
      { id: 'da-banh-unicorn', role: 'Vận động viên thi đấu' },
      { id: 'the-thao-khac', role: 'Mentor dẫn dắt nhà' },
    ]),
    rank: 1,
    rankScore: '84.120',
    topPercent: '0,3%',
  },
  {
    id: 'thao-vy',
    name: 'Thảo Vy',
    mssv: 'UNI202603',
    role: 'Thủ lĩnh Truyền lửa Unicorn',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 3,
    avatarPalette: ['#FBBF24', '#FCA5A5', '#3B82F6'],
    introHeadline: 'Người truyền lửa của mọi chiến dịch nhà Unicorn',
    introSubline: '2026 chứng kiến sự gắn kết và năng lượng bùng nổ từ bạn.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Giữ vững phong độ rực cháy suốt 4 quý liên tiếp.',
    personality: {
      archetype: 'Ngọn Hải Đăng Chiến Lược',
      code: 'UNI-02',
      tagline: 'Luôn lan tỏa năng lượng tích cực trước khi đám đông kịp nhận ra.',
      topTraitLabel: '% TOP TĂNG TRƯỞNG',
      topTraitValue: '0,5%',
      energyScoreLabel: 'CHỈ SỐ LAN TỎA',
      energyScoreValue: '75.490',
      badgeText: 'DẪN ĐẦU',
      quote: 'Một câu chuyện hay đủ sức biến từng hoạt động thành kỷ niệm chung.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 98 },
        { label: 'Năng lượng & Độ mặn', score: 96 },
        { label: 'Gắn kết đồng đội', score: 97 },
      ],
    },
    projects: [
      {
        id: 'act-coc-nhap-ngu',
        name: 'Cóc Nhập Ngũ 2026',
        role: 'Trưởng ban Truyền thông',
        impact: 'Nòng cốt +13.500đ',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'act-nhay-10-nam',
        name: 'Nhảy 10 năm Brothers & Sisters',
        role: 'Biên đạo & Dancer',
        impact: '+11.500 điểm',
        palette: ['#A5B4FC', '#EC4899'],
      },
      {
        id: 'act-su-kien-fu20',
        name: 'Sự kiện FU20 (20 năm FPTU)',
        role: 'Truyền thông sự kiện',
        impact: '+10.000 điểm',
        palette: ['#FBBF24', '#3B82F6'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'coc-nhap-ngu', level: 'core', role: 'Trưởng ban Truyền thông' },
      { id: 'nhay-10-nam', role: 'Biên đạo & Dancer' },
      { id: 'su-kien-fu20', role: 'Truyền thông sự kiện' },
      { id: 'truc-orientation', days: 7, role: 'Hỗ trợ tân sinh viên' },
      { id: 'trung-thu-cho-em', role: 'Điều phối quà cô nhi viện' },
    ]),
    rank: 2,
    rankScore: '75.490',
    topPercent: '0,5%',
  },
  {
    id: 'khanh-duy',
    name: 'Khánh Duy',
    mssv: 'UNI202604',
    role: 'Mentor Nhà Unicorn',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 4,
    avatarPalette: ['#65A30D', '#E0F2FE', '#3B82F6'],
    introHeadline: 'Tư duy sắc bén, giải mã mọi dữ liệu',
    introSubline: 'Bạn đã biến những mô hình phức tạp thành công cụ thiết thực mỗi ngày.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Bền bỉ tối ưu từng pipeline từ tháng 1 đến tháng 12.',
    personality: {
      archetype: 'Nhà Giả Kim Dữ Liệu',
      code: 'UNI-04',
      tagline: 'Đằng sau mọi quyết định chuẩn xác là mô hình bạn âm thầm tinh luyện.',
      topTraitLabel: '% TOP CHÍNH XÁC',
      topTraitValue: '0,8%',
      energyScoreLabel: 'CHỈ SỐ ĐỘT PHÁ',
      energyScoreValue: '62.880',
      badgeText: 'TINH ANH',
      quote: 'Dữ liệu không bao giờ nói dối nếu ta biết lắng nghe đúng cách.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 93 },
        { label: 'Năng lượng & Độ mặn', score: 91 },
        { label: 'Gắn kết đồng đội', score: 95 },
      ],
    },
    projects: [
      {
        id: 'act-truc-orientation',
        name: 'Trực Orientation FPTU',
        role: 'Hỗ trợ tân sinh viên',
        impact: '4 ngày trực +11.500đ',
        palette: ['#3B82F6', '#65A30D'],
      },
      {
        id: 'act-coc-nhap-ngu',
        name: 'Cóc Nhập Ngũ 2026',
        role: 'Hậu cần & Kỹ thuật',
        impact: 'Tham gia +10.000đ',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'act-su-kien-fu20',
        name: 'Sự kiện FU20 (20 năm FPTU)',
        role: 'Hỗ trợ kỹ thuật',
        impact: '+10.000 điểm',
        palette: ['#FBBF24', '#3B82F6'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'coc-nhap-ngu', level: 'participant', role: 'Hậu cần & Kỹ thuật' },
      { id: 'su-kien-fu20', role: 'Hỗ trợ kỹ thuật' },
      { id: 'truc-orientation', days: 4, role: 'Hỗ trợ tân sinh viên' },
      { id: 'on-thi-tieng-anh', role: 'Soạn tài liệu & Mentor' },
      { id: 'da-banh-unicorn', role: 'Thành viên đội thi đấu' },
    ]),
    rank: 4,
    rankScore: '62.880',
    topPercent: '0,8%',
  },
  {
    id: 'ngoc-linh',
    name: 'Ngọc Linh',
    mssv: 'UNI202605',
    role: 'Điều phối Nhà Unicorn',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 5,
    avatarPalette: ['#F87171', '#A5B4FC', '#FBBF24'],
    introHeadline: 'Nhịp cầu giữ mọi thành viên luôn gắn kết cùng nhau',
    introSubline: 'Không một hoạt động nào trượt nhịp khi có bạn điều phối.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Hoàn thành trọn vẹn các cột mốc trọng tâm trong năm 2026.',
    personality: {
      archetype: 'Nhạc Trưởng Nhịp Điệu',
      code: 'UNI-05',
      tagline: 'Giữ sự bình tĩnh cho cả nhà ngay cả trong những tuần cao điểm nhất.',
      topTraitLabel: '% TOP ĐIỀU PHỐI',
      topTraitValue: '1,0%',
      energyScoreLabel: 'CHỈ SỐ HIỆU QUẢ',
      energyScoreValue: '59.340',
      badgeText: 'VỮNG VÀNG',
      quote: 'Đi nhanh là nhờ cá nhân, nhưng đi xa là nhờ đồng đội hiểu nhau.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 96 },
        { label: 'Năng lượng & Độ mặn', score: 93 },
        { label: 'Gắn kết đồng đội', score: 99 },
      ],
    },
    projects: [
      {
        id: 'act-coc-nhap-ngu',
        name: 'Cóc Nhập Ngũ 2026',
        role: 'Điều phối Hậu cần',
        impact: 'Nòng cốt +13.500đ',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'act-truc-orientation',
        name: 'Trực Orientation FPTU',
        role: 'Đội trưởng trực sảnh',
        impact: '6 ngày trực +16.500đ',
        palette: ['#3B82F6', '#65A30D'],
      },
      {
        id: 'act-trung-thu-cho-em',
        name: 'Trung Thu Cho Em',
        role: 'Điều phối quà cô nhi viện',
        impact: '+9.000 điểm',
        palette: ['#FCA5A5', '#FBBF24'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'coc-nhap-ngu', level: 'core', role: 'Điều phối Hậu cần' },
      { id: 'truc-orientation', days: 6, role: 'Đội trưởng trực sảnh' },
      { id: 'trung-thu-cho-em', role: 'Điều phối quà cô nhi viện' },
      { id: 'the-thao-khac', role: 'Điều phối & Hậu cần F-Camp' },
    ]),
    rank: 5,
    rankScore: '59.340',
    topPercent: '1,0%',
  },
  {
    id: 'tuan-kiet',
    name: 'Tuấn Kiệt',
    mssv: 'UNI202606',
    role: 'Media Nhà Unicorn',
    department: 'Unicorn House 2026',
    portraitUrl: '',
    avatarSeed: 6,
    avatarPalette: ['#E0F2FE', '#3B82F6', '#F87171'],
    introHeadline: 'Thổi hồn chuyển động vào từng khung hình Unicorn',
    introSubline: 'Mỗi chiến dịch 2026 đều có một khoảnh khắc thị giác mang tên bạn.',
    daysTogether: DEFAULT_MEMBER_DAYS,
    minutesTogether: DEFAULT_MEMBER_MINUTES,
    daysSubline: 'Tạo nên hơn 90 tài sản đồ họa chuyển động ấn tượng.',
    personality: {
      archetype: 'Nhà Điều Khắc Chuyển Động',
      code: 'UNI-08',
      tagline: 'Ánh sáng, vật liệu và nhịp điệu luôn hòa quyện dưới góc nhìn của bạn.',
      topTraitLabel: '% TOP THỊ GIÁC',
      topTraitValue: '1,4%',
      energyScoreLabel: 'CHỈ SỐ SÁNG TẠO',
      energyScoreValue: '48.920',
      badgeText: 'BỨT PHÁ',
      quote: 'Một khung hình đẹp khiến người xem dừng lại nửa giây — và nhớ mãi.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 95 },
        { label: 'Năng lượng & Độ mặn', score: 97 },
        { label: 'Gắn kết đồng đội', score: 94 },
      ],
    },
    projects: [
      {
        id: 'act-nhay-10-nam',
        name: 'Nhảy 10 năm Brothers & Sisters',
        role: 'Media & Quay dựng',
        impact: '+11.500 điểm',
        palette: ['#A5B4FC', '#EC4899'],
      },
      {
        id: 'act-su-kien-fu20',
        name: 'Sự kiện FU20 (20 năm FPTU)',
        role: 'Truyền thông & Recap',
        impact: '+10.000 điểm',
        palette: ['#FBBF24', '#3B82F6'],
      },
      {
        id: 'act-da-banh-unicorn',
        name: 'Hội Thao Brothers & Sisters 2026',
        role: 'Cổ động viên cháy hết mình',
        impact: '+7.500 điểm',
        palette: ['#3B82F6', '#E0F2FE'],
      },
    ],
    activities: buildSeedActivities([
      { id: 'nhay-10-nam', role: 'Media & Quay dựng' },
      { id: 'su-kien-fu20', role: 'Truyền thông & Recap' },
      { id: 'da-banh-unicorn', role: 'Cổ động viên cháy hết mình' },
      { id: 'the-thao-khac', role: 'Media & Chụp ảnh F-Camp' },
    ]),
    rank: 8,
    rankScore: '48.920',
    topPercent: '1,4%',
  },
];

export const DEFAULT_MEMBERS: MemberProfile[] =
  rankAndScoreAllMembers(RAW_DEFAULT_MEMBERS);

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

export function saveMembers(members: MemberProfile[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(members.slice(0, MAX_MEMBERS)));
    return true;
  } catch {
    return false;
  }
}

export function resetMembersToDefault(): MemberProfile[] {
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
    daysTogether: 165,
    minutesTogether: 237_600,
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
    return {
      id: projectId,
      name: projectName,
      role: clampString(p?.role, 'Member', 120),
      impact: clampString(p?.impact, 'Hoàn thành mục tiêu', 160),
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
  const safeDaysTogether =
    !hasExplicitMinutes && isLegacyDefaultDay ? DEFAULT_MEMBER_DAYS : rawDays;
  const safeMinutesTogether = hasExplicitMinutes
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
