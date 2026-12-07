import { MAX_MEMBERS, MemberProfile } from '../types';

const STORAGE_KEY = 'unicorn_wrapped_2026_members_v1';

export const DEFAULT_MEMBERS: MemberProfile[] = [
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
        { label: 'Thẩm mỹ & Tinh chỉnh', score: 97 },
        { label: 'Tốc độ Prototype', score: 92 },
        { label: 'Kết nối đội nhóm', score: 89 },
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
        { label: 'Kiến trúc WebGL & UI', score: 98 },
        { label: 'Review & Dẫn dắt', score: 94 },
        { label: 'Xử lý sự cố thần tốc', score: 91 },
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
        { label: 'Chiến lược tăng trưởng', score: 96 },
        { label: 'Kể chuyện thương hiệu', score: 95 },
        { label: 'Năng lượng truyền cảm hứng', score: 94 },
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
        { label: 'Mô hình hóa & AI', score: 96 },
        { label: 'Tư duy hệ thống', score: 93 },
        { label: 'Giải quyết nút thắt', score: 90 },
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
        { label: 'Điều phối đa phòng ban', score: 95 },
        { label: 'Ra quyết định ưu tiên', score: 92 },
        { label: 'Lắng nghe người dùng', score: 94 },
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
        { label: '3D & Shader Art', score: 96 },
        { label: 'Nhịp điệu Motion', score: 93 },
        { label: 'Cảm quan màu sắc', score: 95 },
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
    rank: 8,
    rankScore: '48.920',
    topPercent: '1,4%',
  },
];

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
  return {
    id: `member-${Date.now().toString(36)}`,
    name: `Thành viên #${idx}`,
    mssv: `UNI2026${String(idx).padStart(2, '0')}`,
    role: 'Unicorn Builder',
    department: 'Product & Engineering',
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
      topTraitValue: '2,5%',
      energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
      energyScoreValue: '42.500',
      badgeText: 'ĐỒNG HÀNH',
      quote: 'Không ngừng tiến bước, không ngừng tạo giá trị.',
      backTraits: [
        { label: 'Chuyên môn & Sáng tạo', score: 90 },
        { label: 'Tinh thần đồng đội', score: 92 },
        { label: 'Tốc độ thực thi', score: 88 },
      ],
    },
    projects: [
      { id: 'p1', name: 'Unicorn Horizon 4.0', role: 'Core Contributor', impact: 'Ra mắt Q2 thành công', palette: ['#F87171', '#FBBF24'] },
      { id: 'p2', name: 'Lumina Mobile App', role: 'Team Member', impact: '+25% hài lòng', palette: ['#3B82F6', '#65A30D'] },
      { id: 'p3', name: 'Aurora Brand Sprint', role: 'Collaborator', impact: 'Đạt KPI chiến dịch', palette: ['#A5B4FC', '#F87171'] },
      { id: 'p4', name: 'Pulse Analytics', role: 'Supporter', impact: 'Tối ưu quy trình', palette: ['#65A30D', '#E0F2FE'] },
      { id: 'p5', name: 'Unicorn Wrapped 2026', role: 'Member Spotlight', impact: 'Dấu ấn cuối năm', palette: ['#FBBF24', '#3B82F6'] },
    ],
    rank,
    rankScore: '42.500',
    topPercent: '2,5%',
  };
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
