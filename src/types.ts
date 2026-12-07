export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  impact: string;
  palette: [string, string];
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
  daysSubline: string;
  personality: PersonalityProfile;
  projects: ProjectItem[]; // Always 1..5 items
  rank: number; // 1..50
  rankScore: string;
  topPercent: string;
}

export const ADMIN_PIN = 'UNICORN2026';
export const MAX_MEMBERS = 50;
