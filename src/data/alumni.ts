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
  AlumniHonorific,
  AlumniProfile,
  MAX_ALUMNI,
  MAX_ALUMNI_CUSTOM_PHOTOS,
  MemberProfile,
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
  MembersSyncStatus,
  lookupMemberForEntry,
  normalizeVietnameseText,
} from './members';

import { MOMENT_GALLERY_PHOTOS, MomentPhotoItem } from './moments';

const ALUMNI_STORAGE_KEY = 'unicorn_wrapped_2026_alumni_v1';

export const FOUNDER_ALUMNI_ID = 'le-thanh-phuong-ha';

export const FOUNDER_ALUMNI_PROFILE: AlumniProfile = {
  id: FOUNDER_ALUMNI_ID,
  honorific: 'Chị',
  name: 'Lê Thanh Phương Hà',
  daysTogether: 1260,
  minutesTogether: 1_814_400,
  cardTitle: 'Người khai mở hành trình tuyệt vời',
  portraitUrl: '',
  avatarSeed: 107,
  avatarPalette: ['#FDE68A', '#F472B6', '#A855F7'],
  customPhotos: [],
};

export const DEFAULT_ALUMNI: AlumniProfile[] = [
  {
    id: 'la-duc-huy',
    honorific: 'Anh',
    name: 'La Đức Huy',
    daysTogether: 360,
    minutesTogether: 518_400,
    cardTitle: 'Anh hai nhà Unicorn',
    portraitUrl: '',
    avatarSeed: 101,
    avatarPalette: ['#FDE68A', '#F472B6', '#6366F1'],
    customPhotos: [],
  },
  {
    id: 'truong-khai-trieu',
    honorific: 'Anh',
    name: 'Trương Khai Triều',
    daysTogether: 180,
    minutesTogether: 259_200,
    cardTitle: 'Anh ba nhà Unicorn',
    portraitUrl: '',
    avatarSeed: 102,
    avatarPalette: ['#67E8F9', '#3B82F6', '#A855F7'],
    customPhotos: [],
  },
  {
    id: 'nguyen-hoang-thanh-thao',
    honorific: 'Chị',
    name: 'Nguyễn Hoàng Thanh Thảo',
    daysTogether: 540,
    minutesTogether: 777_600,
    cardTitle: 'Chị tư nhà Unicorn',
    portraitUrl: '',
    avatarSeed: 103,
    avatarPalette: ['#F9A8D4', '#EC4899', '#FDE047'],
    customPhotos: [],
  },
  {
    id: 'pham-the-hoa',
    honorific: 'Anh',
    name: 'Phạm Thế Hoà',
    daysTogether: 360,
    minutesTogether: 518_400,
    cardTitle: 'Hậu phương vững chắc',
    portraitUrl: '',
    avatarSeed: 104,
    avatarPalette: ['#A7F3D0', '#06B6D4', '#4F46E5'],
    customPhotos: [],
  },
  {
    id: 'nguyen-thi-minh-tram',
    honorific: 'Chị',
    name: 'Nguyễn Thị Minh Trâm',
    daysTogether: 360,
    minutesTogether: 518_400,
    cardTitle: 'Mảnh ghép rực rỡ',
    portraitUrl: '',
    avatarSeed: 105,
    avatarPalette: ['#FDE047', '#FB7185', '#8B5CF6'],
    customPhotos: [],
  },
  {
    id: 'ha-quoc-duy',
    honorific: 'Anh',
    name: 'Hà Quốc Duy',
    daysTogether: 720,
    minutesTogether: 1_036_800,
    cardTitle: 'Người anh đồng hành bền bỉ',
    portraitUrl: '',
    avatarSeed: 106,
    avatarPalette: ['#D9F99D', '#38BDF8', '#4C1D95'],
    customPhotos: [],
  },
  FOUNDER_ALUMNI_PROFILE,
];

