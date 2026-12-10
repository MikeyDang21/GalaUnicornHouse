export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  impact: string;
  palette: [string, string];
  imageUrl?: string;
}

export type BuiltInUnicornActivityId =
  | 'coc-nhap-ngu'
  | 'nhay-10-nam'
  | 'su-kien-fu20'
  | 'truc-orientation'
  | 'trung-thu-cho-em'
  | 'on-thi-tieng-anh'
  | 'da-banh-unicorn'
  | 'the-thao-khac';

export type UnicornActivityId = BuiltInUnicornActivityId | (string & {});

export interface UnicornActivityEntry {
  id: UnicornActivityId;
  participated: boolean;
  role: string;
  title?: string; // Custom activity name when added beyond the 8 fixed events
  points?: number; // Custom integer event points entered by Admin
  level?: 'core' | 'participant'; // Legacy fallback for Cóc Nhập Ngũ 2026
  days?: number; // Legacy fallback (0..14) for Trực Orientation
  imageUrl?: string;
}

export interface PersonalityTrait {
  label: string;
  score: number;
}

export interface PersonalityProfile {
  archetype: string;
  code: string;
  tagline: string;
  topTraitLabel: string;
  topTraitValue: string;
  energyScoreLabel: string;
  energyScoreValue: string;
  badgeText: string;
  quote: string;
  backTraits: PersonalityTrait[];
}

export interface MemberProfile {
  id: string;
  name: string;
  mssv?: string;
  role: string;
  department: string;
  portraitUrl: string; // Base64 compressed image or empty for editorial SVG avatar
  avatarSeed: number;
  avatarPalette: [string, string, string];
  introHeadline: string;
  introSubline: string;
  daysTogether: number;
  minutesTogether?: number;
  daysSubline: string;
  personality: PersonalityProfile;
  projects: ProjectItem[]; // Always 1..5 items (synced from activities for Slide 4)
  activities?: UnicornActivityEntry[]; // Fixed 8 Unicorn 2026 events log
  rank: number; // 0 = chưa xếp hạng, 1..50 = thứ hạng
  rankScore: string;
  topPercent: string;
}

export type AlumniHonorific = 'Anh' | 'Chị';

export interface AlumniProfile {
  id: string;
  honorific: AlumniHonorific;
  name: string;
  daysTogether: number;
  minutesTogether: number;
  cardTitle: string;
  portraitUrl: string;
  avatarSeed: number;
  avatarPalette: [string, string, string];
  customPhotos: string[];
}

export const ADMIN_PIN = 'UNICORN2026';
export const MAX_MEMBERS = 50;
export const MAX_ALUMNI = 30;
export const MAX_ALUMNI_CUSTOM_PHOTOS = 12;
