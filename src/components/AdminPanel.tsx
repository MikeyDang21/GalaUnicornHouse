import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Eye,
  ImagePlus,
  Lock,
  LogIn,
  LogOut,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  ADMIN_PIN,
  AlumniHonorific,
  AlumniProfile,
  MAX_ALUMNI,
  MAX_ALUMNI_CUSTOM_PHOTOS,
  MAX_MEMBERS,
  MemberProfile,
  UnicornActivityEntry,
  UnicornActivityId,
} from '../types';
import { MemberPortrait } from './MemberPortrait';
import { UnicornMark } from './UnicornMark';
import {
  compressAlumniMemoryPhotoFile,
  compressPortraitFile,
} from '../utils/imageCompressor';
import {
  MAX_TOTAL_ACTIVITIES,
  UNICORN_ACTIVITIES,
  applyActivitySyncToMember,
  clampActivityPoints,
  createCustomActivityEntry,
  getAllParticipatedProjects,
  getCustomActivityPalette,
  isCustomActivityId,
  normalizeActivities,
  stripScoreImpact,
} from '../utils/unicornScoring';
import {
  DEFAULT_BACK_TRAITS,
  DEFAULT_MEMBER_DAYS,
  DEFAULT_MEMBER_MINUTES,
  MembersSyncStatus,
  createBlankMember,
  formatMemberNumber,
  getMemberMinutes,
  normalizeVietnameseText,
} from '../data/members';
import {
  DEFAULT_ALUMNI,
  createBlankAlumni,
  findMissingDefaultAlumni,
  formatAlumniNumber,
  getAlumniDisplayName,
  isFounderAlumni,
} from '../data/alumni';
import {
  ADMIN_EMAILS,
  auth,
  googleProvider,
  isAuthorizedAdminEmail,
  isFirebaseConfigured,
} from '../lib/firebase';
import {
  ALL_DEFAULT_MUSIC_TRACKS,
  DEFAULT_THEME_TRACK,
  FOUNDER_SLIDE_LABELS,
  FOUNDER_SLIDE_TRACKS,
  MEMBER_SLIDE_LABELS,
  MEMBER_SLIDE_TRACKS,
  SHARED_SLIDE_LABELS,
  SHARED_SLIDE_TRACKS,
  TrackStartMap,
  formatSecondsToMmSs,
  getAllEffectiveMusicTracks,
  getDefaultTrackStartSeconds,
  getEffectiveFounderSlideTracks,
  getEffectiveMemberSlideTracks,
  sanitizeTrackStartMap,
  sanitizeTrackStartSeconds,
} from '../data/projectTracks';
import { MusicChorusEditor } from './MusicChorusManager';

export interface CloudWriteResult {
  localSaved: boolean;
  cloudSaved: boolean;
  message?: string;
}

interface AdminPanelProps {
  members: MemberProfile[];
  syncStatus: MembersSyncStatus;
  alumni: AlumniProfile[];
  alumniSyncStatus: MembersSyncStatus;
  musicTrackStarts: TrackStartMap;
  onSaveMusicStarts: (nextStarts: TrackStartMap) => Promise<CloudWriteResult>;
  onUpsertMember: (
    member: MemberProfile,
    nextList: MemberProfile[]
  ) => Promise<CloudWriteResult>;
  onBatchUpdateMembers: (
    nextList: MemberProfile[],
    changedIds?: string[]
  ) => Promise<CloudWriteResult>;
  onDeleteMember: (
    memberId: string,
    nextList: MemberProfile[]
  ) => Promise<CloudWriteResult>;
  onResetDefaults: () => Promise<CloudWriteResult>;
  onSyncAllToCloud: () => Promise<CloudWriteResult>;
  onPreviewMember: (member: MemberProfile) => void;
  onUpsertAlumni: (
    alumniItem: AlumniProfile,
    nextList: AlumniProfile[]
  ) => Promise<CloudWriteResult>;
  onDeleteAlumni: (
    alumniId: string,
    nextList: AlumniProfile[]
  ) => Promise<CloudWriteResult>;
  onResetAlumniDefaults: () => Promise<CloudWriteResult>;
  onRestoreMissingAlumni: () => Promise<
    CloudWriteResult & { addedCount: number; restoredNames: string[] }
  >;
  onSyncAllAlumniToCloud: () => Promise<CloudWriteResult>;
  onPreviewAlumni: (alumniItem: AlumniProfile) => void;
  onBackHome: () => void;
}

interface EventCatalogEntry {
  key: string;
  isCustom: boolean;
  fixedId?: UnicornActivityId;
  title: string;
  description: string;
  rolePlaceholder: string;
  defaultRole: string;
  defaultPoints: number;
  palette: [string, string];
  badge?: string;
  normalizedTitle: string;
}

interface EventMemberDraft {
  participated: boolean;
  role: string;
  points: number;
  imageUrl?: string;
}

const MAX_ALUMNI_FIRESTORE_JSON_BYTES = 920_000;