export function isFounderAlumni(
  alumni: Pick<AlumniProfile, 'id' | 'name'>
): boolean {
  if (alumni.id === FOUNDER_ALUMNI_ID) return true;
  const bare = stripHonorificPrefix(normalizeVietnameseText(alumni.name));
  return bare === 'le thanh phuong ha';
}

export function getEffectiveAlumniGalleryPhotos(
  alumni: Pick<AlumniProfile, 'id' | 'name' | 'customPhotos'>
): MomentPhotoItem[] {
  if (alumni.customPhotos && alumni.customPhotos.length > 0) {
    return alumni.customPhotos.map((src, idx) => ({ order: idx + 1, src }));
  }
  if (isFounderAlumni(alumni)) {
    return MOMENT_GALLERY_PHOTOS;
  }
  return [];
}

export function formatAlumniNumber(value: number): string {
  const safe = Math.max(0, Math.round(Number(value) || 0));
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function stripHonorificPrefix(normalizedText: string): string {
  return normalizedText.replace(/^(anh|chi)\s+/i, '').trim();
}

function stripRawHonorific(rawName: string): {
  detectedHonorific?: AlumniHonorific;
  cleanName: string;
} {
  const trimmed = rawName.trim();
  const match = /^(anh|chị|chi)\s+(.+)$/i.exec(trimmed);
  if (!match) {
    return { cleanName: trimmed };
  }
  const prefix = match[1].toLowerCase();
  return {
    detectedHonorific: prefix === 'anh' ? 'Anh' : 'Chị',
    cleanName: match[2].trim(),
  };
}

export function getAlumniDisplayName(
  alumni: Pick<AlumniProfile, 'honorific' | 'name'>,
  lowercaseHonorific = false
): string {
  const { cleanName } = stripRawHonorific(alumni.name);
  const baseHonorific = alumni.honorific === 'Chị' ? 'Chị' : 'Anh';
  const honorific = lowercaseHonorific ? baseHonorific.toLowerCase() : baseHonorific;
  return cleanName ? `${honorific} ${cleanName}` : honorific;
}

export function getAlumniHonorGratitude(
  alumni: Pick<AlumniProfile, 'honorific'>
): string {
  const pronoun = alumni.honorific === 'Chị' ? 'chị' : 'anh';
  return `Cảm ơn ${pronoun} đã gửi trọn thanh xuân, sự tận tâm và bầu nhiệt huyết rực rỡ để vun đắp cho mái nhà chung Unicorn. Biết ơn những dấu ấn và tình yêu thương mà ${pronoun} đã lặng lẽ gieo mầm, để mỗi thế hệ Unicorn đi qua đều mang theo một miền ký ức thật đẹp và tự hào về ${pronoun}.`;
}

export function getAlumniInitials(alumni: Pick<AlumniProfile, 'name'>): string {
  const { cleanName } = stripRawHonorific(alumni.name);
  return cleanName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

function sanitizeAlumniId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `alumni-${Date.now().toString(36)}`;
}

function clampString(val: unknown, fallback: string, maxLen: number): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.slice(0, maxLen);
}

