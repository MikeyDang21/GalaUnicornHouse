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
  UNICORN_TRAIT_LABELS,
  applyActivitySyncToMember,
  createDefaultActivities,
  normalizeActivities,
  rankAndScoreAllMembers,
} from '../utils/unicornScoring';

const STORAGE_KEY = 'unicorn_wrapped_2026_members_v1';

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
    role: 'Lead Product Designer',
    department: 'Product & Design',
    portraitUrl: '',
    avatarSeed: 1,
    avatarPalette: ['#FCA5A5', '#3B82F6', '#FBBF24'],
    introHeadline: '2026 là năm bạn bứt phá mọi giới hạn',
    introSubline: 'Từ những bản vẽ đầu năm đến 5 sản phẩm chạm tay hàng triệu người dùng.',
    daysTogether: 148,
    daysSubline: 'Vượt qua 84% đồng đội về độ bền bỉ trong những tuần nước rút.',
    personality: {
      archetype: 'Kiến Trúc Sư Ánh Sáng',
      code: 'UNI-03',
      tagline: 'Biến những bài toán rối rắm thành trải nghiệm mượt như nhung.',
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
        id: 'p1',
        name: 'Unicorn Horizon 4.0',
        role: 'Design System Lead',
        impact: '+42% tốc độ ra mắt UI',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'p2',
        name: 'Lumina Mobile Checkout',
        role: 'Principal UX',
        impact: '99.2% điểm hài lòng',
        palette: ['#3B82F6', '#65A30D'],
      },
      {
        id: 'p3',
        name: 'Aurora Brand Refresh',
        role: 'Art Direction',
        impact: '3.2M lượt tiếp cận',
        palette: ['#A5B4FC', '#F87171'],
      },
      {
        id: 'p4',
        name: 'Pulse Analytics Studio',
        role: 'Product Design',
        impact: 'Ra mắt đúng hẹn Q3',
        palette: ['#65A30D', '#E0F2FE'],
      },
      {
        id: 'p5',
        name: 'Unicorn Wrapped 2026',
        role: 'Visual Concept',
        impact: 'Top 1 nội bộ yêu thích',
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
    role: 'Staff Frontend Engineer',
    department: 'Engineering',
    portraitUrl: '',
    avatarSeed: 2,
    avatarPalette: ['#A5B4FC', '#65A30D', '#F87171'],
    introHeadline: 'Code sạch, nhịp nhanh, không ngại giờ G',
    introSubline: 'Mỗi dòng code 2026 của bạn đều mang dấu ấn của sự chính xác.',
    daysTogether: 214,
    daysSubline: 'Luôn có mặt ở mọi phiên deploy quan trọng nhất năm.',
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
        id: 'p1',
        name: 'Core WebGL Engine',
        role: 'Tech Lead',
        impact: '60fps trên mọi thiết bị',
        palette: ['#3B82F6', '#E0F2FE'],
      },
      {
        id: 'p2',
        name: 'Unicorn Horizon 4.0',
        role: 'Frontend Architect',
        impact: 'Giảm 48% bundle size',
        palette: ['#65A30D', '#FBBF24'],
      },
      {
        id: 'p3',
        name: 'Realtime Sync Canvas',
        role: 'Core Engineer',
        impact: 'Độ trễ dưới 28ms',
        palette: ['#F87171', '#A5B4FC'],
      },
      {
        id: 'p4',
        name: 'Edge Caching Gateway',
        role: 'Fullstack Support',
        impact: '99.98% uptime Q4',
        palette: ['#FBBF24', '#3B82F6'],
      },
      {
        id: 'p5',
        name: 'Design Token CLI',
        role: 'Creator',
        impact: 'Dùng bởi 45 kỹ sư',
        palette: ['#D9F99D', '#65A30D'],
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
    role: 'Growth & Brand Lead',
    department: 'Growth & Brand',
    portraitUrl: '',
    avatarSeed: 3,
    avatarPalette: ['#FBBF24', '#FCA5A5', '#3B82F6'],
    introHeadline: 'Người truyền lửa của mọi chiến dịch lớn',
    introSubline: '2026 chứng kiến những con số tăng trưởng vượt xa kỳ vọng ban đầu.',
    daysTogether: 186,
    daysSubline: 'Giữ vững phong độ rực cháy suốt 4 quý liên tiếp.',
    personality: {
      archetype: 'Ngọn Hải Đăng Chiến Lược',
      code: 'UNI-02',
      tagline: 'Luôn nhìn thấy cơ hội trước khi đám đông kịp nhận ra.',
      topTraitLabel: '% TOP TĂNG TRƯỞNG',
      topTraitValue: '0,5%',
      energyScoreLabel: 'CHỈ SỐ LAN TỎA',
      energyScoreValue: '75.490',
      badgeText: 'DẪN ĐẦU',
      quote: 'Một câu chuyện hay đủ sức biến sản phẩm tốt thành biểu tượng.',
      backTraits: [
        { label: 'Nhiệt huyết & Lăn xả', score: 98 },
        { label: 'Năng lượng & Độ mặn', score: 96 },
        { label: 'Gắn kết đồng đội', score: 97 },
      ],
    },
    projects: [
      {
        id: 'p1',
        name: 'Unicorn Summit 2026',
        role: 'Campaign Director',
        impact: '12.000+ người tham dự',
        palette: ['#FCA5A5', '#FBBF24'],
      },
      {
        id: 'p2',
        name: 'Creator Partner Wave',
        role: 'Growth Lead',
        impact: '+165% người dùng mới',
        palette: ['#65A30D', '#3B82F6'],
      },
      {
        id: 'p3',
        name: 'Aurora Brand Refresh',
        role: 'Brand Strategist',
        impact: 'Top 1 Share of Voice',
        palette: ['#A5B4FC', '#E0F2FE'],
      },
      {
        id: 'p4',
        name: 'Campus Talent Tour',
        role: 'Program Owner',
        impact: '800 hồ sơ chất lượng',
        palette: ['#F87171', '#65A30D'],
      },
      {
        id: 'p5',
        name: 'Year-End Gala Story',
        role: 'Executive Producer',
        impact: '100% đội ngũ tham gia',
        palette: ['#FBBF24', '#A5B4FC'],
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
    role: 'AI Systems Engineer',
    department: 'Data & AI',
    portraitUrl: '',
    avatarSeed: 4,
    avatarPalette: ['#65A30D', '#E0F2FE', '#3B82F6'],
    introHeadline: 'Tư duy sắc bén, giải mã mọi dữ liệu',
    introSubline: 'Bạn đã biến những mô hình phức tạp thành công cụ thiết thực mỗi ngày.',
    daysTogether: 162,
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
        id: 'p1',
        name: 'Smart Search Copilot',
        role: 'AI Lead',
        impact: 'Giảm 60% thời gian tìm kiếm',
        palette: ['#3B82F6', '#A5B4FC'],
      },
      {
        id: 'p2',
        name: 'Pulse Analytics Studio',
        role: 'Data Architect',
        impact: 'Xử lý 4M sự kiện/ngày',
        palette: ['#65A30D', '#FBBF24'],
      },
      {
        id: 'p3',
        name: 'AutoQA Evaluator',
        role: 'Core Builder',
        impact: 'Phát hiện 94% lỗi sớm',
        palette: ['#F87171', '#E0F2FE'],
      },
      {
        id: 'p4',
        name: 'Personalization V3',
        role: 'ML Engineer',
        impact: '+27% tỷ lệ giữ chân',
        palette: ['#A5B4FC', '#3B82F6'],
      },
      {
        id: 'p5',
        name: 'Hackathon AI Track',
        role: 'Giải Nhất',
        impact: 'Ứng dụng trực tiếp vào Q4',
        palette: ['#FBBF24', '#65A30D'],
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
    role: 'Product Manager',
    department: 'Product & Design',
    portraitUrl: '',
    avatarSeed: 5,
    avatarPalette: ['#F87171', '#A5B4FC', '#FBBF24'],
    introHeadline: 'Nhịp cầu giữ mọi đội ngũ cùng tiến về phía trước',
    introSubline: 'Không một deadline nào trượt nhịp khi có bạn điều phối.',
    daysTogether: 195,
    daysSubline: 'Hoàn thành 100% cột mốc trọng tâm trong năm 2026.',
    personality: {
      archetype: 'Nhạc Trưởng Nhịp Điệu',
      code: 'UNI-05',
      tagline: 'Giữ sự bình tĩnh cho cả team ngay cả trong những tuần cao điểm nhất.',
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
        id: 'p1',
        name: 'Lumina Mobile Checkout',
        role: 'Product Owner',
        impact: '+31% chuyển đổi thành công',
        palette: ['#FCA5A5', '#3B82F6'],
      },
      {
        id: 'p2',
        name: 'Unicorn Loyalty Club',
        role: 'Lead PM',
        impact: '180K thành viên kích hoạt',
        palette: ['#FBBF24', '#65A30D'],
      },
      {
        id: 'p3',
        name: 'Merchant Portal 2.0',
        role: 'Product Manager',
        impact: 'Giảm 50% ticket hỗ trợ',
        palette: ['#A5B4FC', '#F87171'],
      },
      {
        id: 'p4',
        name: 'Voice of Customer Hub',
        role: 'Initiator',
        impact: '2.400 insight hành động',
        palette: ['#65A30D', '#E0F2FE'],
      },
      {
        id: 'p5',
        name: 'Q4 Launch Readiness',
        role: 'Program Lead',
        impact: 'Zero critical incidents',
        palette: ['#3B82F6', '#FBBF24'],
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
    role: 'Motion & 3D Designer',
    department: 'Product & Design',
    portraitUrl: '',
    avatarSeed: 6,
    avatarPalette: ['#E0F2FE', '#3B82F6', '#F87171'],
    introHeadline: 'Thổi hồn chuyển động vào từng khung hình Unicorn',
    introSubline: 'Mỗi chiến dịch 2026 đều có một khoảnh khắc thị giác mang tên bạn.',
    daysTogether: 132,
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
        id: 'p1',
        name: 'Unicorn Wrapped 2026',
        role: 'Motion Lead',
        impact: 'Hiệu ứng thẻ foil viral',
        palette: ['#E0F2FE', '#818CF8'],
      },
      {
        id: 'p2',
        name: 'Unicorn Summit Keynote',
        role: '3D Visuals',
        impact: 'Màn hình LED 18m ấn tượng',
        palette: ['#F87171', '#FBBF24'],
      },
      {
        id: 'p3',
        name: 'Product Teaser Series',
        role: 'Director',
        impact: '1.8M lượt xem tự nhiên',
        palette: ['#65A30D', '#3B82F6'],
      },
      {
        id: 'p4',
        name: 'Interactive Sticker Pack',
        role: 'Illustrator',
        impact: '40K lượt dùng nội bộ',
        palette: ['#FBBF24', '#FCA5A5'],
      },
      {
        id: 'p5',
        name: 'Brand Motion Guidelines',
        role: 'Author',
        impact: 'Chuẩn hóa 100% video',
        palette: ['#3B82F6', '#65A30D'],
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
    return parsed.slice(0, MAX_MEMBERS);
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
  const rank = Math.min(50, idx);
  const base: MemberProfile = {
    id: `member-${Date.now().toString(36)}`,
    name: `Thành viên #${idx}`,
    mssv: `UNI2026${String(idx).padStart(2, '0')}`,
    role: 'Unicorn Member',
    department: 'Nhà Unicorn',
    portraitUrl: '',
    avatarSeed: idx,
    avatarPalette: ['#FCA5A5', '#3B82F6', '#FBBF24'],
    introHeadline: '2026 là hành trình đáng nhớ cùng Unicorn',
    introSubline: 'Mỗi ngày đồng hành đều góp phần tạo nên dấu ấn rực rỡ.',
    daysTogether: 120,
    daysSubline: 'Cùng đội ngũ chinh phục những cột mốc mới.',
    personality: {
      archetype: 'Chiến Binh Bền Bỉ',
      code: `UNI-${String(rank).padStart(2, '0')}`,
      tagline: 'Luôn sẵn sàng bùng nổ vì mục tiêu chung của Unicorn.',
      topTraitLabel: '% TOP ĐÓNG GÓP',
      topTraitValue: '5,0%',
      energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
      energyScoreValue: '15.000',
      badgeText: 'ĐỒNG HÀNH',
      quote: 'Không ngừng tiến bước, không ngừng tạo giá trị.',
      backTraits: DEFAULT_BACK_TRAITS.map((t) => ({ ...t })),
    },
    projects: [],
    activities: createDefaultActivities(),
    rank,
    rankScore: '15.000',
    topPercent: '5,0%',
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

  const safeRank = Math.min(
    MAX_MEMBERS,
    Math.max(1, Math.round(Number(member.rank) || 1))
  );

  const safeActivities = normalizeActivities(member.activities);

  return {
    id: safeId,
    name: clampString(member.name, 'Thành viên Unicorn', 120) || 'Thành viên Unicorn',
    mssv: clampString(member.mssv, '', 64),
    role: clampString(member.role, 'Unicorn Builder', 120) || 'Unicorn Builder',
    department: clampString(member.department, 'Unicorn House', 120) || 'Unicorn House',
    portraitUrl: clampString(member.portraitUrl, '', 499_999),
    avatarSeed: Number.isFinite(member.avatarSeed) ? Number(member.avatarSeed) : 1,
    avatarPalette: safePalette,
    introHeadline: clampString(member.introHeadline, '2026 là hành trình đáng nhớ', 240),
    introSubline: clampString(member.introSubline, 'Cùng đội ngũ Unicorn bứt phá giới hạn.', 400),
    daysTogether: Math.min(3660, Math.max(0, Math.round(Number(member.daysTogether) || 0))),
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

function toFirestoreMemberDoc(member: MemberProfile, includeActivities = true) {
  const clean = normalizeMemberProfile(member);
  const { activities, ...rest } = clean;
  return {
    ...rest,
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
  const localMatch = localFallbackById?.get(resolvedId);
  const candidate = {
    ...(data as Partial<MemberProfile>),
    id: resolvedId,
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
        .sort((a, b) => a.rank - b.rank)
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
  const path = `members/${clean.id}`;
  try {
    await setDoc(doc(db, 'members', clean.id), toFirestoreMemberDoc(clean, true));
    return { member: clean, activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await setDoc(doc(db, 'members', clean.id), toFirestoreMemberDoc(clean, false));
        return { member: clean, activitiesSynced: false };
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.WRITE, path);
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
  members: MemberProfile[]
): Promise<{ activitiesSynced: boolean }> {
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const firestoreDb = db;
  const bounded = members.slice(0, MAX_MEMBERS);

  const commitBatch = async (includeActivities: boolean) => {
    const batch = writeBatch(firestoreDb);
    for (const member of bounded) {
      const payload = toFirestoreMemberDoc(member, includeActivities);
      batch.set(doc(firestoreDb, 'members', payload.id), payload);
    }
    await batch.commit();
  };

  try {
    await commitBatch(true);
    return { activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await commitBatch(false);
        return { activitiesSynced: false };
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.WRITE, 'members');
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

  const commitReset = async (includeActivities: boolean) => {
    const batch = writeBatch(firestoreDb);
    for (const existing of currentMembers) {
      if (!defaultIds.has(existing.id)) {
        batch.delete(doc(firestoreDb, 'members', sanitizeId(existing.id)));
      }
    }
    for (const defMember of defaults) {
      const payload = toFirestoreMemberDoc(defMember, includeActivities);
      batch.set(doc(firestoreDb, 'members', payload.id), payload);
    }
    await batch.commit();
  };

  try {
    await commitReset(true);
    return { members: defaults, activitiesSynced: true };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await commitReset(false);
        return { members: defaults, activitiesSynced: false };
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.WRITE, 'members');
      }
    }
    handleFirestoreError(error, OperationType.WRITE, 'members');
  }
}
