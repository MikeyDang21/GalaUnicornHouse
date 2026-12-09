/**
 * Security Rules Verification Spec (Dirty Dozen Adversarial Suite)
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when emulators are active.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const VALID_MEMBER_FIXTURE: Record<string, unknown> = {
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
  daysSubline: 'Vượt qua 84% đồng đội.',
  personality: {
    archetype: 'Kiến Trúc Sư Ánh Sáng',
    code: 'UNI-03',
    tagline: 'Biến bài toán rối rắm thành trải nghiệm mượt mà.',
    topTraitLabel: '% TOP SÁNG TẠO',
    topTraitValue: '0,6%',
    energyScoreLabel: 'CHỈ SỐ CỘNG HƯỞNG',
    energyScoreValue: '67.773',
    badgeText: 'ĐỒNG HÀNH',
    quote: 'Chi tiết nhỏ tạo nên cảm xúc lớn.',
    backTraits: [{ label: 'Thẩm mỹ', score: 97 }],
  },
  projects: [
    {
      id: 'p1',
      name: 'Unicorn Horizon 4.0',
      role: 'Design Lead',
      impact: '+42% tốc độ',
      palette: ['#F87171', '#FBBF24'],
    },
  ],
  activities: [
    {
      id: 'coc-nhap-ngu',
      participated: true,
      role: 'Trưởng ban',
      points: 12000,
    },
    {
      id: 'custom-teambuilding',
      title: 'Teambuilding Unicorn 2026',
      participated: true,
      role: 'Ban tổ chức',
      points: 8000,
    },
  ],
  rank: 3,
  rankScore: '67.773',
  topPercent: '0,6%',
  visibility: 'public',
  updatedAt: 'REQUEST_TIME',
};

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create on members',
    operation: 'create',
    path: 'members/minh-anh',
    auth: null,
    payload: VALID_MEMBER_FIXTURE,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-admin verified user create on members',
    operation: 'create',
    path: 'members/minh-anh',
    auth: { uid: 'user-123', email: 'intruder@gmail.com', email_verified: true },
    payload: VALID_MEMBER_FIXTURE,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified admin email spoof attack',
    operation: 'create',
    path: 'members/minh-anh',
    auth: { uid: 'spoof-1', email: 'locdanghuynhtan1@gmail.com', email_verified: false },
    payload: VALID_MEMBER_FIXTURE,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / Ghost field injection',
    operation: 'create',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: { ...VALID_MEMBER_FIXTURE, isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Mismatched document ID poisoning',
    operation: 'create',
    path: 'members/other-id',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: VALID_MEMBER_FIXTURE,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized portraitUrl (>500KB)',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: { ...VALID_MEMBER_FIXTURE, portraitUrl: 'x'.repeat(500001) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unbounded projects array (>5 items)',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: {
      ...VALID_MEMBER_FIXTURE,
      projects: new Array(6).fill((VALID_MEMBER_FIXTURE.projects as unknown[])[0]),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Rank out of bounds or invalid type',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: { ...VALID_MEMBER_FIXTURE, rank: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client timestamp forgery on updatedAt',
    operation: 'create',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: { ...VALID_MEMBER_FIXTURE, updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable id tampering during update',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-1', email: 'locdanghuynhtan1@gmail.com', email_verified: true },
    payload: { ...VALID_MEMBER_FIXTURE, id: 'tampered-id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unscoped collection list on admins',
    operation: 'list',
    path: 'admins',
    auth: { uid: 'user-123', email: 'user@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-granting admin role in /admins/{uid}',
    operation: 'create',
    path: 'admins/user-123',
    auth: { uid: 'user-123', email: 'user@gmail.com', email_verified: true },
    payload: { uid: 'user-123', email: 'user@gmail.com', createdAt: 'REQUEST_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Verified secondary admin email allowed to update single member',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-2', email: 'phuongnhdse182276@fpt.edu.vn', email_verified: true },
    payload: VALID_MEMBER_FIXTURE,
    expected: 'ALLOWED',
  },
  {
    id: 14,
    name: 'Verified tertiary admin email allowed to update single member',
    operation: 'update',
    path: 'members/minh-anh',
    auth: { uid: 'admin-3', email: 'suongltkse180233@fpt.edu.vn', email_verified: true },
    payload: VALID_MEMBER_FIXTURE,
    expected: 'ALLOWED',
  },
];