export function normalizeAlumniProfile(alumni: AlumniProfile): AlumniProfile {
  const safeId = sanitizeAlumniId(alumni.id);
  const parsed = stripRawHonorific(
    clampString(alumni.name, 'Cựu thành viên Unicorn', 120)
  );
  const honorific: AlumniHonorific =
    alumni.honorific === 'Chị' || alumni.honorific === 'Anh'
      ? alumni.honorific
      : parsed.detectedHonorific ?? 'Anh';
  const cleanName = parsed.cleanName || 'Cựu thành viên Unicorn';

  const daysTogether = Math.min(
    36_600,
    Math.max(0, Math.round(Number(alumni.daysTogether) || 0))
  );
  const rawMinutes = Number(alumni.minutesTogether);
  const minutesTogether = Number.isFinite(rawMinutes) && rawMinutes >= 0
    ? Math.min(52_704_000, Math.round(rawMinutes))
    : daysTogether * 1440;

  const safePalette: [string, string, string] = [
    clampString(alumni.avatarPalette?.[0], '#FDE68A', 24),
    clampString(alumni.avatarPalette?.[1], '#F472B6', 24),
    clampString(alumni.avatarPalette?.[2], '#6366F1', 24),
  ];

  const rawPhotos = Array.isArray(alumni.customPhotos)
    ? alumni.customPhotos
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0 && p.length <= 100_000)
        .slice(0, MAX_ALUMNI_CUSTOM_PHOTOS)
    : [];

  return {
    id: safeId,
    honorific,
    name: cleanName.slice(0, 120),
    daysTogether,
    minutesTogether,
    cardTitle: (() => {
      const rawTitle =
        clampString(alumni.cardTitle, 'Mảnh ghép nhà Unicorn', 140).trim() ||
        'Mảnh ghép nhà Unicorn';
      if (
        isFounderAlumni({ id: safeId, name: cleanName }) &&
        rawTitle === 'Người khai mở hành trình tuyệt vời này'
      ) {
        return 'Người khai mở hành trình tuyệt vời';
      }
      return rawTitle;
    })(),
    portraitUrl: clampString(alumni.portraitUrl, '', 499_999),
    avatarSeed: Number.isFinite(alumni.avatarSeed) ? Number(alumni.avatarSeed) : 101,
    avatarPalette: safePalette,
    customPhotos: rawPhotos,
  };
}

export function loadAlumni(): AlumniProfile[] {
  try {
    const raw = localStorage.getItem(ALUMNI_STORAGE_KEY);
    if (!raw) return DEFAULT_ALUMNI;
    const parsed = JSON.parse(raw) as AlumniProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_ALUMNI;
    return parsed.slice(0, MAX_ALUMNI).map((a) => normalizeAlumniProfile(a));
  } catch {
    return DEFAULT_ALUMNI;
  }
}

export async function loadAlumniFromIdbCache(): Promise<AlumniProfile[] | null> {
  const cached = await readIdbCache<AlumniProfile[]>(ALUMNI_STORAGE_KEY);
  if (!Array.isArray(cached) || cached.length === 0) return null;
  return cached.slice(0, MAX_ALUMNI).map((a) => normalizeAlumniProfile(a));
}