export const AdminPanel: React.FC<AdminPanelProps> = ({
  members,
  syncStatus,
  alumni,
  alumniSyncStatus,
  musicTrackStarts,
  onSaveMusicStarts,
  onUpsertMember,
  onBatchUpdateMembers,
  onDeleteMember,
  onResetDefaults,
  onSyncAllToCloud,
  onPreviewMember,
  onUpsertAlumni,
  onDeleteAlumni,
  onResetAlumniDefaults,
  onRestoreMissingAlumni,
  onSyncAllAlumniToCloud,
  onPreviewAlumni,
  onBackHome,
}) => {
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('unicorn_admin_pin_unlocked') === '1';
    } catch {
      return false;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [authUser, setAuthUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(isFirebaseConfigured && auth && !auth.currentUser)
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  const isAuthorizedGoogleAdmin = Boolean(
    authUser && isAuthorizedAdminEmail(authUser.email)
  );
  const unlocked = pinUnlocked || isAuthorizedGoogleAdmin;

  const [activeTab, setActiveTab] = useState<'members' | 'events' | 'alumni' | 'music'>('members');
  const [selectedTrackId, setSelectedTrackId] = useState<string>(DEFAULT_THEME_TRACK.videoId);
  const [musicSearch, setMusicSearch] = useState('');
  const [musicDraftStarts, setMusicDraftStarts] = useState<TrackStartMap>(() =>
    sanitizeTrackStartMap(musicTrackStarts)
  );
  const [isMusicDirty, setIsMusicDirty] = useState(false);
  const isMusicDirtyRef = useRef(isMusicDirty);
  isMusicDirtyRef.current = isMusicDirty;

  const [selectedId, setSelectedId] = useState<string>(members[0]?.id || '');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<MemberProfile | null>(members[0] || null);
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
  const [uploadingActivityId, setUploadingActivityId] = useState<string | null>(null);
  const [showCustomActivityForm, setShowCustomActivityForm] = useState(false);
  const [customActivityTitle, setCustomActivityTitle] = useState('');

  const [selectedEventKey, setSelectedEventKey] = useState<string>('on-thi-tieng-anh');
  const [eventSearch, setEventSearch] = useState('');
  const [eventParticipantSearch, setEventParticipantSearch] = useState('');
  const [eventAddSearch, setEventAddSearch] = useState('');
  const [extraCustomEvents, setExtraCustomEvents] = useState<EventCatalogEntry[]>([]);
  const [showNewEventForm, setShowNewEventForm] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [showQuickNewMember, setShowQuickNewMember] = useState(false);
  const [quickNewMemberName, setQuickNewMemberName] = useState('');
  const [quickNewMemberMssv, setQuickNewMemberMssv] = useState('');
  const [eventPendingMap, setEventPendingMap] = useState<Record<string, EventMemberDraft>>({});
  const [eventSelectedToAdd, setEventSelectedToAdd] = useState<string[]>([]);
  const [eventDefaultRoleDraft, setEventDefaultRoleDraft] = useState<string>('');
  const [eventCustomTitleDraft, setEventCustomTitleDraft] = useState<string>('');
  const [uploadingEventImage, setUploadingEventImage] = useState(false);
  const eventImageInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAlumniId, setSelectedAlumniId] = useState<string>(alumni[0]?.id || '');
  const [alumniSearch, setAlumniSearch] = useState('');
  const [alumniDraft, setAlumniDraft] = useState<AlumniProfile | null>(alumni[0] || null);
  const [isAlumniDirty, setIsAlumniDirty] = useState(false);
  const [hasAlumniRemoteUpdate, setHasAlumniRemoteUpdate] = useState(false);
  const [uploadingAlumniPhotos, setUploadingAlumniPhotos] = useState(false);
  const [dragOverMemoryDrop, setDragOverMemoryDrop] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const [copiedLink, setCopiedLink] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activityFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const alumniPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const alumniMemoryInputRef = useRef<HTMLInputElement | null>(null);

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const lastCloudMemberJsonRef = useRef<string>(
    members[0] ? JSON.stringify(members[0]) : ''
  );

  const isAlumniDirtyRef = useRef(isAlumniDirty);
  isAlumniDirtyRef.current = isAlumniDirty;
  const lastCloudAlumniJsonRef = useRef<string>(
    alumni[0] ? JSON.stringify(alumni[0]) : ''
  );

  const [confirmResetArmed, setConfirmResetArmed] = useState<'members' | 'alumni' | 'music' | null>(null);

  useEffect(() => {
    if (!confirmResetArmed) return;
    const timer = window.setTimeout(() => setConfirmResetArmed(null), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmResetArmed]);

  useEffect(() => {
    if (!isMusicDirtyRef.current) {
      setMusicDraftStarts(sanitizeTrackStartMap(musicTrackStarts));
    }
  }, [musicTrackStarts]);

  useEffect(() => {
    if (!auth) {
      setAuthChecking(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthChecking(false);
    });
    return unsubscribe;
  }, []);

  // Keep Member selection valid & detect remote Firestore updates without overwriting local edits
  useEffect(() => {
    if (members.length === 0) return;
    const match = members.find((m) => m.id === selectedId);
    if (!match) {
      const fallback = members[0];
      setSelectedId(fallback.id);
      setDraft(JSON.parse(JSON.stringify(fallback)) as MemberProfile);
      lastCloudMemberJsonRef.current = JSON.stringify(fallback);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      return;
    }

    const matchJson = JSON.stringify(match);
    if (matchJson === lastCloudMemberJsonRef.current) {
      if (hasRemoteUpdate) setHasRemoteUpdate(false);
      return;
    }

    if (!isDirtyRef.current) {
      setDraft(JSON.parse(JSON.stringify(match)) as MemberProfile);
      lastCloudMemberJsonRef.current = matchJson;
      setHasRemoteUpdate(false);
    } else {
      setHasRemoteUpdate(true);
    }
  }, [members, selectedId, hasRemoteUpdate]);

  // Keep Alumni selection valid & detect true remote updates from Firestore without reacting to local keystrokes
  useEffect(() => {
    if (alumni.length === 0) return;
    const match = alumni.find((a) => a.id === selectedAlumniId);
    if (!match) {
      const fallback = alumni[0];
      setSelectedAlumniId(fallback.id);
      setAlumniDraft(JSON.parse(JSON.stringify(fallback)) as AlumniProfile);
      lastCloudAlumniJsonRef.current = JSON.stringify(fallback);
      setIsAlumniDirty(false);
      setHasAlumniRemoteUpdate(false);
      return;
    }

    const matchJson = JSON.stringify(match);
    if (matchJson === lastCloudAlumniJsonRef.current) {
      if (hasAlumniRemoteUpdate) setHasAlumniRemoteUpdate(false);
      return;
    }

    if (!isAlumniDirtyRef.current) {
      setAlumniDraft(JSON.parse(JSON.stringify(match)) as AlumniProfile);
      lastCloudAlumniJsonRef.current = matchJson;
      setHasAlumniRemoteUpdate(false);
    } else {
      setHasAlumniRemoteUpdate(true);
    }
  }, [alumni, selectedAlumniId, hasAlumniRemoteUpdate]);

  const isSuongLeader = (m: MemberProfile): boolean => {
    const n = normalizeVietnameseText(m.name);
    return n.includes('suong') && n.includes('la thi kieu');
  };

  const compareMembersClean = (a: MemberProfile, b: MemberProfile): number => {
    const aSuong = isSuongLeader(a);
    const bSuong = isSuongLeader(b);
    if (aSuong !== bSuong) return aSuong ? -1 : 1;
    return a.name.localeCompare(b.name, 'vi');
  };

  const filteredList = useMemo(() => {
    const q = normalizeVietnameseText(search);
    const base = !q
      ? members
      : members.filter((m) => {
          const nameNorm = normalizeVietnameseText(m.name);
          const mssvNorm = normalizeVietnameseText(m.mssv || '');
          const roleNorm = normalizeVietnameseText(m.role);
          return (
            nameNorm.includes(q) ||
            mssvNorm.includes(q) ||
            roleNorm.includes(q)
          );
        });
    return [...base].sort(compareMembersClean);
  }, [members, search]);

  const missingDefaultAlumni = useMemo(
    () => findMissingDefaultAlumni(alumni),
    [alumni]
  );

  const filteredAlumniList = useMemo(() => {
    const q = normalizeVietnameseText(alumniSearch);
    if (!q) return alumni;
    return alumni.filter((a) => {
      const displayNorm = normalizeVietnameseText(getAlumniDisplayName(a));
      const titleNorm = normalizeVietnameseText(a.cardTitle);
      const idNorm = normalizeVietnameseText(a.id);
      return (
        displayNorm.includes(q) ||
        titleNorm.includes(q) ||
        idNorm.includes(q)
      );
    });
  }, [alumni, alumniSearch]);

  const eventCatalog = useMemo<EventCatalogEntry[]>(() => {
    const fixed: EventCatalogEntry[] = UNICORN_ACTIVITIES.map((def) => ({
      key: def.id,
      isCustom: false,
      fixedId: def.id,
      title: def.title,
      description: def.description,
      rolePlaceholder: def.rolePlaceholder,
      defaultRole: def.defaultRole,
      defaultPoints: def.defaultPoints,
      palette: def.palette,
      badge: def.badge,
      normalizedTitle: normalizeVietnameseText(def.title),
    }));

    const customByNorm = new Map<string, EventCatalogEntry>();
    for (const extra of extraCustomEvents) {
      customByNorm.set(extra.normalizedTitle, extra);
    }

    for (const m of members) {
      const acts = normalizeActivities(m.activities);
      for (const act of acts) {
        if (!isCustomActivityId(act.id)) continue;
        const cleanTitle = (act.title || '').trim();
        if (!cleanTitle) continue;
        const norm = normalizeVietnameseText(cleanTitle);
        if (!norm || customByNorm.has(norm)) continue;
        customByNorm.set(norm, {
          key: `custom:${norm}`,
          isCustom: true,
          title: cleanTitle,
          description: 'Sự kiện thêm ngoài 8 hoạt động cố định',
          rolePlaceholder: 'Trưởng ban, Hậu cần, Media, Thành viên tham gia...',
          defaultRole: 'Thành viên tham gia',
          defaultPoints:
            typeof act.points === 'number' && Number.isFinite(act.points)
              ? clampActivityPoints(act.points)
              : 5_000,
          palette: getCustomActivityPalette(act.id),
          normalizedTitle: norm,
        });
      }
    }

    return [...fixed, ...Array.from(customByNorm.values())];
  }, [members, extraCustomEvents]);

  const selectedEvent = useMemo(
    () =>
      eventCatalog.find((e) => e.key === selectedEventKey) ?? eventCatalog[0] ?? null,
    [eventCatalog, selectedEventKey]
  );

  const countParticipantsForEvent = (ev: EventCatalogEntry): number => {
    let count = 0;
    for (const m of members) {
      const acts = normalizeActivities(m.activities);
      if (ev.isCustom) {
        if (
          acts.some(
            (a) =>
              isCustomActivityId(a.id) &&
              a.participated &&
              normalizeVietnameseText(a.title || '') === ev.normalizedTitle
          )
        ) {
          count += 1;
        }
      } else {
        if (acts.some((a) => a.id === ev.fixedId && a.participated)) {
          count += 1;
        }
      }
    }
    return count;
  };

  const filteredEventList = useMemo(() => {
    const q = normalizeVietnameseText(eventSearch);
    if (!q) return eventCatalog;
    return eventCatalog.filter(
      (ev) =>
        ev.normalizedTitle.includes(q) ||
        normalizeVietnameseText(ev.description).includes(q)
    );
  }, [eventCatalog, eventSearch]);

  const getBaseEventEntry = (
    m: MemberProfile,
    ev: EventCatalogEntry
  ): UnicornActivityEntry | null => {
    const acts = normalizeActivities(m.activities);
    if (ev.isCustom) {
      return (
        acts.find(
          (a) =>
            isCustomActivityId(a.id) &&
            normalizeVietnameseText(a.title || '') === ev.normalizedTitle
        ) ?? null
      );
    }
    return acts.find((a) => a.id === ev.fixedId) ?? null;
  };

  const getEffectiveMemberEventState = (
    m: MemberProfile,
    ev: EventCatalogEntry
  ): EventMemberDraft => {
    const pending = eventPendingMap[m.id];
    if (pending) return pending;
    const base = getBaseEventEntry(m, ev);
    return {
      participated: Boolean(base?.participated),
      role: base?.role || '',
      points:
        typeof base?.points === 'number' && Number.isFinite(base.points)
          ? clampActivityPoints(base.points)
          : ev.defaultPoints,
      ...(base?.imageUrl ? { imageUrl: base.imageUrl } : {}),
    };
  };

  const selectEvent = (ev: EventCatalogEntry) => {
    setSelectedEventKey(ev.key);
    setEventPendingMap({});
    setEventSelectedToAdd([]);
    setEventParticipantSearch('');
    setEventAddSearch('');
    setEventDefaultRoleDraft(ev.defaultRole);
    setEventCustomTitleDraft(ev.title);
    setStatusMsg('');
  };

  useEffect(() => {
    if (!selectedEvent) return;
    setEventDefaultRoleDraft(selectedEvent.defaultRole);
    setEventCustomTitleDraft(selectedEvent.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEvent?.key]);

  const isEventDirty = Boolean(
    selectedEvent &&
      (Object.keys(eventPendingMap).length > 0 ||
        (selectedEvent.isCustom &&
          eventCustomTitleDraft.trim().length > 0 &&
          eventCustomTitleDraft.trim() !== selectedEvent.title))
  );

  const setFeedback = (msg: string, tone: 'ok' | 'warn' = 'ok') => {
    setStatusMsg(msg);
    setStatusTone(tone);
  };

  const applyDraftChange = (nextDraft: MemberProfile) => {
    setDraft(nextDraft);
    if (!isDirtyRef.current) setIsDirty(true);
  };

  const selectMember = (m: MemberProfile) => {
    setSelectedId(m.id);
    setDraft(JSON.parse(JSON.stringify(m)) as MemberProfile);
    lastCloudMemberJsonRef.current = JSON.stringify(m);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setShowCustomActivityForm(false);
    setStatusMsg('');
  };

  const handleReloadFromCloud = () => {
    const latest = members.find((m) => m.id === selectedId);
    if (!latest) return;
    setDraft(JSON.parse(JSON.stringify(latest)) as MemberProfile);
    lastCloudMemberJsonRef.current = JSON.stringify(latest);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setFeedback('Đã tải dữ liệu thành viên mới nhất từ Firestore.');
  };

  const handleAddMember = async () => {
    if (members.length >= MAX_MEMBERS) {
      setFeedback(`Đã đạt giới hạn tối đa ${MAX_MEMBERS} thành viên.`, 'warn');
      return;
    }
    setCloudBusy(true);
    try {
      const blank = createBlankMember(members.length);
      const next = [...members, blank];
      const res = await onUpsertMember(blank, next);
      selectMember(blank);
      if (res.cloudSaved) {
        setFeedback(
          res.message || 'Đã thêm thành viên mới và đồng bộ lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message || 'Đã thêm thành viên mới (lưu cục bộ).',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!draft) return false;
    setCloudBusy(true);
    try {
      const nextList = members.map((m) => (m.id === draft.id ? draft : m));
      const res = await onUpsertMember(draft, nextList);

      if (res.cloudSaved) {
        setDraft(JSON.parse(JSON.stringify(draft)) as MemberProfile);
        lastCloudMemberJsonRef.current = JSON.stringify(draft);
        setIsDirty(false);
        setHasRemoteUpdate(false);
        setFeedback(
          res.message ||
            'Đã lưu hồ sơ thành viên và đồng bộ thời gian thực lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
        return true;
      }
      if (res.localSaved) {
        setDraft(JSON.parse(JSON.stringify(draft)) as MemberProfile);
        lastCloudMemberJsonRef.current = JSON.stringify(draft);
        setIsDirty(false);
      }
      setFeedback(
        res.message ||
          (res.localSaved
            ? 'Đã lưu thông tin thành viên.'
            : 'Lỗi lưu trữ: dung lượng đã đạt giới hạn.'),
        res.localSaved && !isFirebaseConfigured ? 'ok' : 'warn'
      );
      return res.localSaved;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleApplyDefaultMinutesAll = async () => {
    setCloudBusy(true);
    try {
      const nextList = members.map((m) => ({
        ...m,
        daysTogether: DEFAULT_MEMBER_DAYS,
        minutesTogether: DEFAULT_MEMBER_MINUTES,
      }));
      const res = await onBatchUpdateMembers(nextList);
      if (draft) {
        const updatedDraft = nextList.find((m) => m.id === draft.id);
        if (updatedDraft) {
          setDraft(JSON.parse(JSON.stringify(updatedDraft)) as MemberProfile);
          lastCloudMemberJsonRef.current = JSON.stringify(updatedDraft);
          setIsDirty(false);
        }
      }
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã đặt toàn bộ ${nextList.length} thành viên về ${formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút và đồng bộ Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã cập nhật ${formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút cho ${nextList.length} thành viên.`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleDeleteMember = async () => {
    if (!draft) return;
    if (members.length <= 1) {
      setFeedback('Cần giữ lại ít nhất 1 thành viên.', 'warn');
      return;
    }
    setCloudBusy(true);
    try {
      const targetId = draft.id;
      const next = members.filter((m) => m.id !== targetId);
      const res = await onDeleteMember(targetId, next);
      selectMember(next[0]);
      if (res.cloudSaved) {
        setFeedback('Đã xóa thành viên khỏi Firestore.');
      } else {
        setFeedback(
          res.message || 'Đã xóa thành viên.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadPortrait = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingImg(true);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 480, 0.82);
      const updated = { ...draft, portraitUrl: compressed };
      setDraft(updated);
      const next = members.map((m) => (m.id === updated.id ? updated : m));
      const res = await onUpsertMember(updated, next);
      lastCloudMemberJsonRef.current = JSON.stringify(updated);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      if (res.cloudSaved) {
        setFeedback('Đã nén ảnh (<500KB) và lưu trực tiếp lên Firestore.');
      } else if (res.localSaved) {
        setFeedback(
          res.message || 'Đã nén vuông 480x480 và cập nhật ảnh chân dung.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      } else {
        setFeedback('Ảnh đã nén nhưng vượt giới hạn lưu trữ trình duyệt.', 'warn');
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh này.',
        'warn'
      );
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateActivityEntry = (
    activityId: string,
    patch: Partial<UnicornActivityEntry>
  ) => {
    if (!draft) return;
    const base = normalizeActivities(draft.activities);
    const nextActivities = base.map((entry) =>
      entry.id === activityId ? { ...entry, ...patch } : entry
    );
    const synced = applyActivitySyncToMember({
      ...draft,
      activities: nextActivities,
    });
    applyDraftChange(synced);
  };

  const handleAddCustomActivity = (e?: React.FormEvent, presetTitle?: string) => {
    if (e) e.preventDefault();
    if (!draft) return;
    const base = normalizeActivities(draft.activities);
    if (base.length >= MAX_TOTAL_ACTIVITIES) {
      setFeedback(`Mỗi thành viên tối đa ${MAX_TOTAL_ACTIVITIES} hoạt động.`, 'warn');
      return;
    }
    const rawTitle = (presetTitle ?? customActivityTitle).trim().slice(0, 160);
    if (!rawTitle) {
      setFeedback('Vui lòng nhập tên hoạt động / sự kiện.', 'warn');
      return;
    }
    const created = createCustomActivityEntry(rawTitle, 5000);
    const synced = applyActivitySyncToMember({
      ...draft,
      activities: [...base, created],
    });
    applyDraftChange(synced);
    if (!presetTitle) {
      setCustomActivityTitle('');
      setShowCustomActivityForm(false);
    }
    setFeedback(`Đã thêm sự kiện "${rawTitle}" cho ${draft.name}. Nhớ bấm Lưu để đồng bộ.`);
  };

  const handleRemoveCustomActivity = (activityId: string) => {
    if (!draft) return;
    const base = normalizeActivities(draft.activities);
    const nextActivities = base.filter((entry) => entry.id !== activityId);
    const synced = applyActivitySyncToMember({
      ...draft,
      activities: nextActivities,
    });
    applyDraftChange(synced);
  };

  const handleUploadActivityImage = async (
    activityId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingActivityId(activityId);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 200, 0.78);
      if (compressed.length > 140_000) {
        setFeedback('Ảnh sự kiện quá lớn, vui lòng chọn ảnh khác nhẹ hơn.', 'warn');
        return;
      }
      const base = normalizeActivities(draft.activities);
      const nextActivities = base.map((entry) =>
        entry.id === activityId
          ? { ...entry, participated: true, imageUrl: compressed }
          : entry
      );
      const synced = applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      });
      setDraft(synced);
      const next = members.map((m) => (m.id === synced.id ? synced : m));
      const res = await onUpsertMember(synced, next);
      lastCloudMemberJsonRef.current = JSON.stringify(synced);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      if (res.cloudSaved) {
        setFeedback('Đã lưu ảnh kỷ niệm Slide 4 và đồng bộ lên Firestore.');
      } else {
        setFeedback(
          res.message || 'Đã cập nhật ảnh kỷ niệm Slide 4.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh sự kiện.',
        'warn'
      );
    } finally {
      setUploadingActivityId(null);
      const inputEl = activityFileInputRefs.current[activityId];
      if (inputEl) inputEl.value = '';
    }
  };

  const handleRemoveActivityImage = (activityId: string) => {
    if (!draft) return;
    const base = normalizeActivities(draft.activities);
    const nextActivities = base.map((entry) => {
      if (entry.id !== activityId) return entry;
      const { imageUrl: _removed, ...rest } = entry;
      return rest;
    });
    const synced = applyActivitySyncToMember({
      ...draft,
      activities: nextActivities,
    });
    applyDraftChange(synced);
  };

  const handleCopyShareLink = () => {
    if (!draft) return;
    const url = `${window.location.origin}/?member=${encodeURIComponent(draft.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const applyAlumniDraftChange = (nextDraft: AlumniProfile) => {
    setAlumniDraft(nextDraft);
    if (!isAlumniDirtyRef.current) setIsAlumniDirty(true);
  };

  const selectAlumni = (a: AlumniProfile) => {
    setSelectedAlumniId(a.id);
    setAlumniDraft(JSON.parse(JSON.stringify(a)) as AlumniProfile);
    lastCloudAlumniJsonRef.current = JSON.stringify(a);
    setIsAlumniDirty(false);
    setHasAlumniRemoteUpdate(false);
    setStatusMsg('');
  };

  const handleReloadAlumniFromCloud = () => {
    const latest = alumni.find((a) => a.id === selectedAlumniId);
    if (!latest) return;
    setAlumniDraft(JSON.parse(JSON.stringify(latest)) as AlumniProfile);
    lastCloudAlumniJsonRef.current = JSON.stringify(latest);
    setIsAlumniDirty(false);
    setHasAlumniRemoteUpdate(false);
    setFeedback('Đã tải dữ liệu Cựu thành viên mới nhất từ Firestore.');
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().toUpperCase() === ADMIN_PIN) {
      setPinUnlocked(true);
      try {
        sessionStorage.setItem('unicorn_admin_pin_unlocked', '1');
      } catch {
        // ignore storage errors
      }
      setPinError('');
    } else {
      setPinError('Mã PIN không chính xác. Vui lòng thử lại.');
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setAuthBusy(true);
    setPinError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isAuthorizedAdminEmail(cred.user?.email)) {
        setFeedback('Đã đăng nhập tài khoản Google Admin & đồng bộ Firestore.');
      } else {
        setFeedback(
          `Tài khoản ${cred.user?.email || ''} chưa có trong danh sách ADMIN_EMAILS.`,
          'warn'
        );
      }
    } catch {
      const msg =
        'Đăng nhập Google chưa hoàn tất. Vui lòng cho phép popup và thử lại.';
      setPinError(msg);
      setFeedback(msg, 'warn');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    if (!auth) return;
    setAuthBusy(true);
    try {
      await signOut(auth);
      setFeedback('Đã đăng xuất tài khoản Google Admin.', 'warn');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateMusicTrackStart = (videoId: string, nextSeconds: number) => {
    setMusicDraftStarts((prev) => ({
      ...prev,
      [videoId]: sanitizeTrackStartSeconds(nextSeconds),
    }));
    setIsMusicDirty(true);
  };

  const handleResetTrackDefault = (videoId: string) => {
    setMusicDraftStarts((prev) => {
      const next = { ...prev };
      delete next[videoId];
      return next;
    });
    setIsMusicDirty(true);
  };

  const handleSaveMusicChorusSettings = async () => {
    setCloudBusy(true);
    try {
      const res = await onSaveMusicStarts(sanitizeTrackStartMap(musicDraftStarts));
      setIsMusicDirty(false);
      if (res.cloudSaved) {
        setFeedback('Đã lưu điểm điệp khúc của các bài hát & đồng bộ lên Firestore.');
      } else {
        setFeedback(
          res.message || 'Đã lưu điểm điệp khúc trên thiết bị này.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleResetAll = async () => {
    setConfirmResetArmed(null);
    setCloudBusy(true);
    try {
      if (activeTab === 'music') {
        const res = await onSaveMusicStarts({});
        setMusicDraftStarts({});
        setIsMusicDirty(false);
        if (res.cloudSaved) {
          setFeedback('Đã đặt lại toàn bộ điệp khúc về mặc định ban đầu & đồng bộ Firestore.');
        } else {
          setFeedback(
            res.message || 'Đã đặt lại điệp khúc mặc định trên thiết bị.',
            isFirebaseConfigured ? 'warn' : 'ok'
          );
        }
        return;
      }
      const res =
        activeTab === 'alumni'
          ? await onResetAlumniDefaults()
          : await onResetDefaults();
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            (activeTab === 'alumni'
              ? `Đã khôi phục ${DEFAULT_ALUMNI.length} hồ sơ Cựu thành viên & Khách mời mẫu lên Firestore.`
              : 'Đã khôi phục dữ liệu mẫu lên Firestore.'),
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            (activeTab === 'alumni'
              ? `Đã khôi phục ${DEFAULT_ALUMNI.length} hồ sơ Cựu thành viên & Khách mời mẫu ban đầu.`
              : 'Đã khôi phục dữ liệu mẫu ban đầu.'),
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleRestoreMissingAlumni = async () => {
    setCloudBusy(true);
    try {
      const res = await onRestoreMissingAlumni();
      if (res.addedCount === 0) {
        setFeedback(
          res.message ||
            `Danh sách Cựu thành viên & Khách mời đã có đầy đủ cả ${DEFAULT_ALUMNI.length} hồ sơ gốc.`
        );
      } else if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã khôi phục & đồng bộ ${res.addedCount} hồ sơ bị thiếu lên Firestore (${res.restoredNames.join(', ')}) mà không ghi đè dữ liệu hiện có.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã khôi phục ${res.addedCount} hồ sơ bị thiếu (${res.restoredNames.join(', ')}).`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSyncSeedToCloud = async () => {
    setCloudBusy(true);
    try {
      const res =
        activeTab === 'alumni'
          ? await onSyncAllAlumniToCloud()
          : await onSyncAllToCloud();
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            (activeTab === 'alumni'
              ? 'Đã đẩy danh sách Cựu thành viên lên Firestore.'
              : 'Đã đẩy toàn bộ danh sách thành viên lên Firestore.'),
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(res.message || 'Chưa thể đồng bộ lên Firestore.', 'warn');
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleAddAlumni = async () => {
    if (alumni.length >= MAX_ALUMNI) {
      setFeedback(`Đã đạt giới hạn tối đa ${MAX_ALUMNI} cựu thành viên.`, 'warn');
      return;
    }
    setCloudBusy(true);
    try {
      const blank = createBlankAlumni(alumni.length);
      const next = [...alumni, blank];
      const res = await onUpsertAlumni(blank, next);
      selectAlumni(blank);
      if (res.cloudSaved) {
        setFeedback(
          res.message || 'Đã thêm cựu thành viên mới và đồng bộ lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message || 'Đã thêm cựu thành viên mới (lưu cục bộ).',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveAlumniDraft = async (): Promise<boolean> => {
    if (!alumniDraft) return false;
    if (JSON.stringify(alumniDraft).length > MAX_ALUMNI_FIRESTORE_JSON_BYTES) {
      setFeedback(
        'Tổng dung lượng ảnh chân dung và ảnh kỷ niệm vượt ngưỡng an toàn (~920KB). Hãy xóa bớt ảnh trước khi lưu.',
        'warn'
      );
      return false;
    }
    setCloudBusy(true);
    try {
      const next = alumni.map((a) => (a.id === alumniDraft.id ? alumniDraft : a));
      const res = await onUpsertAlumni(alumniDraft, next);
      if (res.cloudSaved) {
        setIsAlumniDirty(false);
        setHasAlumniRemoteUpdate(false);
        setFeedback(
          res.message ||
            'Đã lưu hồ sơ Cựu thành viên và đồng bộ thời gian thực lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
        return true;
      }
      if (res.localSaved) {
        setIsAlumniDirty(false);
      }
      setFeedback(
        res.message ||
          (res.localSaved
            ? 'Đã lưu thông tin Cựu thành viên.'
            : 'Lỗi lưu trữ: dung lượng localStorage đã đạt giới hạn.'),
        res.localSaved && !isFirebaseConfigured ? 'ok' : 'warn'
      );
      return res.localSaved;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleDeleteAlumni = async () => {
    if (!alumniDraft) return;
    if (alumni.length <= 1) {
      setFeedback('Cần giữ lại ít nhất 1 cựu thành viên.', 'warn');
      return;
    }
    setCloudBusy(true);
    try {
      const targetId = alumniDraft.id;
      const next = alumni.filter((a) => a.id !== targetId);
      const res = await onDeleteAlumni(targetId, next);
      selectAlumni(next[0]);
      if (res.cloudSaved) {
        setFeedback('Đã xóa cựu thành viên khỏi Firestore.');
      } else {
        setFeedback(
          res.message || 'Đã xóa cựu thành viên.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadAlumniPortrait = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !alumniDraft) return;
    setUploadingImg(true);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 480, 0.82);
      const updated = { ...alumniDraft, portraitUrl: compressed };
      if (JSON.stringify(updated).length > MAX_ALUMNI_FIRESTORE_JSON_BYTES) {
        setFeedback(
          'Tổng dung lượng hồ sơ (chân dung + bộ ảnh) vượt giới hạn 1MB của Firestore. Vui lòng xóa bớt ảnh kỷ niệm trước.',
          'warn'
        );
        return;
      }
      setAlumniDraft(updated);
      const next = alumni.map((a) => (a.id === updated.id ? updated : a));
      const res = await onUpsertAlumni(updated, next);
      setIsAlumniDirty(false);
      setHasAlumniRemoteUpdate(false);
      if (res.cloudSaved) {
        setFeedback('Đã nén ảnh (<500KB) và lưu trực tiếp lên Firestore.');
      } else if (res.localSaved) {
        setFeedback(
          res.message || 'Đã nén vuông 480x480 và cập nhật ảnh chân dung.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      } else {
        setFeedback('Ảnh đã nén nhưng vượt giới hạn lưu trữ trình duyệt.', 'warn');
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh này.',
        'warn'
      );
    } finally {
      setUploadingImg(false);
      if (alumniPortraitInputRef.current) alumniPortraitInputRef.current.value = '';
    }
  };

  const processAlumniMemoryFiles = async (rawFiles: File[]) => {
    if (!alumniDraft) return;
    const imageFiles = rawFiles.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setFeedback('Vui lòng chọn các tệp hình ảnh (JPG, PNG, WebP...).', 'warn');
      return;
    }

    const remainingSlots = MAX_ALUMNI_CUSTOM_PHOTOS - alumniDraft.customPhotos.length;
    if (remainingSlots <= 0) {
      setFeedback(
        `Đã đạt tối đa ${MAX_ALUMNI_CUSTOM_PHOTOS} ảnh kỷ niệm riêng cho mỗi cựu thành viên.`,
        'warn'
      );
      return;
    }

    const filesToProcess = imageFiles.slice(0, remainingSlots);
    setUploadingAlumniPhotos(true);
    setStatusMsg('');

    try {
      const accumulated = [...alumniDraft.customPhotos];
      let skippedForSize = false;

      for (const file of filesToProcess) {
        const compressed = await compressAlumniMemoryPhotoFile(file);
        const candidate: AlumniProfile = {
          ...alumniDraft,
          customPhotos: [...accumulated, compressed],
        };
        if (JSON.stringify(candidate).length > MAX_ALUMNI_FIRESTORE_JSON_BYTES) {
          skippedForSize = true;
          break;
        }
        accumulated.push(compressed);
      }

      if (accumulated.length === alumniDraft.customPhotos.length) {
        setFeedback(
          'Bộ ảnh đã đạt giới hạn dung lượng Firestore (~920KB/hồ sơ). Hãy xóa bớt ảnh cũ nếu muốn thêm mới.',
          'warn'
        );
        return;
      }

      const updated: AlumniProfile = {
        ...alumniDraft,
        customPhotos: accumulated,
      };
      setAlumniDraft(updated);
      const next = alumni.map((a) => (a.id === updated.id ? updated : a));
      const res = await onUpsertAlumni(updated, next);
      setIsAlumniDirty(false);
      setHasAlumniRemoteUpdate(false);

      if (res.cloudSaved) {
        setFeedback(
          skippedForSize
            ? `Đã lưu ${accumulated.length}/${MAX_ALUMNI_CUSTOM_PHOTOS} ảnh lên Firestore (một số ảnh sau vượt giới hạn ~920KB nên được bỏ qua).`
            : `Đã nén và đồng bộ ${accumulated.length}/${MAX_ALUMNI_CUSTOM_PHOTOS} ảnh kỷ niệm riêng lên Firestore.`,
          skippedForSize ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã nén và thêm ảnh kỷ niệm (${accumulated.length}/${MAX_ALUMNI_CUSTOM_PHOTOS}).`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể nén ảnh kỷ niệm đã chọn.',
        'warn'
      );
    } finally {
      setUploadingAlumniPhotos(false);
    }
  };

  const handleUploadAlumniMemoryPhotos = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      await processAlumniMemoryFiles(Array.from(fileList));
    }
    if (alumniMemoryInputRef.current) alumniMemoryInputRef.current.value = '';
  };

  const handleDropAlumniMemoryPhotos = async (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverMemoryDrop(false);
    if (uploadingAlumniPhotos || cloudBusy) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await processAlumniMemoryFiles(files);
    }
  };

  const handleMoveAlumniMemoryPhoto = (index: number, delta: -1 | 1) => {
    if (!alumniDraft) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= alumniDraft.customPhotos.length) return;
    const nextPhotos = [...alumniDraft.customPhotos];
    const [moved] = nextPhotos.splice(index, 1);
    nextPhotos.splice(targetIdx, 0, moved);
    applyAlumniDraftChange({
      ...alumniDraft,
      customPhotos: nextPhotos,
    });
  };

  const handleRemoveAlumniMemoryPhoto = (index: number) => {
    if (!alumniDraft) return;
    const nextPhotos = alumniDraft.customPhotos.filter((_, idx) => idx !== index);
    applyAlumniDraftChange({
      ...alumniDraft,
      customPhotos: nextPhotos,
    });
  };

  const handleCopyAlumniShareLink = () => {
    if (!alumniDraft) return;
    const url = `${window.location.origin}/?alumni=${encodeURIComponent(alumniDraft.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const createAndAddMemberByName = async (
    rawName: string,
    rawMssv = ''
  ): Promise<boolean> => {
    if (!selectedEvent) return false;
    if (members.length >= MAX_MEMBERS) {
      setFeedback(`Đã đạt giới hạn tối đa ${MAX_MEMBERS} thành viên.`, 'warn');
      return false;
    }
    const cleanName = rawName.trim().slice(0, 120);
    if (!cleanName) {
      setFeedback('Vui lòng nhập Họ và tên thành viên mới.', 'warn');
      return false;
    }
    const cleanMssv = rawMssv.trim().slice(0, 64);

    const blank = createBlankMember(members.length);
    const defaultRole = eventDefaultRoleDraft.trim() || selectedEvent.defaultRole;
    const defaultPts = selectedEvent.defaultPoints;
    const baseActs = normalizeActivities(blank.activities);

    let nextActs: UnicornActivityEntry[];
    if (!selectedEvent.isCustom) {
      nextActs = baseActs.map((act) =>
        act.id === selectedEvent.fixedId
          ? {
              ...act,
              participated: true,
              role: defaultRole.slice(0, 120),
              points: defaultPts,
            }
          : act
      );
    } else {
      const created = createCustomActivityEntry(selectedEvent.title, defaultPts);
      created.role = defaultRole.slice(0, 120);
      nextActs = [...baseActs, created];
    }

    const newMember = applyActivitySyncToMember({
      ...blank,
      name: cleanName,
      mssv: cleanMssv,
      activities: nextActs,
    });

    setCloudBusy(true);
    try {
      const nextMembers = [...members, newMember];
      const res = await onUpsertMember(newMember, nextMembers);
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã tạo thành viên "${cleanName}" vào "${selectedEvent.title}" và đồng bộ Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã thêm thành viên "${cleanName}" vào "${selectedEvent.title}".`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
      return true;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleQuickCreateAndAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await createAndAddMemberByName(
      quickNewMemberName,
      quickNewMemberMssv
    );
    if (ok) {
      setQuickNewMemberName('');
      setQuickNewMemberMssv('');
      setShowQuickNewMember(false);
    }
  };

  const handleCreateCustomEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newEventTitle.trim().slice(0, 160);
    if (!cleanTitle) {
      setFeedback('Vui lòng nhập tên sự kiện mới.', 'warn');
      return;
    }
    const norm = normalizeVietnameseText(cleanTitle);
    const existing = eventCatalog.find((ev) => ev.normalizedTitle === norm);
    if (existing) {
      selectEvent(existing);
      setShowNewEventForm(false);
      setNewEventTitle('');
      setFeedback(`Sự kiện "${existing.title}" đã tồn tại — đã mở danh sách tham gia.`);
      return;
    }
    const key = `custom:${norm}`;
    const created: EventCatalogEntry = {
      key,
      isCustom: true,
      title: cleanTitle,
      description: 'Sự kiện thêm ngoài 8 hoạt động cố định',
      rolePlaceholder: 'Trưởng ban, Hậu cần, Media, Thành viên tham gia...',
      defaultRole: 'Thành viên tham gia',
      defaultPoints: 5000,
      palette: getCustomActivityPalette(key),
      normalizedTitle: norm,
    };
    setExtraCustomEvents((prev) => [...prev, created]);
    selectEvent(created);
    setShowNewEventForm(false);
    setNewEventTitle('');
    setFeedback(
      `Đã tạo sự kiện "${cleanTitle}". Hãy chọn thành viên tham gia hoặc bấm Xóa sự kiện nếu tạo nhầm.`
    );
  };

  const handleDeleteCustomEvent = async (ev: EventCatalogEntry) => {
    if (!ev.isCustom) return;

    setExtraCustomEvents((prev) => prev.filter((item) => item.key !== ev.key));

    const changedIds: string[] = [];
    const strippedList = members.map((m) => {
      const baseActs = normalizeActivities(m.activities);
      const nextActs = baseActs.filter(
        (a) =>
          !(
            isCustomActivityId(a.id) &&
            normalizeVietnameseText(a.title || '') === ev.normalizedTitle
          )
      );
      if (nextActs.length === baseActs.length) return m;
      changedIds.push(m.id);
      return applyActivitySyncToMember({
        ...m,
        activities: nextActs,
      });
    });

    const fallbackEvent =
      eventCatalog.find((item) => item.key !== ev.key) ?? null;
    if (selectedEvent?.key === ev.key) {
      setSelectedEventKey(fallbackEvent?.key || UNICORN_ACTIVITIES[0].id);
      setEventPendingMap({});
      setEventSelectedToAdd([]);
      setEventParticipantSearch('');
      setEventAddSearch('');
    }

    if (changedIds.length === 0) {
      setFeedback(`Đã xóa sự kiện "${ev.title}".`);
      return;
    }

    setCloudBusy(true);
    try {
      const res = await onBatchUpdateMembers(strippedList, changedIds);
      if (draft && !isDirtyRef.current) {
        const updatedDraft = strippedList.find((m) => m.id === draft.id);
        if (updatedDraft) {
          setDraft(JSON.parse(JSON.stringify(updatedDraft)) as MemberProfile);
          lastCloudMemberJsonRef.current = JSON.stringify(updatedDraft);
          setHasRemoteUpdate(false);
        }
      }
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã xóa sự kiện "${ev.title}" và cập nhật lên Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message || `Đã xóa sự kiện "${ev.title}".`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const updateMemberEventDraft = (
    m: MemberProfile,
    patch: Partial<EventMemberDraft>
  ) => {
    if (!selectedEvent) return;
    const current = getEffectiveMemberEventState(m, selectedEvent);
    setEventPendingMap((prev) => ({
      ...prev,
      [m.id]: {
        ...current,
        ...patch,
      },
    }));
  };

  const handleAddSelectedToEvent = async (targetIds: string[]) => {
    if (!selectedEvent || targetIds.length === 0) return;
    const defaultRole = eventDefaultRoleDraft.trim();
    const defaultPts = selectedEvent.defaultPoints;

    const nextPending = { ...eventPendingMap };
    for (const mId of targetIds) {
      const m = members.find((item) => item.id === mId);
      if (!m) continue;
      const base = getBaseEventEntry(m, selectedEvent);
      const existingState = nextPending[mId];
      nextPending[mId] = {
        participated: true,
        role: existingState?.role || base?.role || defaultRole,
        points:
          existingState?.points !== undefined
            ? existingState.points
            : typeof base?.points === 'number'
              ? clampActivityPoints(base.points)
              : defaultPts,
        ...(existingState?.imageUrl || base?.imageUrl
          ? { imageUrl: existingState?.imageUrl || base?.imageUrl }
          : {}),
      };
    }

    setEventPendingMap(nextPending);
    setEventSelectedToAdd((prev) => prev.filter((id) => !targetIds.includes(id)));
    await handleSaveEventChanges(nextPending);
  };

  const handleApplyDefaultRoleToParticipants = () => {
    if (!selectedEvent) return;
    const roleFill = eventDefaultRoleDraft.trim() || selectedEvent.defaultRole;
    setEventPendingMap((prev) => {
      const next = { ...prev };
      for (const m of members) {
        const curr = next[m.id] ?? (() => {
          const base = getBaseEventEntry(m, selectedEvent);
          return {
            participated: Boolean(base?.participated),
            role: base?.role || '',
            points:
              typeof base?.points === 'number'
                ? clampActivityPoints(base.points)
                : selectedEvent.defaultPoints,
            ...(base?.imageUrl ? { imageUrl: base.imageUrl } : {}),
          };
        })();
        if (!curr.participated || curr.role.trim()) continue;
        next[m.id] = {
          ...curr,
          role: roleFill,
        };
      }
      return next;
    });
    setFeedback(
      `Đã điền vai trò mặc định "${roleFill}" cho các thành viên chưa có vai trò (bấm Lưu sự kiện để đồng bộ).`
    );
  };

  const handleUploadSharedEventImage = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEvent) return;
    setUploadingEventImage(true);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 200, 0.78);
      if (compressed.length > 140_000) {
        setFeedback('Ảnh sự kiện quá lớn, vui lòng chọn ảnh khác nhẹ hơn.', 'warn');
        return;
      }
      let updatedCount = 0;
      setEventPendingMap((prev) => {
        const next = { ...prev };
        for (const m of members) {
          const base = getBaseEventEntry(m, selectedEvent);
          const curr = prev[m.id] ?? {
            participated: Boolean(base?.participated),
            role: base?.role || '',
            points:
              typeof base?.points === 'number'
                ? clampActivityPoints(base.points)
                : selectedEvent.defaultPoints,
            ...(base?.imageUrl ? { imageUrl: base.imageUrl } : {}),
          };
          if (!curr.participated) continue;
          next[m.id] = { ...curr, imageUrl: compressed };
          updatedCount += 1;
        }
        return next;
      });
      if (updatedCount === 0) {
        setFeedback(
          'Chưa có thành viên nào tham gia sự kiện này để gắn ảnh. Hãy thêm thành viên trước rồi tải ảnh.',
          'warn'
        );
      } else {
        setFeedback(
          `Đã gắn ảnh Slide 4 cho ${updatedCount} thành viên tham gia. Bấm "Lưu sự kiện" để đồng bộ.`
        );
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh sự kiện.',
        'warn'
      );
    } finally {
      setUploadingEventImage(false);
      if (eventImageInputRef.current) eventImageInputRef.current.value = '';
    }
  };

  const buildNextMembersForEventSave = (
    overridePendingMap?: Record<string, EventMemberDraft>
  ): {
    nextList: MemberProfile[];
    changedIds: string[];
    participantCount: number;
    renamedTitle?: string;
  } | null => {
    if (!selectedEvent) return null;
    const activePendingMap = overridePendingMap ?? eventPendingMap;
    const targetTitle = selectedEvent.isCustom
      ? eventCustomTitleDraft.trim().slice(0, 160) || selectedEvent.title
      : selectedEvent.title;
    const isRenamingCustom =
      selectedEvent.isCustom && targetTitle !== selectedEvent.title;

    const changedIds: string[] = [];
    let participantCount = 0;

    const nextList = members.map((m) => {
      const pending = activePendingMap[m.id];
      const baseActs = normalizeActivities(m.activities);
      const existingMatch = getBaseEventEntry(m, selectedEvent);

      if (!pending && !(isRenamingCustom && existingMatch)) {
        if (existingMatch?.participated) participantCount += 1;
        return m;
      }

      const effective = pending ?? {
        participated: Boolean(existingMatch?.participated),
        role: existingMatch?.role || '',
        points:
          typeof existingMatch?.points === 'number'
            ? clampActivityPoints(existingMatch.points)
            : selectedEvent.defaultPoints,
        ...(existingMatch?.imageUrl ? { imageUrl: existingMatch.imageUrl } : {}),
      };

      if (effective.participated) participantCount += 1;

      let nextActs: UnicornActivityEntry[];
      if (!selectedEvent.isCustom) {
        nextActs = baseActs.map((act) =>
          act.id === selectedEvent.fixedId
            ? {
                ...act,
                participated: effective.participated,
                role: effective.role.slice(0, 120),
                points: clampActivityPoints(effective.points),
                ...(effective.imageUrl ? { imageUrl: effective.imageUrl } : {}),
              }
            : act
        );
        if (!effective.imageUrl) {
          nextActs = nextActs.map((act) => {
            if (act.id !== selectedEvent.fixedId) return act;
            const { imageUrl: _removed, ...rest } = act;
            return rest;
          });
        }
      } else {
        const matchIdx = baseActs.findIndex(
          (a) =>
            isCustomActivityId(a.id) &&
            normalizeVietnameseText(a.title || '') === selectedEvent.normalizedTitle
        );
        if (!effective.participated) {
          nextActs =
            matchIdx >= 0
              ? baseActs.filter((_, idx) => idx !== matchIdx)
              : baseActs;
        } else if (matchIdx >= 0) {
          nextActs = baseActs.map((act, idx) => {
            if (idx !== matchIdx) return act;
            const { imageUrl: _oldImg, ...rest } = act;
            return {
              ...rest,
              title: targetTitle,
              participated: true,
              role: effective.role.slice(0, 120),
              points: clampActivityPoints(effective.points),
              ...(effective.imageUrl ? { imageUrl: effective.imageUrl } : {}),
            };
          });
        } else {
          if (baseActs.length >= MAX_TOTAL_ACTIVITIES) {
            return m;
          }
          const created = createCustomActivityEntry(
            targetTitle,
            clampActivityPoints(effective.points)
          );
          created.role = effective.role.slice(0, 120);
          if (effective.imageUrl) created.imageUrl = effective.imageUrl;
          nextActs = [...baseActs, created];
        }
      }

      changedIds.push(m.id);
      return applyActivitySyncToMember({
        ...m,
        activities: nextActs,
      });
    });

    return {
      nextList,
      changedIds,
      participantCount,
      ...(isRenamingCustom ? { renamedTitle: targetTitle } : {}),
    };
  };

  const handleSaveEventChanges = async (
    overridePendingMap?: Record<string, EventMemberDraft>
  ): Promise<MemberProfile[] | null> => {
    if (!selectedEvent) return null;
    const built = buildNextMembersForEventSave(overridePendingMap);
    if (!built) return null;

    if (built.changedIds.length === 0) {
      setFeedback(`Sự kiện "${selectedEvent.title}" hiện chưa có thay đổi nào cần lưu.`);
      return built.nextList;
    }

    setCloudBusy(true);
    try {
      const res = await onBatchUpdateMembers(built.nextList, built.changedIds);

      if (built.renamedTitle) {
        const nextNorm = normalizeVietnameseText(built.renamedTitle);
        const nextKey = `custom:${nextNorm}`;
        setExtraCustomEvents((prev) =>
          prev.map((ev) =>
            ev.key === selectedEvent.key
              ? {
                  ...ev,
                  key: nextKey,
                  title: built.renamedTitle!,
                  normalizedTitle: nextNorm,
                }
              : ev
          )
        );
        setSelectedEventKey(nextKey);
      }

      setEventPendingMap({});
      if (draft && !isDirtyRef.current) {
        const updatedDraft = built.nextList.find((m) => m.id === draft.id);
        if (updatedDraft) {
          setDraft(JSON.parse(JSON.stringify(updatedDraft)) as MemberProfile);
          lastCloudMemberJsonRef.current = JSON.stringify(updatedDraft);
          setHasRemoteUpdate(false);
        }
      }
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã lưu sự kiện "${built.renamedTitle || selectedEvent.title}" (${built.participantCount} thành viên) và đồng bộ Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã lưu sự kiện "${built.renamedTitle || selectedEvent.title}" (${built.participantCount} thành viên).`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
      return built.nextList;
    } finally {
      setCloudBusy(false);
    }
  };

  if (!unlocked) {
    if (authChecking) {
      return (
        <div className="relative z-20 flex min-h-[100dvh] w-full items-center justify-center px-5">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/65 p-7 text-center backdrop-blur-xl shadow-2xl">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
              <UnicornMark className="h-9 w-9" />
            </div>
            <p className="text-[13.5px] font-semibold text-white/80">
              Đang kiểm tra phiên đăng nhập Google Admin...
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative z-20 flex min-h-[100dvh] w-full items-center justify-center px-5">
        <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/65 p-7 backdrop-blur-xl shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <UnicornMark className="h-9 w-9" />
              <span className="font-syne-wrapped text-[15px] font-extrabold text-white">
                UNICORN ADMIN
              </span>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="text-[12.5px] font-semibold text-white/65 hover:text-white cursor-pointer"
            >
              ← Trang chủ
            </button>
          </div>

          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCA5A5]/15 text-[#FCA5A5]">
            <Lock className="h-5 w-5" />
          </div>

          <h1 className="font-display-wrapped text-[22px] font-extrabold text-white">
            Quản lý 50 thành viên
          </h1>
          <p className="mt-1.5 text-[13px] text-white/70">
            Đăng nhập bằng Google Admin hoặc nhập mã PIN để chỉnh sửa hồ sơ và tải ảnh.
          </p>

          {isFirebaseConfigured && (
            <div className="mt-5 space-y-2.5">
              {authUser && !isAuthorizedGoogleAdmin && (
                <div className="rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/12 px-3.5 py-2.5 text-[12px] font-semibold text-[#FDE68A]">
                  Tài khoản <span className="font-bold">{authUser.email}</span> chưa có quyền Admin. Hãy đổi tài khoản Google khác hoặc nhập mã PIN bên dưới.
                </div>
              )}

              <button
                type="button"
                onClick={authUser ? handleGoogleSignOut : handleGoogleSignIn}
                disabled={authBusy}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-[13.5px] font-extrabold text-[#141414] transition-colors hover:bg-white/90 disabled:opacity-55 cursor-pointer"
              >
                {authUser ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
                <span>
                  {authBusy
                    ? 'Đang kết nối...'
                    : authUser
                      ? 'Đổi tài khoản Google Admin'
                      : 'Đăng nhập bằng Google Admin'}
                </span>
              </button>

              <div className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-white/12" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/40">
                  hoặc mã PIN
                </span>
                <div className="h-px flex-1 bg-white/12" />
              </div>
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="mt-3 space-y-3.5">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Nhập mã PIN (UNICORN2026)"
              autoFocus={!isFirebaseConfigured}
              className="h-12 w-full rounded-xl border border-white/15 bg-white/8 px-4 text-[14px] font-bold tracking-widest text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-white/40 focus:border-[#FCA5A5] focus:outline-none"
            />

            {pinError && (
              <p className="text-[12.5px] font-semibold text-[#F87171]">{pinError}</p>
            )}

            <button
              type="submit"
              className="h-12 w-full rounded-xl bg-[#FCA5A5] text-[14px] font-extrabold text-[#141414] transition-colors hover:bg-[#FECACA] cursor-pointer"
            >
              Mở khóa bằng mã PIN
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 min-h-[100dvh] w-full bg-[#141414]/92">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/12 bg-[#141414]/96">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[13px] font-bold text-white hover:bg-white/18 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Trang Wrapped</span>
            </button>
            <span className="hidden sm:inline font-syne-wrapped text-[15px] font-extrabold text-white">
              {activeTab === 'alumni'
                ? `ADMIN · ${alumni.length} CỰU THÀNH VIÊN & KHÁCH MỜI`
                : activeTab === 'music'
                  ? `ADMIN · ${ALL_DEFAULT_MUSIC_TRACKS.length} BÀI NHẠC & ĐIỆP KHÚC`
                  : `ADMIN · ${members.length}/${MAX_MEMBERS} THÀNH VIÊN`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const targetScope: 'members' | 'alumni' | 'music' =
                activeTab === 'alumni'
                  ? 'alumni'
                  : activeTab === 'music'
                    ? 'music'
                    : 'members';
              if (confirmResetArmed === targetScope) {
                return (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#F87171]/45 bg-[#F87171]/15 px-2 py-1">
                    <button
                      type="button"
                      onClick={() => void handleResetAll()}
                      disabled={cloudBusy}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-[#F87171] px-2.5 text-[12px] font-extrabold text-[#141414] hover:bg-[#FCA5A5] disabled:opacity-45 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        {activeTab === 'alumni'
                          ? `Xác nhận ghi đè ${DEFAULT_ALUMNI.length} mẫu?`
                          : activeTab === 'music'
                            ? 'Đặt lại điệp khúc mặc định?'
                            : 'Xác nhận ghi đè mẫu?'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetArmed(null)}
                      disabled={cloudBusy}
                      className="inline-flex h-8 items-center rounded-md px-2 text-[12px] font-bold text-white/80 hover:bg-white/10 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                );
              }
              return (
                <button
                  type="button"
                  onClick={() => setConfirmResetArmed(targetScope)}
                  disabled={cloudBusy}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {activeTab === 'alumni'
                      ? `Đặt lại ${DEFAULT_ALUMNI.length} mẫu gốc`
                      : activeTab === 'music'
                        ? 'Đặt lại điệp khúc'
                        : 'Khôi phục mẫu'}
                  </span>
                </button>
              );
            })()}

            {activeTab === 'members' ? (
              <button
                type="button"
                onClick={handleAddMember}
                disabled={members.length >= MAX_MEMBERS || cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm thành viên</span>
              </button>
            ) : activeTab === 'events' ? (
              <button
                type="button"
                onClick={() => setShowNewEventForm((v) => !v)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#67E8F9] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm sự kiện</span>
              </button>
            ) : activeTab === 'alumni' ? (
              <button
                type="button"
                onClick={handleAddAlumni}
                disabled={alumni.length >= MAX_ALUMNI || cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm cựu thành viên</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSaveMusicChorusSettings()}
                disabled={cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F9A8D4] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#FBCFE8] disabled:opacity-40 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{isMusicDirty ? 'Lưu điệp khúc*' : 'Lưu điệp khúc'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Firebase Cloud Sync Auth Bar */}
      {isFirebaseConfigured && (
        <div className="border-b border-white/10 bg-black/50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <Cloud
                className={`h-4 w-4 shrink-0 ${
                  authUser && isAuthorizedAdminEmail(authUser.email)
                    ? 'text-[#D9F99D]'
                    : 'text-white/55'
                }`}
              />
              {authUser ? (
                <span className="flex flex-wrap items-center gap-2 text-white/85">
                  <span>
                    Đồng bộ Firestore:{' '}
                    <strong className="text-[#D9F99D]">
                      {authUser.email || authUser.uid}
                    </strong>
                  </span>
                  {isAuthorizedAdminEmail(authUser.email) ? (
                    <span className="rounded-md border border-[#D9F99D]/35 bg-[#D9F99D]/12 px-2 py-0.5 text-[11px] font-extrabold text-[#D9F99D]">
                      Admin hợp lệ · Đồng bộ song song real-time ({ADMIN_EMAILS.length} Admin)
                    </span>
                  ) : (
                    <span className="rounded-md border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-2 py-0.5 text-[11px] font-bold text-[#FDE68A]">
                      Email chưa có trong danh sách ADMIN_EMAILS
                    </span>
                  )}
                  {(activeTab === 'alumni' ? alumniSyncStatus : syncStatus) === 'cloud-empty' &&
                    ' · Firestore hiện đang trống'}
                </span>
              ) : (
                <span className="text-white/70">
                  Đăng nhập bằng tài khoản Google trong danh sách Admin để nhập liệu song song &amp; đồng bộ real-time qua Firestore.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {authUser &&
                (activeTab === 'alumni' ? alumniSyncStatus : syncStatus) ===
                  'cloud-empty' && (
                  <button
                    type="button"
                    onClick={handleSyncSeedToCloud}
                    disabled={cloudBusy}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] disabled:opacity-45 cursor-pointer"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    <span>
                      {activeTab === 'alumni'
                        ? 'Đẩy Cựu thành viên lên Firestore'
                        : 'Đẩy dữ liệu lên Firestore'}
                    </span>
                  </button>
                )}

              {authUser ? (
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  disabled={authBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/80 hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Đăng xuất</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={authBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-extrabold text-[#141414] hover:bg-white/90 disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{authBusy ? 'Đang đăng nhập...' : 'Đăng nhập Google Admin'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-[350px_1fr]">
        {/* Left: Members / Events / Alumni / Music Tab Switcher */}
        <aside className="flex flex-col rounded-2xl border border-white/12 bg-black/45 p-4 lg:max-h-[calc(100dvh-130px)]">
          {/* Segmented 4-Tab Switcher (2x2 for crisp legibility) */}
          <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'events' && isEventDirty) {
                  void handleSaveEventChanges();
                }
                setConfirmResetArmed(null);
                setActiveTab('members');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-2 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
                activeTab === 'members'
                  ? 'bg-[#FCA5A5] text-[#141414] shadow-sm'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              Thành viên ({members.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmResetArmed(null);
                setActiveTab('events');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-2 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
                activeTab === 'events'
                  ? 'bg-[#67E8F9] text-[#141414] shadow-sm'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              Sự kiện ({eventCatalog.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'events' && isEventDirty) {
                  void handleSaveEventChanges();
                }
                setConfirmResetArmed(null);
                setActiveTab('alumni');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-2 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
                activeTab === 'alumni'
                  ? 'bg-[#D9F99D] text-[#141414] shadow-sm'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              Cựu TV &amp; Khách ({alumni.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'events' && isEventDirty) {
                  void handleSaveEventChanges();
                }
                setConfirmResetArmed(null);
                setActiveTab('music');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-2 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
                activeTab === 'music'
                  ? 'bg-[#F9A8D4] text-[#141414] shadow-sm'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              Âm nhạc ({ALL_DEFAULT_MUSIC_TRACKS.length})
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={
                activeTab === 'members'
                  ? search
                  : activeTab === 'events'
                    ? eventSearch
                    : activeTab === 'music'
                      ? musicSearch
                      : alumniSearch
              }
              onChange={(e) => {
                if (activeTab === 'members') setSearch(e.target.value);
                else if (activeTab === 'events') setEventSearch(e.target.value);
                else if (activeTab === 'music') setMusicSearch(e.target.value);
                else setAlumniSearch(e.target.value);
              }}
              placeholder={
                activeTab === 'members'
                  ? 'Lọc theo tên hoặc MSSV...'
                  : activeTab === 'events'
                    ? 'Tìm sự kiện (VD: Tiếng Anh, FU20...)'
                    : activeTab === 'music'
                      ? 'Tìm bài hát hoặc ca sĩ...'
                      : 'Lọc cựu thành viên hoặc danh hiệu...'
              }
              className="h-10 w-full rounded-lg border border-white/12 bg-white/6 pl-9 pr-3 text-[13px] text-white placeholder:text-white/45 focus:border-[#FCA5A5] focus:outline-none"
            />
          </div>

          {activeTab === 'members' ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-2 px-0.5 text-[11px] text-white/55">
                <span>{filteredList.length} thành viên</span>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleApplyDefaultMinutesAll()}
                  className="font-bold text-[#A5B4FC] hover:text-white disabled:opacity-45 cursor-pointer"
                >
                  Đặt tất cả {formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút
                </button>
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
                {filteredList.map((m) => {
                  const active = m.id === selectedId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectMember(m)}
                      className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FCA5A5]/16 border border-[#FCA5A5]/45'
                          : 'border border-transparent hover:bg-white/6'
                      }`}
                    >
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-1 ring-white/20">
                        <MemberPortrait member={m} className="h-full w-full" roundedClass="rounded-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-bold text-white">
                          {m.name}
                        </div>
                        <div className="truncate text-[11.5px] text-white/60">
                          {m.role} · {formatMemberNumber(getMemberMinutes(m))} phút
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : activeTab === 'events' ? (
            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
              {filteredEventList.map((ev, idx) => {
                const active = ev.key === selectedEvent?.key;
                const count = countParticipantsForEvent(ev);
                const [c1, c2] = ev.palette;
                return (
                  <div
                    key={ev.key}
                    className={`flex w-full items-center gap-2 rounded-xl p-2 transition-colors ${
                      active
                        ? 'bg-[#67E8F9]/16 border border-[#67E8F9]/50'
                        : 'border border-transparent hover:bg-white/6'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectEvent(ev)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[12px] font-extrabold text-[#141414] shadow-sm"
                        style={{
                          background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
                        }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-white">
                          {ev.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                          <span
                            className={`font-extrabold ${
                              count > 0 ? 'text-[#D9F99D]' : 'text-white/50'
                            }`}
                          >
                            {count} thành viên tham gia
                          </span>
                        </div>
                      </div>
                    </button>

                    {ev.isCustom && (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        title={`Xóa sự kiện "${ev.title}"`}
                        aria-label={`Xóa sự kiện ${ev.title}`}
                        onClick={() => void handleDeleteCustomEvent(ev)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 text-[#F87171] hover:bg-[#F87171]/22 disabled:opacity-45 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : activeTab === 'alumni' ? (
            <div className="flex flex-1 flex-col overflow-hidden">
              {missingDefaultAlumni.length > 0 && (
                <div className="mb-2.5 rounded-xl border border-[#D9F99D]/40 bg-[#D9F99D]/10 p-3 space-y-2">
                  <div className="text-[12px] font-extrabold text-[#D9F99D]">
                    Thiếu {missingDefaultAlumni.length}/{DEFAULT_ALUMNI.length} Cựu TV &amp; Khách mời
                  </div>
                  <p className="text-[11px] leading-snug text-white/75">
                    Bấm để thêm/đồng bộ {missingDefaultAlumni.map((item) => getAlumniDisplayName(item)).join(', ')} lên Firestore (không ghi đè hồ sơ hiện có &amp; 50 thành viên).
                  </p>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleRestoreMissingAlumni()}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#D9F99D] px-2.5 text-[11.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-45 cursor-pointer"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    <span>
                      {cloudBusy
                        ? 'Đang đồng bộ...'
                        : `Khôi phục & đồng bộ (${missingDefaultAlumni.length})`}
                    </span>
                  </button>
                </div>
              )}

              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
                {filteredAlumniList.map((a) => {
                  const active = a.id === selectedAlumniId;
                  const isFounder = isFounderAlumni(a);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => selectAlumni(a)}
                      className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? isFounder
                            ? 'bg-[#F9A8D4]/16 border border-[#F9A8D4]/50'
                            : 'bg-[#D9F99D]/16 border border-[#D9F99D]/45'
                          : 'border border-transparent hover:bg-white/6'
                      }`}
                    >
                      <div
                        className={`h-10 w-10 shrink-0 overflow-hidden ring-1 ring-white/20 ${
                          isFounder ? 'rounded-xl' : 'rounded-full'
                        }`}
                      >
                        <MemberPortrait
                          member={a}
                          className="h-full w-full"
                          roundedClass={isFounder ? 'rounded-xl' : 'rounded-full'}
                          fit={isFounder ? 'contain' : 'cover'}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-bold text-white">
                            {getAlumniDisplayName(a)}
                          </span>
                          {isFounder && (
                            <span className="shrink-0 rounded-md border border-[#F9A8D4]/45 bg-[#FF79C6]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FBCFE8]">
                              Khách mời đặc biệt
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11.5px] text-white/60">
                          {a.cardTitle} · {formatAlumniNumber(a.minutesTogether)} phút · {a.customPhotos.length} ảnh
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto pr-1 max-h-[360px] lg:max-h-none">
              {(() => {
                const q = normalizeVietnameseText(musicSearch);
                const matchesQuery = (title: string, artist: string, extra?: string) => {
                  if (!q) return true;
                  return (
                    normalizeVietnameseText(title).includes(q) ||
                    normalizeVietnameseText(artist).includes(q) ||
                    (extra ? normalizeVietnameseText(extra).includes(q) : false)
                  );
                };

                const founderTracks = getEffectiveFounderSlideTracks(musicDraftStarts)
                  .map((track, idx) => ({
                    track,
                    slideLabel: FOUNDER_SLIDE_LABELS[idx] || `Slide ${idx + 1}`,
                  }))
                  .filter(({ track, slideLabel }) =>
                    matchesQuery(track.title, track.artist, `${slideLabel} le thanh phuong ha`)
                  );

                const memberTracks = getEffectiveMemberSlideTracks(musicDraftStarts)
                  .map((track, idx) => ({
                    track,
                    slideLabel: MEMBER_SLIDE_LABELS[idx] || `Slide ${idx + 1}`,
                  }))
                  .filter(({ track, slideLabel }) =>
                    matchesQuery(track.title, track.artist, `${slideLabel} thanh vien`)
                  );

                const slidePool = getAllEffectiveMusicTracks(musicDraftStarts);
                const themeTrack = slidePool.find(
                  (t) => t.videoId === DEFAULT_THEME_TRACK.videoId
                );
                const sharedTracks = SHARED_SLIDE_TRACKS.map((base, idx) => {
                  const eff =
                    slidePool.find((t) => t.videoId === base.videoId) || base;
                  return {
                    track: eff,
                    slideLabel: SHARED_SLIDE_LABELS[idx] || `Slide ${idx + 1}`,
                  };
                }).filter(({ track, slideLabel }) =>
                  matchesQuery(
                    track.title,
                    track.artist,
                    `${slideLabel} cuu thanh vien khach moi`
                  )
                );

                const showTheme =
                  themeTrack &&
                  matchesQuery(
                    themeTrack.title,
                    themeTrack.artist,
                    'nhac nen mo man intro'
                  );

                return (
                  <>
                    {memberTracks.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="px-1 pt-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A5B4FC]">
                          Nhạc theo slide · Thành viên ({memberTracks.length})
                        </div>
                        {memberTracks.map(({ track, slideLabel }) => {
                          const active = track.videoId === selectedTrackId;
                          const defaultSec = getDefaultTrackStartSeconds(track.videoId);
                          const customized = track.startSeconds !== defaultSec;
                          return (
                            <button
                              key={`member-${track.videoId}`}
                              type="button"
                              onClick={() => setSelectedTrackId(track.videoId)}
                              className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#A5B4FC]/18 border border-[#A5B4FC]/55'
                                  : 'border border-transparent hover:bg-white/6'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A5B4FC]/16 text-[#A5B4FC] border border-[#A5B4FC]/35">
                                <Music className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#A5B4FC]">
                                  {slideLabel}
                                </div>
                                <div className="truncate text-[13.5px] font-bold text-white">
                                  {track.title}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/60">
                                  <span className="truncate">{track.artist}</span>
                                  <span>·</span>
                                  <span
                                    className={`shrink-0 font-extrabold tabular-nums ${
                                      customized ? 'text-[#D9F99D]' : 'text-[#F9A8D4]'
                                    }`}
                                  >
                                    {formatSecondsToMmSs(track.startSeconds)}
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {founderTracks.length > 0 && (
                      <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                        <div className="px-1 pt-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#FF79C6]">
                          Nhạc riêng · Chị Lê Thanh Phương Hà ({founderTracks.length})
                        </div>
                        {founderTracks.map(({ track, slideLabel }) => {
                          const active = track.videoId === selectedTrackId;
                          const defaultSec = getDefaultTrackStartSeconds(track.videoId);
                          const customized = track.startSeconds !== defaultSec;
                          return (
                            <button
                              key={`founder-${track.videoId}`}
                              type="button"
                              onClick={() => setSelectedTrackId(track.videoId)}
                              className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#FF79C6]/18 border border-[#FF79C6]/55'
                                  : 'border border-transparent hover:bg-white/6'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF79C6]/18 text-[#FF79C6] border border-[#FF79C6]/35">
                                <Music className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#F9A8D4]">
                                  {slideLabel}
                                </div>
                                <div className="truncate text-[13.5px] font-bold text-white">
                                  {track.title}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/60">
                                  <span className="truncate">{track.artist}</span>
                                  <span>·</span>
                                  <span
                                    className={`shrink-0 font-extrabold tabular-nums ${
                                      customized ? 'text-[#D9F99D]' : 'text-[#F9A8D4]'
                                    }`}
                                  >
                                    {formatSecondsToMmSs(track.startSeconds)}
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {sharedTracks.length > 0 && (
                      <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                        <div className="px-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#D9F99D]">
                          Nhạc theo slide · Cựu thành viên ({sharedTracks.length})
                        </div>
                        {sharedTracks.map(({ track, slideLabel }) => {
                          const active = track.videoId === selectedTrackId;
                          const defaultSec = getDefaultTrackStartSeconds(track.videoId);
                          const customized = track.startSeconds !== defaultSec;
                          return (
                            <button
                              key={`shared-${track.videoId}`}
                              type="button"
                              onClick={() => setSelectedTrackId(track.videoId)}
                              className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#D9F99D]/16 border border-[#D9F99D]/50'
                                  : 'border border-transparent hover:bg-white/6'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9F99D]/14 text-[#D9F99D] border border-[#D9F99D]/30">
                                <Music className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#D9F99D]/90">
                                  {slideLabel}
                                </div>
                                <div className="truncate text-[13.5px] font-bold text-white">
                                  {track.title}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/60">
                                  <span className="truncate">{track.artist}</span>
                                  <span>·</span>
                                  <span
                                    className={`shrink-0 font-extrabold tabular-nums ${
                                      customized ? 'text-[#D9F99D]' : 'text-[#F9A8D4]'
                                    }`}
                                  >
                                    {formatSecondsToMmSs(track.startSeconds)}
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {showTheme && themeTrack && (
                      <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                        <div className="px-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-white/55">
                          Nhạc mở màn · Intro
                        </div>
                        {(() => {
                          const active = themeTrack.videoId === selectedTrackId;
                          const defaultSec = getDefaultTrackStartSeconds(themeTrack.videoId);
                          const customized = themeTrack.startSeconds !== defaultSec;
                          return (
                            <button
                              type="button"
                              onClick={() => setSelectedTrackId(themeTrack.videoId)}
                              className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#F9A8D4]/16 border border-[#F9A8D4]/50'
                                  : 'border border-transparent hover:bg-white/6'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F9A8D4]/18 text-[#F9A8D4] border border-[#F9A8D4]/30">
                                <Music className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[13.5px] font-bold text-white">
                                  ★ {themeTrack.title}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/60">
                                  <span className="truncate">{themeTrack.artist}</span>
                                  <span>·</span>
                                  <span
                                    className={`shrink-0 font-extrabold tabular-nums ${
                                      customized ? 'text-[#D9F99D]' : 'text-[#F9A8D4]'
                                    }`}
                                  >
                                    {formatSecondsToMmSs(themeTrack.startSeconds)}
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })()}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </aside>

        {/* Right: Member, Event, or Alumni Editor */}
        {activeTab === 'members' && draft ? (
          (() => {
            const draftActivities = normalizeActivities(draft.activities);
            const fixedDefById = new Map(UNICORN_ACTIVITIES.map((d) => [d.id, d]));
            const participatedFixedCount = draftActivities.filter(
              (a) => !isCustomActivityId(a.id) && a.participated
            ).length;
            const allSlide4Projects = getAllParticipatedProjects(draft);
            const existingNormTitles = new Set(
              draftActivities
                .filter((a) => isCustomActivityId(a.id))
                .map((a) => normalizeVietnameseText(a.title || ''))
            );
            const suggestedCustomEvents = eventCatalog.filter(
              (ev) => ev.isCustom && !existingNormTitles.has(ev.normalizedTitle)
            );
            const currentMinutes = getMemberMinutes(draft);

            return (
              <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
                {/* Action Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                      {draft.name}
                    </h2>
                    <p className="text-[12.5px] text-white/65">
                      ID: {draft.id}
                      {draft.mssv ? ` · ${draft.mssv}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white hover:bg-white/10 cursor-pointer"
                    >
                      {copiedLink ? <Check className="h-4 w-4 text-[#D9F99D]" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedLink ? 'Đã chép link' : 'Link chia sẻ'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={async () => {
                        await handleSaveDraft();
                        onPreviewMember(draft);
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A5B4FC] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#C7D2FE] disabled:opacity-50 cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Xem Wrapped</span>
                    </button>

                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={handleSaveDraft}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#FCA5A5] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FECACA] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>{cloudBusy ? 'Đang lưu...' : isDirty ? 'Lưu*' : 'Lưu'}</span>
                    </button>
                  </div>
                </div>

                {hasRemoteUpdate && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#67E8F9]/40 bg-[#67E8F9]/12 px-4 py-2.5 text-[12.5px] font-semibold text-[#A5F3FC]">
                    <span>
                      Hồ sơ thành viên này vừa có cập nhật mới từ máy Admin khác trên Firestore.
                    </span>
                    <button
                      type="button"
                      onClick={handleReloadFromCloud}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Tải bản mới từ Firestore</span>
                    </button>
                  </div>
                )}

                {statusMsg && (
                  <div
                    className={`rounded-lg border px-4 py-2.5 text-[13px] font-semibold ${
                      statusTone === 'warn'
                        ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FDE68A]'
                        : 'border-[#D9F99D]/35 bg-[#D9F99D]/10 text-[#D9F99D]'
                    }`}
                  >
                    {statusMsg}
                  </div>
                )}

                {/* Portrait Upload */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full ring-2 ring-white/25">
                    <MemberPortrait member={draft} className="h-full w-full" roundedClass="rounded-full" />
                  </div>

                  <div className="flex-1 space-y-2">
                    <div className="text-[14px] font-bold text-white">
                      Ảnh chân dung (tự động cắt vuông &amp; nén dưới 500KB)
                    </div>
                    <p className="text-[12px] text-white/60">
                      Hỗ trợ JPG/PNG/WebP. Ảnh được tự động nén gọn dưới 500KB để đồng bộ mượt mà lên Firestore cho tối đa 50 thành viên.
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadPortrait}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImg || cloudBusy}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white text-[12.5px] font-bold text-[#141414] px-3.5 hover:bg-white/90 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{uploadingImg ? 'Đang nén ảnh...' : 'Tải ảnh lên'}</span>
                      </button>

                      {draft.portraitUrl && (
                        <button
                          type="button"
                          onClick={() => applyDraftChange({ ...draft, portraitUrl: '' })}
                          className="inline-flex h-9 items-center rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/75 hover:bg-white/10 cursor-pointer"
                        >
                          Dùng ảnh mặc định
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Core Identity & Metrics */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldInput
                    label="Họ và tên"
                    value={draft.name}
                    onChange={(v) => applyDraftChange({ ...draft, name: v })}
                  />
                  <FieldInput
                    label="MSSV / Mã định danh (tránh trùng tên)"
                    value={draft.mssv || ''}
                    onChange={(v) => applyDraftChange({ ...draft, mssv: v })}
                  />
                  <FieldInput
                    label="Danh hiệu tại Unicorn"
                    value={draft.role}
                    onChange={(v) => applyDraftChange({ ...draft, role: v })}
                  />
                  <FieldInput
                    label="Nhóm / Dấu ấn"
                    value={draft.department}
                    onChange={(v) => applyDraftChange({ ...draft, department: v })}
                  />

                  <FieldInput
                    label={`Số phút đồng hành (${formatMemberNumber(currentMinutes)} phút)`}
                    type="number"
                    value={String(currentMinutes)}
                    onChange={(v) => {
                      const mins = Math.max(0, Math.round(Number(v) || 0));
                      applyDraftChange({
                        ...draft,
                        minutesTogether: mins,
                        daysTogether: Math.max(1, Math.round(mins / 1440)),
                      });
                    }}
                  />

                  <FieldInput
                    label="Tiêu đề mở đầu (Slide 1)"
                    value={draft.introHeadline}
                    onChange={(v) => applyDraftChange({ ...draft, introHeadline: v })}
                  />
                </div>

                {/* Slide 3: 3D Personality Card */}
                <div className="space-y-4 border-t border-white/10 pt-5">
                  <h3 className="text-[14px] font-extrabold text-[#A5B4FC]">
                    Thẻ tính cách 3D (Slide 3)
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FieldInput
                      label="Hình mẫu tính cách"
                      value={draft.personality.archetype}
                      onChange={(v) =>
                        applyDraftChange({
                          ...draft,
                          personality: { ...draft.personality, archetype: v },
                        })
                      }
                    />
                    <FieldInput
                      label="Mã thẻ (VD: UNI-03)"
                      value={draft.personality.code}
                      onChange={(v) =>
                        applyDraftChange({
                          ...draft,
                          personality: { ...draft.personality, code: v },
                        })
                      }
                    />
                    <FieldInput
                      label="Mô tả ngắn trên thẻ"
                      value={draft.personality.tagline}
                      onChange={(v) =>
                        applyDraftChange({
                          ...draft,
                          personality: { ...draft.personality, tagline: v },
                        })
                      }
                    />
                    <FieldInput
                      label="Câu nói dấu ấn 2026 (Mặt sau thẻ)"
                      value={draft.personality.quote}
                      onChange={(v) =>
                        applyDraftChange({
                          ...draft,
                          personality: { ...draft.personality, quote: v },
                        })
                      }
                    />
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-extrabold text-white">
                          3 phẩm chất nổi bật mặt sau thẻ
                        </div>
                        <div className="text-[11.5px] text-white/55">
                          Tùy chỉnh tên 3 phẩm chất đặc trưng riêng cho từng thành viên Unicorn.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applyDraftChange({
                            ...draft,
                            personality: {
                              ...draft.personality,
                              backTraits: DEFAULT_BACK_TRAITS.map((t, idx) => ({
                                label: t.label,
                                score: draft.personality.backTraits[idx]?.score ?? t.score,
                              })),
                            },
                          })
                        }
                        className="h-8 rounded-lg border border-white/15 bg-white/8 px-3 text-[11.5px] font-bold text-white/85 hover:bg-white/14 cursor-pointer"
                      >
                        Đặt nhãn Unicorn mẫu
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draft.personality.backTraits.slice(0, 3).map((trait, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-[34px_1fr] items-center gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2"
                        >
                          <span className="text-[12px] font-extrabold text-[#A5B4FC]">
                            #{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={trait.label}
                            onChange={(e) => {
                              const nextTraits = draft.personality.backTraits.map((t, i) =>
                                i === idx ? { ...t, label: e.target.value } : t
                              );
                              applyDraftChange({
                                ...draft,
                                personality: { ...draft.personality, backTraits: nextTraits },
                              });
                            }}
                            className="h-8 bg-transparent text-[13px] font-semibold text-white focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Activity Log (8 Fixed + Custom Activities) */}
                <div className="space-y-4 border-t border-white/10 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-extrabold text-[#D9F99D]">
                        Nhật ký Dự án &amp; Hoạt động 2026
                      </h3>
                      <p className="mt-0.5 text-[12px] text-white/60">
                        Giữ nguyên 8 hoạt động cố định và bấm <strong className="text-white">+ Thêm hoạt động</strong> để bổ sung các sự kiện khác (hiển thị đầy đủ trên Wrapped Slide 4).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-[12px] font-bold text-white/80">
                        Tham gia: {participatedFixedCount}/{UNICORN_ACTIVITIES.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCustomActivityForm((v) => !v)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Thêm hoạt động</span>
                      </button>
                    </div>
                  </div>

                  {showCustomActivityForm && (
                    <form
                      onSubmit={(e) => handleAddCustomActivity(e)}
                      className="space-y-2.5 rounded-xl border border-[#D9F99D]/40 bg-[#D9F99D]/8 p-3.5"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                        <input
                          type="text"
                          value={customActivityTitle}
                          onChange={(e) => setCustomActivityTitle(e.target.value)}
                          placeholder="Tên sự kiện / hoạt động mới (VD: Workshop AI, Teambuilding...)"
                          autoFocus
                          className="h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-[12.5px] font-semibold text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="h-9 rounded-lg bg-[#D9F99D] px-3.5 text-[12px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] cursor-pointer"
                        >
                          Thêm vào hồ sơ
                        </button>
                      </div>

                      {suggestedCustomEvents.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-white/55">
                            Sự kiện đã có:
                          </span>
                          {suggestedCustomEvents.map((ev) => (
                            <button
                              key={ev.key}
                              type="button"
                              onClick={() => handleAddCustomActivity(undefined, ev.title)}
                              className="rounded-md border border-white/15 bg-white/8 px-2 py-0.5 text-[11px] font-semibold text-white/85 hover:bg-white/18 cursor-pointer"
                            >
                              + {ev.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </form>
                  )}

                  <div className="space-y-2.5">
                    {draftActivities.map((entry, idx) => {
                      const def = fixedDefById.get(entry.id);
                      const isCustom = isCustomActivityId(entry.id);
                      const isUploadingThis = uploadingActivityId === entry.id;

                      return (
                        <div
                          key={entry.id}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            entry.participated
                              ? 'border-[#D9F99D]/35 bg-[#D9F99D]/[0.05]'
                              : 'border-white/10 bg-white/[0.025]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[12px] font-extrabold text-[#D9F99D] tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                {isCustom ? (
                                  <input
                                    type="text"
                                    value={entry.title || ''}
                                    onChange={(e) =>
                                      updateActivityEntry(entry.id, { title: e.target.value })
                                    }
                                    placeholder="Tên sự kiện..."
                                    className="h-7 min-w-[180px] rounded border border-white/15 bg-black/45 px-2 text-[13.5px] font-bold text-white focus:border-[#D9F99D] focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-[14px] font-extrabold text-white">
                                    {def?.title || entry.id}
                                  </span>
                                )}
                                {def?.badge && (
                                  <span className="rounded bg-[#FCA5A5]/18 px-2 py-0.5 text-[10.5px] font-extrabold text-[#FCA5A5]">
                                    {def.badge}
                                  </span>
                                )}
                                {isCustom && (
                                  <span className="rounded bg-[#67E8F9]/18 px-2 py-0.5 text-[10.5px] font-extrabold text-[#67E8F9]">
                                    Sự kiện thêm
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11.5px] text-white/55">
                                {def?.description ||
                                  'Sự kiện thêm ngoài 8 hoạt động cố định (hiện đầy đủ trên Wrapped Slide 4)'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateActivityEntry(entry.id, {
                                    participated: !entry.participated,
                                  })
                                }
                                className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[11.5px] font-extrabold transition-colors cursor-pointer ${
                                  entry.participated
                                    ? 'border-[#D9F99D]/60 bg-[#D9F99D] text-[#141414]'
                                    : 'border-white/15 bg-white/6 text-white/65 hover:bg-white/12'
                                }`}
                              >
                                <span>{entry.participated ? 'Đã tham gia' : 'Chưa tham gia'}</span>
                              </button>

                              {isCustom && (
                                <button
                                  type="button"
                                  title="Xóa sự kiện này khỏi hồ sơ"
                                  onClick={() => handleRemoveCustomActivity(entry.id)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 text-[#F87171] hover:bg-[#F87171]/22 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {entry.participated && (
                            <div className="mt-3 flex flex-col gap-2.5 border-t border-white/10 pt-3 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                value={entry.role}
                                onChange={(e) =>
                                  updateActivityEntry(entry.id, { role: e.target.value })
                                }
                                placeholder={`Vai trò (${def?.rolePlaceholder || 'Thành viên tham gia...'})`}
                                className="h-9 flex-1 rounded-lg border border-white/12 bg-black/45 px-3 text-[12.5px] font-medium text-white placeholder:text-white/35 focus:border-[#D9F99D] focus:outline-none"
                              />

                              <div className="flex items-center gap-2 shrink-0">
                                {entry.imageUrl && (
                                  <>
                                    <img
                                      src={entry.imageUrl}
                                      alt=""
                                      className="h-7 w-7 rounded object-cover ring-1 ring-white/25"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveActivityImage(entry.id)}
                                      className="text-[11px] font-bold text-[#F87171] hover:underline cursor-pointer"
                                    >
                                      Gỡ ảnh
                                    </button>
                                  </>
                                )}
                                <input
                                  ref={(el) => {
                                    activityFileInputRefs.current[entry.id] = el;
                                  }}
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => void handleUploadActivityImage(entry.id, e)}
                                  className="hidden"
                                />
                                <button
                                  type="button"
                                  disabled={isUploadingThis || cloudBusy}
                                  onClick={() => activityFileInputRefs.current[entry.id]?.click()}
                                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-3 text-[11.5px] font-bold text-white/85 hover:bg-white/16 disabled:opacity-50 cursor-pointer"
                                >
                                  <ImagePlus className="h-3.5 w-3.5 text-[#D9F99D]" />
                                  <span>
                                    {isUploadingThis
                                      ? 'Đang nén...'
                                      : entry.imageUrl
                                        ? 'Đổi ảnh Slide 4'
                                        : 'Gắn ảnh Slide 4'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Preview of ALL participated events on Wrapped Slide 4 */}
                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-extrabold text-white/85">
                        Hiển thị trên Wrapped Slide 4 ({allSlide4Projects.length} sự kiện)
                      </span>
                      <span className="text-white/50">
                        Mọi sự kiện đã tham gia đều hiển thị đầy đủ
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allSlide4Projects.map((p) => {
                        const cleanImpact = stripScoreImpact(p.impact);
                        return (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-black/40 px-2.5 py-1 text-[11.5px] font-semibold text-white/85"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: p.palette[0] }}
                            />
                            <span>{p.name}</span>
                            {cleanImpact && (
                              <span className="text-[#D9F99D] font-bold">{cleanImpact}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Danger Zone */}
                <div className="flex items-center justify-end border-t border-white/10 pt-4">
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={handleDeleteMember}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#F87171]/35 px-3.5 text-[12.5px] font-bold text-[#F87171] hover:bg-[#F87171]/15 disabled:opacity-45 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Xóa thành viên này</span>
                  </button>
                </div>
              </section>
            );
          })()
        ) : activeTab === 'events' && selectedEvent ? (
          (() => {
            const participantsWithState = members
              .map((m) => ({
                member: m,
                state: getEffectiveMemberEventState(m, selectedEvent),
              }))
              .filter((item) => item.state.participated)
              .sort((a, b) => compareMembersClean(a.member, b.member));

            const nonParticipants = members
              .filter((m) => !getEffectiveMemberEventState(m, selectedEvent).participated)
              .sort(compareMembersClean);

            const pQuery = normalizeVietnameseText(eventParticipantSearch);
            const filteredParticipants = pQuery
              ? participantsWithState.filter(
                  ({ member: m, state }) =>
                    normalizeVietnameseText(m.name).includes(pQuery) ||
                    normalizeVietnameseText(m.mssv || '').includes(pQuery) ||
                    normalizeVietnameseText(state.role).includes(pQuery)
                )
              : participantsWithState;

            const addQuery = normalizeVietnameseText(eventAddSearch);
            const filteredNonParticipants = addQuery
              ? nonParticipants.filter(
                  (m) =>
                    normalizeVietnameseText(m.name).includes(addQuery) ||
                    normalizeVietnameseText(m.mssv || '').includes(addQuery)
                )
              : nonParticipants;

            const filteredCandidateIds = filteredNonParticipants.map((m) => m.id);
            const allFilteredSelected =
              filteredCandidateIds.length > 0 &&
              filteredCandidateIds.every((id) => eventSelectedToAdd.includes(id));

            return (
              <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
                {showNewEventForm && (
                  <form
                    onSubmit={handleCreateCustomEvent}
                    className="space-y-3 rounded-xl border border-[#67E8F9]/45 bg-[#67E8F9]/10 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-extrabold text-[#67E8F9]">
                        Tạo sự kiện mới (sau khi tạo bạn có thể thêm thành viên ngay vào sự kiện)
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNewEventForm(false)}
                        className="text-white/60 hover:text-white cursor-pointer"
                        aria-label="Đóng biểu mẫu tạo sự kiện"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto]">
                      <input
                        type="text"
                        value={newEventTitle}
                        onChange={(e) => setNewEventTitle(e.target.value)}
                        placeholder="Tên sự kiện (VD: Ôn thi Tiếng Anh đầu vào, Workshop Media...)"
                        autoFocus
                        className="h-10 rounded-lg border border-white/15 bg-black/50 px-3 text-[13px] font-semibold text-white placeholder:text-white/40 focus:border-[#67E8F9] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-10 rounded-lg bg-[#67E8F9] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
                      >
                        Tạo &amp; Thêm thành viên
                      </button>
                    </div>
                  </form>
                )}

                {/* Event Action Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Calendar className="h-5 w-5 text-[#67E8F9] shrink-0" />
                      {selectedEvent.isCustom ? (
                        <input
                          type="text"
                          value={eventCustomTitleDraft}
                          onChange={(e) => setEventCustomTitleDraft(e.target.value)}
                          aria-label="Tên sự kiện"
                          className="font-display-wrapped min-w-[220px] flex-1 rounded-lg border border-white/15 bg-white/6 px-3 py-1 text-[20px] font-extrabold text-white focus:border-[#67E8F9] focus:outline-none"
                        />
                      ) : (
                        <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                          {selectedEvent.title}
                        </h2>
                      )}
                      {selectedEvent.badge && (
                        <span className="rounded-md bg-[#FCA5A5]/18 px-2 py-0.5 text-[11px] font-extrabold text-[#FCA5A5]">
                          {selectedEvent.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[12.5px] text-white/65">
                      {selectedEvent.description} ·{' '}
                      <strong className="text-[#D9F99D]">
                        {participantsWithState.length}/{members.length} thành viên đã tham gia
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedEvent.isCustom && (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => void handleDeleteCustomEvent(selectedEvent)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#F87171]/40 bg-[#F87171]/12 px-3 text-[12.5px] font-bold text-[#F87171] hover:bg-[#F87171]/22 disabled:opacity-45 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Xóa sự kiện</span>
                      </button>
                    )}

                    {isEventDirty && (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => {
                          setEventPendingMap({});
                          setEventCustomTitleDraft(selectedEvent.title);
                          setStatusMsg('');
                        }}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12px] font-bold text-white/75 hover:bg-white/10 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                        <span>Hủy thay đổi</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleSaveEventChanges()}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-extrabold transition-colors disabled:opacity-50 cursor-pointer ${
                        isEventDirty
                          ? 'bg-[#D9F99D] text-[#141414] hover:bg-[#ECFCCB]'
                          : 'bg-[#67E8F9] text-[#141414] hover:bg-[#A5F3FC]'
                      }`}
                    >
                      <Save className="h-4 w-4" />
                      <span>
                        {cloudBusy
                          ? 'Đang lưu...'
                          : isEventDirty
                            ? 'Lưu sự kiện'
                            : 'Đã đồng bộ'}
                      </span>
                    </button>
                  </div>
                </div>

                {statusMsg && (
                  <div
                    className={`rounded-lg border px-4 py-2.5 text-[13px] font-semibold ${
                      statusTone === 'warn'
                        ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FDE68A]'
                        : 'border-[#D9F99D]/35 bg-[#D9F99D]/10 text-[#D9F99D]'
                    }`}
                  >
                    {statusMsg}
                  </div>
                )}

                {/* Event Defaults & Shared Slide 4 Image Bar */}
                <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px] font-extrabold text-[#67E8F9]">
                      Thiết lập nhanh khi thêm thành viên vào sự kiện
                    </div>
                    <span className="text-[11px] text-white/55">
                      Khi xem Wrapped của từng bạn, mọi sự kiện bạn đó tham gia vẫn hiện đầy đủ
                    </span>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-white/65">
                      Vai trò mặc định cho người mới thêm
                    </label>
                    <input
                      type="text"
                      value={eventDefaultRoleDraft}
                      onChange={(e) => setEventDefaultRoleDraft(e.target.value)}
                      placeholder={`VD: ${selectedEvent.rolePlaceholder}`}
                      className="h-9 w-full rounded-lg border border-white/12 bg-black/45 px-3 text-[12.5px] font-medium text-white placeholder:text-white/40 focus:border-[#67E8F9] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div>
                      {participantsWithState.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApplyDefaultRoleToParticipants}
                          className="h-8 rounded-md border border-[#67E8F9]/35 bg-[#67E8F9]/10 px-3 text-[11.5px] font-bold text-[#67E8F9] hover:bg-[#67E8F9]/20 cursor-pointer"
                        >
                          Điền vai trò mặc định cho người chưa có vai trò
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={eventImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadSharedEventImage(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingEventImage || cloudBusy}
                        onClick={() => eventImageInputRef.current?.click()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-3 text-[11.5px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-[#D9F99D]" />
                        <span>
                          {uploadingEventImage
                            ? 'Đang nén...'
                            : 'Gắn ảnh Slide 4 chung cho sự kiện'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Section 1: Thêm thành viên vào sự kiện (immediately visible at top) */}
                <div className="space-y-3 rounded-xl border border-[#67E8F9]/28 bg-[#67E8F9]/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-[#67E8F9]" />
                      <h3 className="text-[14.5px] font-extrabold text-white">
                        Thêm thành viên vào sự kiện ({nonParticipants.length} chưa tham gia)
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {filteredNonParticipants.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (allFilteredSelected) {
                              setEventSelectedToAdd((prev) =>
                                prev.filter((id) => !filteredCandidateIds.includes(id))
                              );
                            } else {
                              setEventSelectedToAdd((prev) =>
                                Array.from(new Set([...prev, ...filteredCandidateIds]))
                              );
                            }
                          }}
                          className="h-8 rounded-lg border border-white/15 bg-white/6 px-2.5 text-[11.5px] font-bold text-white/85 hover:bg-white/12 cursor-pointer"
                        >
                          {allFilteredSelected
                            ? 'Bỏ chọn tất cả'
                            : `Chọn tất cả (${filteredNonParticipants.length})`}
                        </button>
                      )}

                      {eventSelectedToAdd.length > 0 && (
                        <button
                          type="button"
                          disabled={cloudBusy}
                          onClick={() => void handleAddSelectedToEvent(eventSelectedToAdd)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Thêm {eventSelectedToAdd.length} thành viên đã chọn</span>
                        </button>
                      )}
                      {members.length < MAX_MEMBERS && (
                        <button
                          type="button"
                          onClick={() => setShowQuickNewMember((v) => !v)}
                          className="h-8 rounded-lg border border-[#D9F99D]/40 bg-[#D9F99D]/10 px-2.5 text-[11.5px] font-bold text-[#D9F99D] hover:bg-[#D9F99D]/20 cursor-pointer"
                        >
                          + Tạo thành viên mới ({members.length}/{MAX_MEMBERS})
                        </button>
                      )}
                    </div>
                  </div>

                  {showQuickNewMember && members.length < MAX_MEMBERS && (
                    <form
                      onSubmit={(e) => void handleQuickCreateAndAddMember(e)}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-[#D9F99D]/35 bg-[#D9F99D]/[0.06] p-3 sm:grid-cols-[1fr_160px_auto]"
                    >
                      <input
                        type="text"
                        value={quickNewMemberName}
                        onChange={(e) => setQuickNewMemberName(e.target.value)}
                        placeholder="Họ và tên thành viên mới..."
                        autoFocus
                        className="h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-[12.5px] font-semibold text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={quickNewMemberMssv}
                        onChange={(e) => setQuickNewMemberMssv(e.target.value)}
                        placeholder="MSSV (tùy chọn)"
                        className="h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-[12.5px] font-semibold text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={cloudBusy}
                          className="h-9 rounded-lg bg-[#D9F99D] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-50 cursor-pointer"
                        >
                          Tạo &amp; Thêm vào sự kiện
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowQuickNewMember(false)}
                          className="h-9 rounded-lg border border-white/15 px-2.5 text-[11.5px] font-semibold text-white/70 hover:bg-white/10 cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
                    <input
                      type="text"
                      value={eventAddSearch}
                      onChange={(e) => setEventAddSearch(e.target.value)}
                      placeholder="Tìm tên / MSSV thành viên có sẵn hoặc gõ tên mới để thêm vào sự kiện..."
                      className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pl-9 pr-3 text-[12.5px] text-white placeholder:text-white/45 focus:border-[#67E8F9] focus:outline-none"
                    />
                  </div>

                  {filteredNonParticipants.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-[12.5px] text-white/65">
                      <span>
                        {nonParticipants.length === 0 && !eventAddSearch.trim()
                          ? 'Tất cả thành viên hiện có đã tham gia sự kiện này!'
                          : `Không tìm thấy "${eventAddSearch.trim()}" trong danh sách chưa tham gia.`}
                      </span>
                      {eventAddSearch.trim().length > 0 &&
                        members.length < MAX_MEMBERS &&
                        !members.some(
                          (m) =>
                            normalizeVietnameseText(m.name) ===
                            normalizeVietnameseText(eventAddSearch)
                        ) && (
                          <button
                            type="button"
                            disabled={cloudBusy}
                            onClick={async () => {
                              const ok = await createAndAddMemberByName(eventAddSearch);
                              if (ok) setEventAddSearch('');
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              Tạo &amp; thêm &ldquo;{eventAddSearch.trim()}&rdquo; vào sự kiện
                            </span>
                          </button>
                        )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-[260px] overflow-y-auto pr-1">
                      {filteredNonParticipants.map((m) => {
                        const checked = eventSelectedToAdd.includes(m.id);
                        return (
                          <div
                            key={m.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                              checked
                                ? 'border-[#67E8F9]/55 bg-[#67E8F9]/12'
                                : 'border-white/10 bg-black/30 hover:bg-white/[0.06]'
                            }`}
                          >
                            <label className="flex min-w-0 flex-1 items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEventSelectedToAdd((prev) => [...prev, m.id]);
                                  } else {
                                    setEventSelectedToAdd((prev) =>
                                      prev.filter((id) => id !== m.id)
                                    );
                                  }
                                }}
                                className="h-4 w-4 rounded border-white/30 accent-[#67E8F9] cursor-pointer"
                              />
                              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full ring-1 ring-white/20">
                                <MemberPortrait
                                  member={m}
                                  className="h-full w-full"
                                  roundedClass="rounded-full"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[12.5px] font-bold text-white">
                                  {m.name}
                                </div>
                                <div className="truncate text-[10.5px] text-white/55">
                                  {m.mssv ? `${m.mssv} · ` : ''}
                                  {m.role}
                                </div>
                              </div>
                            </label>

                            <button
                              type="button"
                              disabled={cloudBusy}
                              onClick={() => void handleAddSelectedToEvent([m.id])}
                              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#67E8F9]/40 bg-[#67E8F9]/12 px-2 text-[11px] font-extrabold text-[#67E8F9] hover:bg-[#67E8F9] hover:text-[#141414] disabled:opacity-50 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Thêm</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Section 2: Danh sách thành viên đã tham gia sự kiện */}
                <div className="space-y-3 border-t border-white/10 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#D9F99D]" />
                      <h3 className="text-[14.5px] font-extrabold text-[#D9F99D]">
                        Thành viên đã tham gia ({participantsWithState.length})
                      </h3>
                    </div>
                    {participantsWithState.length > 4 && (
                      <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
                        <input
                          type="text"
                          value={eventParticipantSearch}
                          onChange={(e) => setEventParticipantSearch(e.target.value)}
                          placeholder="Lọc trong danh sách đã tham gia..."
                          className="h-8 w-full rounded-lg border border-white/12 bg-white/6 pl-8 pr-3 text-[12px] text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {filteredParticipants.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-center text-[13px] text-white/60">
                      {participantsWithState.length === 0
                        ? `Chưa có thành viên nào tham gia "${selectedEvent.title}". Hãy chọn thành viên ở khung bên trên để thêm vào.`
                        : 'Không tìm thấy thành viên phù hợp với từ khóa lọc.'}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {filteredParticipants.map(({ member: m, state }) => {
                        const isModified = Boolean(eventPendingMap[m.id]);
                        return (
                          <div
                            key={m.id}
                            className={`grid grid-cols-1 gap-2.5 rounded-xl border p-3 sm:grid-cols-[minmax(180px,1.2fr)_1fr_auto] sm:items-center ${
                              isModified
                                ? 'border-[#67E8F9]/45 bg-[#67E8F9]/[0.06]'
                                : 'border-[#D9F99D]/25 bg-[#D9F99D]/[0.04]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-white/20">
                                <MemberPortrait
                                  member={m}
                                  className="h-full w-full"
                                  roundedClass="rounded-full"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[13px] font-bold text-white">
                                    {m.name}
                                  </span>
                                  {isModified && (
                                    <span className="shrink-0 rounded bg-[#67E8F9]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#67E8F9]">
                                      Mới sửa
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-[11px] text-white/55">
                                  {m.mssv ? `${m.mssv} · ` : ''}
                                  {m.role}
                                </div>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={state.role}
                              onChange={(e) =>
                                updateMemberEventDraft(m, { role: e.target.value })
                              }
                              placeholder={selectedEvent.defaultRole}
                              aria-label={`Vai trò của ${m.name} trong ${selectedEvent.title}`}
                              className="h-9 w-full rounded-lg border border-white/12 bg-black/45 px-2.5 text-[12.5px] font-medium text-white placeholder:text-white/35 focus:border-[#D9F99D] focus:outline-none"
                            />

                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Xem Wrapped của thành viên này"
                                disabled={cloudBusy}
                                onClick={async () => {
                                  const savedList = isEventDirty
                                    ? await handleSaveEventChanges()
                                    : members;
                                  const target =
                                    savedList?.find((item) => item.id === m.id) || m;
                                  onPreviewMember(target);
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#A5B4FC]/18 px-2.5 text-[11.5px] font-bold text-[#C7D2FE] hover:bg-[#A5B4FC]/30 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span className="hidden md:inline">Wrapped</span>
                              </button>
                              <button
                                type="button"
                                title="Gỡ khỏi sự kiện này"
                                onClick={() =>
                                  updateMemberEventDraft(m, { participated: false })
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 text-[#F87171] hover:bg-[#F87171]/22 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })()
        ) : activeTab === 'alumni' && alumniDraft ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                    {getAlumniDisplayName(alumniDraft)}
                  </h2>
                  {isFounderAlumni(alumniDraft) && (
                    <span className="rounded-md border border-[#F9A8D4]/50 bg-[#FF79C6]/20 px-2 py-0.5 text-[11px] font-extrabold text-[#FBCFE8]">
                      Khách mời đặc biệt · Người khai mở
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-white/65">
                  ID: {alumniDraft.id} · {alumniDraft.cardTitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAlumniShareLink}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white hover:bg-white/10 cursor-pointer"
                >
                  {copiedLink ? <Check className="h-4 w-4 text-[#D9F99D]" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedLink ? 'Đã chép link' : 'Link chia sẻ'}</span>
                </button>

                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={async () => {
                    await handleSaveAlumniDraft();
                    onPreviewAlumni(alumniDraft);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#A5B4FC] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#C7D2FE] disabled:opacity-50 cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                  <span>Xem Wrapped</span>
                </button>

                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={handleSaveAlumniDraft}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>{cloudBusy ? 'Đang lưu...' : 'Lưu'}</span>
                </button>
              </div>
            </div>

            {missingDefaultAlumni.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#D9F99D]/45 bg-[#D9F99D]/12 px-4 py-3">
                <div className="space-y-1">
                  <div className="text-[13px] font-extrabold text-[#D9F99D]">
                    Đang thiếu {missingDefaultAlumni.length}/{DEFAULT_ALUMNI.length} hồ sơ Cựu TV &amp; Khách mời trên Firestore
                  </div>
                  <p className="text-[12px] text-white/80">
                    Thiếu: {missingDefaultAlumni.map((item) => getAlumniDisplayName(item)).join(', ')}. Khôi phục sẽ giữ nguyên dữ liệu hiện có &amp; không ảnh hưởng 50 thành viên.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleRestoreMissingAlumni()}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#D9F99D] px-4 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-45 cursor-pointer"
                >
                  <CloudUpload className="h-4 w-4" />
                  <span>
                    {cloudBusy
                      ? 'Đang đồng bộ...'
                      : `Khôi phục & đồng bộ (${missingDefaultAlumni.length})`}
                  </span>
                </button>
              </div>
            )}

            {hasAlumniRemoteUpdate && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#67E8F9]/40 bg-[#67E8F9]/12 px-4 py-2.5 text-[12.5px] font-semibold text-[#A5F3FC]">
                <span>
                  Hồ sơ Cựu thành viên này vừa có cập nhật mới từ máy Admin khác trên Firestore.
                </span>
                <button
                  type="button"
                  onClick={handleReloadAlumniFromCloud}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Tải bản mới từ Firestore</span>
                </button>
              </div>
            )}

            {statusMsg && (
              <div
                className={`rounded-lg border px-4 py-2.5 text-[13px] font-semibold ${
                  statusTone === 'warn'
                    ? 'border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FDE68A]'
                    : 'border-[#D9F99D]/35 bg-[#D9F99D]/10 text-[#D9F99D]'
                }`}
              >
                {statusMsg}
              </div>
            )}

            {/* Portrait Upload */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div
                className={`shrink-0 overflow-hidden ring-2 ring-white/25 ${
                  isFounderAlumni(alumniDraft)
                    ? 'h-24 w-32 rounded-xl'
                    : 'h-24 w-24 rounded-full'
                }`}
              >
                <MemberPortrait
                  member={alumniDraft}
                  className="h-full w-full"
                  roundedClass={isFounderAlumni(alumniDraft) ? 'rounded-xl' : 'rounded-full'}
                  fit={isFounderAlumni(alumniDraft) ? 'contain' : 'cover'}
                />
              </div>

              <div className="flex-1 space-y-2">
                <div className="text-[14px] font-bold text-white">
                  Ảnh chân dung Cựu thành viên (nén gọn &lt; 500KB)
                </div>
                <p className="text-[12px] text-white/60">
                  Hiển thị trên Trang 1 (Chào mừng trở về) và Thẻ Tên Vinh Danh 3D ở Trang 5.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <input
                    ref={alumniPortraitInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadAlumniPortrait}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => alumniPortraitInputRef.current?.click()}
                    disabled={uploadingImg || cloudBusy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white text-[12.5px] font-bold text-[#141414] px-3.5 hover:bg-white/90 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingImg ? 'Đang nén ảnh...' : 'Tải ảnh chân dung'}</span>
                  </button>

                  {alumniDraft.portraitUrl && (
                    <button
                      type="button"
                      onClick={() => applyAlumniDraftChange({ ...alumniDraft, portraitUrl: '' })}
                      className="inline-flex h-9 items-center rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/75 hover:bg-white/10 cursor-pointer"
                    >
                      Dùng ảnh mặc định
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Custom Memory Photos for Page 3 (Prominent Album Uploader) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverMemoryDrop(true);
              }}
              onDragLeave={() => setDragOverMemoryDrop(false)}
              onDrop={handleDropAlumniMemoryPhotos}
              className={`space-y-4 rounded-xl border p-4 transition-colors ${
                dragOverMemoryDrop
                  ? 'border-[#D9F99D] bg-[#D9F99D]/12'
                  : 'border-[#D9F99D]/28 bg-[#D9F99D]/[0.04]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-extrabold text-white">
                      Bộ ảnh kỷ niệm riêng (Trang 3 · {alumniDraft.customPhotos.length}/{MAX_ALUMNI_CUSTOM_PHOTOS} ảnh)
                    </h3>
                    {isAlumniDirty && (
                      <span className="rounded-md bg-[#FBBF24]/20 px-2 py-0.5 text-[11px] font-bold text-[#FDE68A]">
                        Chưa lưu thay đổi
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-white/70">
                    {isFounderAlumni(alumniDraft)
                      ? 'Nếu tải ảnh lên đây, Trang 3 sẽ ưu tiên hiển thị bộ ảnh kỷ niệm riêng của Chị Lê Thanh Phương Hà. Nếu để trống, hệ thống tự động hiển thị bộ ảnh kỷ niệm chung của nhà Unicorn.'
                      : 'Mỗi cựu thành viên có bộ ảnh kỷ niệm riêng biệt (không dùng chung bộ ảnh 50 thành viên 2026). Kéo thả hoặc bấm nút bên phải để thêm nhiều ảnh cùng lúc.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={alumniMemoryInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleUploadAlumniMemoryPhotos}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => alumniMemoryInputRef.current?.click()}
                    disabled={
                      uploadingAlumniPhotos ||
                      cloudBusy ||
                      alumniDraft.customPhotos.length >= MAX_ALUMNI_CUSTOM_PHOTOS
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-45 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>
                      {uploadingAlumniPhotos
                        ? 'Đang nén & tải ảnh...'
                        : '+ Thêm bộ ảnh kỷ niệm'}
                    </span>
                  </button>

                  {alumniDraft.customPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        applyAlumniDraftChange({ ...alumniDraft, customPhotos: [] })
                      }
                      className="inline-flex h-9 items-center rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/75 hover:bg-white/10 cursor-pointer"
                    >
                      Xóa hết ảnh
                    </button>
                  )}
                </div>
              </div>

              {alumniDraft.customPhotos.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {alumniDraft.customPhotos.map((photoSrc, idx) => (
                    <div
                      key={idx}
                      className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-white/15 bg-black/50"
                    >
                      <img
                        src={photoSrc}
                        alt={`Kỷ niệm ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveAlumniMemoryPhoto(idx)}
                        aria-label={`Xóa ảnh kỷ niệm ${idx + 1}`}
                        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white ring-1 ring-white/25 transition-colors hover:bg-[#EF4444] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>

                      <div className="absolute right-2 bottom-1.5 left-2 flex items-center justify-between gap-1">
                        <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-extrabold text-white/90">
                          #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMoveAlumniMemoryPhoto(idx, -1)}
                              aria-label={`Đưa ảnh ${idx + 1} lên trước`}
                              className="flex h-6 w-6 items-center justify-center rounded bg-black/75 text-white ring-1 ring-white/25 hover:bg-white/20 cursor-pointer"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                          )}
                          {idx < alumniDraft.customPhotos.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleMoveAlumniMemoryPhoto(idx, 1)}
                              aria-label={`Đưa ảnh ${idx + 1} ra sau`}
                              className="flex h-6 w-6 items-center justify-center rounded bg-black/75 text-white ring-1 ring-white/25 hover:bg-white/20 cursor-pointer"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => alumniMemoryInputRef.current?.click()}
                  disabled={uploadingAlumniPhotos || cloudBusy}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D9F99D]/35 bg-black/25 px-4 py-6 text-center transition-colors hover:border-[#D9F99D] hover:bg-[#D9F99D]/8 cursor-pointer"
                >
                  <ImagePlus className="h-6 w-6 text-[#D9F99D]" />
                  <span className="text-[13px] font-bold text-white">
                    Chưa có ảnh kỷ niệm riêng cho {getAlumniDisplayName(alumniDraft, true)}
                  </span>
                  <span className="text-[12px] text-white/60">
                    Bấm vào đây hoặc kéo thả nhiều ảnh vào khung này để tải lên (tối đa {MAX_ALUMNI_CUSTOM_PHOTOS} ảnh).
                  </span>
                </button>
              )}
            </div>

            {/* Alumni Core Identity & Time Together */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-1 block text-[11.5px] font-bold text-white/70">
                  Danh xưng
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['Anh', 'Chị'] as AlumniHonorific[]).map((h) => {
                    const selected = alumniDraft.honorific === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() =>
                          applyAlumniDraftChange({ ...alumniDraft, honorific: h })
                        }
                        className={`h-10 rounded-lg border text-[13.5px] font-extrabold transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#D9F99D] bg-[#D9F99D]/18 text-[#D9F99D]'
                            : 'border-white/12 bg-white/6 text-white/75 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <FieldInput
                label="Họ và tên (không cần lặp lại Anh/Chị)"
                value={alumniDraft.name}
                onChange={(v) => applyAlumniDraftChange({ ...alumniDraft, name: v })}
              />

              <div className="sm:col-span-2">
                <FieldInput
                  label="Danh hiệu Thẻ Tên Vinh Danh (chỉ hiện ở Trang 5)"
                  value={alumniDraft.cardTitle}
                  onChange={(v) =>
                    applyAlumniDraftChange({ ...alumniDraft, cardTitle: v })
                  }
                />
              </div>

              <div>
                <FieldInput
                  label="Số ngày đồng hành"
                  type="number"
                  value={String(alumniDraft.daysTogether)}
                  onChange={(v) => {
                    const nextDays = Math.max(0, Math.round(Number(v) || 0));
                    applyAlumniDraftChange({
                      ...alumniDraft,
                      daysTogether: nextDays,
                      minutesTogether: nextDays * 1440,
                    });
                  }}
                />
              </div>

              <div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <FieldInput
                      label={`Số phút đồng hành (${formatAlumniNumber(alumniDraft.minutesTogether)} phút)`}
                      type="number"
                      value={String(alumniDraft.minutesTogether)}
                      onChange={(v) =>
                        applyAlumniDraftChange({
                          ...alumniDraft,
                          minutesTogether: Math.max(0, Math.round(Number(v) || 0)),
                        })
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      applyAlumniDraftChange({
                        ...alumniDraft,
                        minutesTogether: alumniDraft.daysTogether * 1440,
                      })
                    }
                    className="h-10 shrink-0 rounded-lg border border-white/15 bg-white/8 px-3 text-[11.5px] font-bold text-white/85 hover:bg-white/14 cursor-pointer"
                  >
                    = Ngày × 1.440
                  </button>
                </div>
              </div>
            </div>

            {/* Danger Zone */}
            <div className="flex items-center justify-end border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={handleDeleteAlumni}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#F87171]/35 px-3.5 text-[12.5px] font-bold text-[#F87171] hover:bg-[#F87171]/15 disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Xóa cựu thành viên này</span>
              </button>
            </div>
          </section>
        ) : activeTab === 'alumni' ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <h2 className="font-display-wrapped text-[20px] font-extrabold text-white">
              Chưa có Cựu thành viên &amp; Khách mời nào
            </h2>
            <p className="max-w-md text-[13px] text-white/70">
              Bạn có thể khôi phục ngay toàn bộ {DEFAULT_ALUMNI.length} hồ sơ Cựu thành viên &amp; Khách mời gốc nhà Unicorn lên Firestore mà không ảnh hưởng tới 50 thành viên hiện tại.
            </p>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => void handleRestoreMissingAlumni()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-4 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-45 cursor-pointer"
            >
              <CloudUpload className="h-4 w-4" />
              <span>Khôi phục &amp; đồng bộ {DEFAULT_ALUMNI.length} hồ sơ gốc</span>
            </button>
          </section>
        ) : activeTab === 'music' ? (
          (() => {
            const effectiveMember = getEffectiveMemberSlideTracks(musicDraftStarts);
            const effectiveFounder = getEffectiveFounderSlideTracks(musicDraftStarts);
            const effectiveGeneral = getAllEffectiveMusicTracks(musicDraftStarts);
            const allEffective = [...effectiveMember, ...effectiveFounder, ...effectiveGeneral];
            const selectedTrack =
              allEffective.find((t) => t.videoId === selectedTrackId) ||
              effectiveMember[0] ||
              effectiveGeneral[0];
            const memberIdx = MEMBER_SLIDE_TRACKS.findIndex(
              (t) => t.videoId === selectedTrack.videoId
            );
            const founderIdx = FOUNDER_SLIDE_TRACKS.findIndex(
              (t) => t.videoId === selectedTrack.videoId
            );
            const sharedIdx = SHARED_SLIDE_TRACKS.findIndex(
              (t) => t.videoId === selectedTrack.videoId
            );
            const slideRoleLabel =
              memberIdx >= 0
                ? `Thành viên · ${MEMBER_SLIDE_LABELS[memberIdx]}`
                : founderIdx >= 0
                  ? `Nhạc riêng Chị Phương Hà · ${FOUNDER_SLIDE_LABELS[founderIdx]}`
                  : sharedIdx >= 0
                    ? `Cựu thành viên · ${SHARED_SLIDE_LABELS[sharedIdx]}`
                    : undefined;
            return (
              <MusicChorusEditor
                selectedTrack={selectedTrack}
                slideRoleLabel={slideRoleLabel}
                draftStarts={musicDraftStarts}
                isDirty={isMusicDirty}
                cloudBusy={cloudBusy}
                statusMsg={statusMsg}
                statusTone={statusTone}
                onUpdateTrackStart={handleUpdateMusicTrackStart}
                onResetTrackDefault={handleResetTrackDefault}
                onSaveAllMusic={() => void handleSaveMusicChorusSettings()}
              />
            );
          })()
        ) : null}
      </div>
    </div>
  );
};

const FieldInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'number';
  placeholder?: string;
}> = ({ label, value, onChange, type = 'text', placeholder }) => (
  <label className="block">
    <span className="mb-1 block text-[11.5px] font-bold text-white/70">{label}</span>
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-white/12 bg-white/6 px-3 text-[13.5px] font-semibold text-white placeholder:text-white/35 focus:border-[#FCA5A5] focus:outline-none"
    />
  </label>
);