export function saveAlumni(list: AlumniProfile[]): boolean {
  const bounded = list.slice(0, MAX_ALUMNI);
  void writeIdbCache(ALUMNI_STORAGE_KEY, bounded);
  try {
    localStorage.setItem(ALUMNI_STORAGE_KEY, JSON.stringify(bounded));
    return true;
  } catch {
    try {
      const withPortraitsOnly = bounded.map((a) => ({
        ...a,
        customPhotos: [],
      }));
      localStorage.setItem(
        ALUMNI_STORAGE_KEY,
        JSON.stringify(withPortraitsOnly)
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function resetAlumniToDefault(): AlumniProfile[] {
  void deleteIdbCache(ALUMNI_STORAGE_KEY);
  try {
    localStorage.removeItem(ALUMNI_STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_ALUMNI;
}

export function createBlankAlumni(existingCount: number): AlumniProfile {
  const idx = existingCount + 1;
  return {
    id: `alumni-${Date.now().toString(36)}`,
    honorific: 'Anh',
    name: `Cựu thành viên #${idx}`,
    daysTogether: 360,
    minutesTogether: 360 * 1440,
    cardTitle: 'Mảnh ghép nhà Unicorn',
    portraitUrl: '',
    avatarSeed: 100 + idx,
    avatarPalette: ['#FDE68A', '#F472B6', '#6366F1'],
    customPhotos: [],
  };
}

export type UnifiedLookupOutcome =
  | { status: 'matched'; kind: 'member'; member: MemberProfile }
  | { status: 'matched'; kind: 'alumni'; alumni: AlumniProfile }
  | { status: 'ambiguous'; count: number }
  | { status: 'not_found' };

export function lookupWrappedEntry(
  members: MemberProfile[],
  alumniList: AlumniProfile[],
  rawName: string,
  rawMssv?: string
): UnifiedLookupOutcome {
  const normInput = normalizeVietnameseText(rawName);
  const normMssv = normalizeVietnameseText(rawMssv || '');

  if (!normInput && !normMssv) {
    return { status: 'not_found' };
  }

  // If MSSV is actively provided, disambiguate members directly
  if (normMssv) {
    const memberRes = lookupMemberForEntry(members, rawName, rawMssv);
    if (memberRes.status === 'matched') {
      return { status: 'matched', kind: 'member', member: memberRes.member };
    }
    if (memberRes.status === 'ambiguous') {
      return memberRes;
    }
  }

  const inputBare = stripHonorificPrefix(normInput);

  // Check exact / stripped match against 50 members first (exact full name)
  const memberRes = lookupMemberForEntry(members, rawName);
  if (memberRes.status === 'matched') {
    return { status: 'matched', kind: 'member', member: memberRes.member };
  }
  if (memberRes.status === 'ambiguous') {
    return memberRes;
  }

  // Check Alumni list (case-insensitive, diacritic-insensitive, optional leading "Anh"/"Chị")
  const matchAlumni = (list: AlumniProfile[]) =>
    list.filter((a) => {
      const fullDisplayNorm = normalizeVietnameseText(getAlumniDisplayName(a));
      const bareNameNorm = stripHonorificPrefix(normalizeVietnameseText(a.name));
      const idNorm = normalizeVietnameseText(a.id);
      return (
        fullDisplayNorm === normInput ||
        bareNameNorm === normInput ||
        bareNameNorm === inputBare ||
        idNorm === normInput
      );
    });

  const alumniMatches = matchAlumni(alumniList);
  if (alumniMatches.length >= 1) {
    return { status: 'matched', kind: 'alumni', alumni: alumniMatches[0] };
  }

  // Fallback for Founder / Special Guest if Firestore has not synced her profile yet
  const founderMatches = matchAlumni([FOUNDER_ALUMNI_PROFILE]);
  if (founderMatches.length >= 1) {
    return { status: 'matched', kind: 'alumni', alumni: founderMatches[0] };
  }

  // Also check bare name (if user typed "Anh Minh Anh" for a member)
  if (inputBare && inputBare !== normInput) {
    const bareMemberMatches = members.filter(
      (m) => stripHonorificPrefix(normalizeVietnameseText(m.name)) === inputBare
    );
    if (bareMemberMatches.length === 1) {
      return { status: 'matched', kind: 'member', member: bareMemberMatches[0] };
    }
    if (bareMemberMatches.length > 1) {
      return { status: 'ambiguous', count: bareMemberMatches.length };
    }
  }

  return { status: 'not_found' };
}

function toFirestoreAlumniDoc(alumni: AlumniProfile) {
  const clean = normalizeAlumniProfile(alumni);
  return {
    ...clean,
    visibility: 'public' as const,
    updatedAt: serverTimestamp(),
  };
}

function fromFirestoreAlumniDoc(
  data: DocumentData,
  docId: string
): AlumniProfile | null {
  if (!data || typeof data !== 'object') return null;
  const resolvedId = typeof data.id === 'string' && data.id ? data.id : docId;
  return normalizeAlumniProfile({
    ...(data as Partial<AlumniProfile>),
    id: resolvedId,
  } as AlumniProfile);
}

export function subscribeAlumniFromFirestore(
  onAlumni: (alumni: AlumniProfile[]) => void,
  onSyncStatus?: (status: MembersSyncStatus) => void
): () => void {
  if (!db) {
    onSyncStatus?.('fallback');
    return () => {};
  }

  void testConnection();

  const alumniQuery = query(
    collection(db, 'alumni'),
    where('visibility', '==', 'public'),
    limit(MAX_ALUMNI)
  );

  const unsubscribe = onSnapshot(
    alumniQuery,
    (snapshot) => {
      if (snapshot.empty) {
        onSyncStatus?.('cloud-empty');
        return;
      }

      const defaultOrder = new Map(DEFAULT_ALUMNI.map((a, idx) => [a.id, idx]));
      const parsed = snapshot.docs
        .map((d) => fromFirestoreAlumniDoc(d.data(), d.id))
        .filter((a): a is AlumniProfile => a !== null)
        .sort((a, b) => {
          const ia = defaultOrder.get(a.id) ?? 999;
          const ib = defaultOrder.get(b.id) ?? 999;
          if (ia !== ib) return ia - ib;
          return a.avatarSeed - b.avatarSeed;
        })
        .slice(0, MAX_ALUMNI);

      if (parsed.length > 0) {
        saveAlumni(parsed);
        onAlumni(parsed);
        onSyncStatus?.('cloud');
      } else {
        onSyncStatus?.('fallback');
      }
    },
    (error) => {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'alumni');
      console.warn('Firestore alumni listener fallback active:', JSON.stringify(info));
      onSyncStatus?.('fallback');
    }
  );

  return unsubscribe;
}

export async function fetchAlumniByIdFromFirestore(
  alumniId: string
): Promise<AlumniProfile | null> {
  if (!db) return null;
  const cleanId = sanitizeAlumniId(alumniId);
  const ref = doc(db, 'alumni', cleanId);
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
    return fromFirestoreAlumniDoc(data, snap.id);
  } catch (error) {
    const info = buildFirestoreErrorInfo(error, OperationType.GET, `alumni/${cleanId}`);
    console.warn('Firestore single alumni fetch fallback active:', JSON.stringify(info));
    return null;
  }
}

export async function loadPublicAlumniOnceFromFirestore(): Promise<{
  alumni: AlumniProfile[] | null;
  status: MembersSyncStatus;
}> {
  if (!db) {
    return { alumni: null, status: 'fallback' };
  }
  try {
    const alumniQuery = query(
      collection(db, 'alumni'),
      where('visibility', '==', 'public'),
      limit(MAX_ALUMNI)
    );
    const snapshot = await getDocs(alumniQuery);
    if (snapshot.empty) {
      return { alumni: null, status: 'cloud-empty' };
    }
    const defaultOrder = new Map(DEFAULT_ALUMNI.map((a, idx) => [a.id, idx]));
    const parsed = snapshot.docs
      .map((d) => fromFirestoreAlumniDoc(d.data(), d.id))
      .filter((a): a is AlumniProfile => a !== null)
      .sort((a, b) => {
        const ia = defaultOrder.get(a.id) ?? 999;
        const ib = defaultOrder.get(b.id) ?? 999;
        if (ia !== ib) return ia - ib;
        return a.avatarSeed - b.avatarSeed;
      })
      .slice(0, MAX_ALUMNI);

    if (parsed.length > 0) {
      saveAlumni(parsed);
      return { alumni: parsed, status: 'cloud' };
    }
    return { alumni: null, status: 'fallback' };
  } catch (error) {
    const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'alumni');
    console.warn('Firestore alumni one-time fetch fallback active:', JSON.stringify(info));
    return { alumni: null, status: 'fallback' };
  }
}

export async function saveAlumniToFirestore(alumni: AlumniProfile): Promise<AlumniProfile> {
  const clean = normalizeAlumniProfile(alumni);
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const path = `alumni/${clean.id}`;
  try {
    await setDoc(doc(db, 'alumni', clean.id), toFirestoreAlumniDoc(clean), {
      merge: true,
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAlumniFromFirestore(alumniId: string): Promise<void> {
  const cleanId = sanitizeAlumniId(alumniId);
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const path = `alumni/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'alumni', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAlumniBatchToFirestore(list: AlumniProfile[]): Promise<void> {
  if (!db) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const firestoreDb = db;
  const bounded = list.slice(0, MAX_ALUMNI);
  try {
    const batch = writeBatch(firestoreDb);
    for (const item of bounded) {
      const payload = toFirestoreAlumniDoc(item);
      batch.set(doc(firestoreDb, 'alumni', payload.id), payload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'alumni');
  }
}

export function findMissingDefaultAlumni(
  currentList: AlumniProfile[]
): AlumniProfile[] {
  const existingIds = new Set(currentList.map((a) => sanitizeAlumniId(a.id)));
  const existingDisplayNorms = new Set(
    currentList.map((a) => normalizeVietnameseText(getAlumniDisplayName(a)))
  );
  const existingBareNorms = new Set(
    currentList.map((a) => stripHonorificPrefix(normalizeVietnameseText(a.name)))
  );

  return DEFAULT_ALUMNI.filter((defItem) => {
    const defId = sanitizeAlumniId(defItem.id);
    const defDisplayNorm = normalizeVietnameseText(getAlumniDisplayName(defItem));
    const defBareNorm = stripHonorificPrefix(normalizeVietnameseText(defItem.name));
    return (
      !existingIds.has(defId) &&
      !existingDisplayNorms.has(defDisplayNorm) &&
      !existingBareNorms.has(defBareNorm)
    );
  }).map((item) => normalizeAlumniProfile(item));
}

export function buildRestoredAlumniList(currentList: AlumniProfile[]): {
  nextList: AlumniProfile[];
  addedItems: AlumniProfile[];
} {
  const normalizedCurrent = currentList
    .slice(0, MAX_ALUMNI)
    .map((a) => normalizeAlumniProfile(a));
  const missing = findMissingDefaultAlumni(normalizedCurrent);
  const availableSlots = Math.max(0, MAX_ALUMNI - normalizedCurrent.length);
  const addedItems = missing.slice(0, availableSlots);

  if (addedItems.length === 0) {
    return { nextList: normalizedCurrent, addedItems: [] };
  }

  const defaultOrder = new Map(DEFAULT_ALUMNI.map((a, idx) => [a.id, idx]));
  const nextList = [...normalizedCurrent, ...addedItems]
    .sort((a, b) => {
      const ia = defaultOrder.get(a.id) ?? 999;
      const ib = defaultOrder.get(b.id) ?? 999;
      if (ia !== ib) return ia - ib;
      return a.avatarSeed - b.avatarSeed;
    })
    .slice(0, MAX_ALUMNI);

  return { nextList, addedItems };
}

export async function restoreMissingAlumniInFirestore(
  currentList: AlumniProfile[]
): Promise<{ alumni: AlumniProfile[]; addedItems: AlumniProfile[] }> {
  const { nextList, addedItems } = buildRestoredAlumniList(currentList);
  saveAlumni(nextList);

  if (!db || addedItems.length === 0) {
    return { alumni: nextList, addedItems };
  }

  const firestoreDb = db;
  try {
    const batch = writeBatch(firestoreDb);
    for (const item of addedItems) {
      const payload = toFirestoreAlumniDoc(item);
      batch.set(doc(firestoreDb, 'alumni', payload.id), payload);
    }
    await batch.commit();
    return { alumni: nextList, addedItems };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'alumni');
  }
}

export async function resetAlumniInFirestore(
  currentList: AlumniProfile[]
): Promise<AlumniProfile[]> {
  const defaults = resetAlumniToDefault();
  if (!db) return defaults;
  const firestoreDb = db;
  const defaultIds = new Set(defaults.map((a) => a.id));
  try {
    const batch = writeBatch(firestoreDb);
    for (const existing of currentList) {
      if (!defaultIds.has(existing.id)) {
        batch.delete(doc(firestoreDb, 'alumni', sanitizeAlumniId(existing.id)));
      }
    }
    for (const defItem of defaults) {
      const payload = toFirestoreAlumniDoc(defItem);
      batch.set(doc(firestoreDb, 'alumni', payload.id), payload);
    }
    await batch.commit();
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'alumni');
  }
}
