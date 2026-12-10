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
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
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
  ACTIVITY_POINT_PRESETS,
  MAX_TOTAL_ACTIVITIES,
  UNICORN_ACTIVITIES,
  UNICORN_BASE_SCORE,
  applyActivitySyncToMember,
  calculateFromActivities,
  clampActivityPoints,
  createCustomActivityEntry,
  formatScoreNumber,
  getActivityPoints,
  getAllParticipatedProjects,
  getCustomActivityPalette,
  isCustomActivityId,
  normalizeActivities,
  rankAndScoreAllMembers,
} from '../utils/unicornScoring';
import {
  DEFAULT_BACK_TRAITS,
  DEFAULT_MEMBER_DAYS,
  DEFAULT_MEMBER_MINUTES,
  MembersSyncStatus,
  UNRANKED_TOP_PERCENT,
  createBlankMember,
  formatMemberNumber,
  getMemberMinutes,
  normalizeVietnameseText,
} from '../data/members';
import {
  createBlankAlumni,
  formatAlumniNumber,
  getAlumniDisplayName,
} from '../data/alumni';
import {
  ADMIN_EMAILS,
  auth,
  googleProvider,
  isAuthorizedAdminEmail,
  isFirebaseConfigured,
} from '../lib/firebase';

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
  onUpsertMember,
  onBatchUpdateMembers,
  onDeleteMember,
  onResetDefaults,
  onSyncAllToCloud,
  onPreviewMember,
  onUpsertAlumni,
  onDeleteAlumni,
  onResetAlumniDefaults,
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

  const [activeTab, setActiveTab] = useState<'members' | 'events' | 'alumni'>('members');
  const [selectedId, setSelectedId] = useState<string>(members[0]?.id || '');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<MemberProfile | null>(members[0] || null);
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);

  const [selectedEventKey, setSelectedEventKey] = useState<string>('on-thi-tieng-anh');
  const [eventSearch, setEventSearch] = useState('');
  const [eventParticipantSearch, setEventParticipantSearch] = useState('');
  const [eventAddSearch, setEventAddSearch] = useState('');
  const [extraCustomEvents, setExtraCustomEvents] = useState<EventCatalogEntry[]>([]);
  const [showNewEventForm, setShowNewEventForm] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventPoints, setNewEventPoints] = useState<number>(6500);
  const [eventPendingMap, setEventPendingMap] = useState<Record<string, EventMemberDraft>>({});
  const [eventSelectedToAdd, setEventSelectedToAdd] = useState<string[]>([]);
  const [eventDefaultRoleDraft, setEventDefaultRoleDraft] = useState<string>('');
  const [eventDefaultPointsDraft, setEventDefaultPointsDraft] = useState<number>(6500);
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

  const [pointInputDrafts, setPointInputDrafts] = useState<
    Partial<Record<string, string>>
  >({});
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const [copiedLink, setCopiedLink] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadingActivityId, setUploadingActivityId] =
    useState<UnicornActivityId | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const alumniPortraitInputRef = useRef<HTMLInputElement | null>(null);
  const alumniMemoryInputRef = useRef<HTMLInputElement | null>(null);
  const activityFileInputRefs = useRef<
    Partial<Record<string, HTMLInputElement | null>>
  >({});

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const isAlumniDirtyRef = useRef(isAlumniDirty);
  isAlumniDirtyRef.current = isAlumniDirty;
  const lastCloudMemberJsonRef = useRef<string>(
    members[0] ? JSON.stringify(members[0]) : ''
  );
  const lastCloudAlumniJsonRef = useRef<string>(
    alumni[0] ? JSON.stringify(alumni[0]) : ''
  );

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

  // Keep selection valid & detect true remote updates from Firestore without reacting to local keystrokes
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
      setPointInputDrafts({});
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
      setPointInputDrafts({});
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

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => {
      const ar = a.rank > 0 ? a.rank : Number.MAX_SAFE_INTEGER;
      const br = b.rank > 0 ? b.rank : Number.MAX_SAFE_INTEGER;
      if (ar !== br) return ar - br;
      return a.name.localeCompare(b.name, 'vi');
    });
    if (!q) return sorted;
    return sorted.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.rank > 0 ? String(m.rank).includes(q) : 'chưa xếp hạng'.includes(q))
    );
  }, [members, search]);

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
    setEventDefaultPointsDraft(ev.defaultPoints);
    setEventCustomTitleDraft(ev.title);
    setStatusMsg('');
  };

  useEffect(() => {
    if (!selectedEvent) return;
    setEventDefaultRoleDraft(selectedEvent.defaultRole);
    setEventDefaultPointsDraft(selectedEvent.defaultPoints);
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

  const applyAlumniDraftChange = (nextDraft: AlumniProfile) => {
    setAlumniDraft(nextDraft);
    if (!isAlumniDirtyRef.current) setIsAlumniDirty(true);
  };

  const selectMember = (m: MemberProfile) => {
    setSelectedId(m.id);
    setDraft(JSON.parse(JSON.stringify(m)) as MemberProfile);
    lastCloudMemberJsonRef.current = JSON.stringify(m);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setPointInputDrafts({});
    setStatusMsg('');
  };

  const selectAlumni = (a: AlumniProfile) => {
    setSelectedAlumniId(a.id);
    setAlumniDraft(JSON.parse(JSON.stringify(a)) as AlumniProfile);
    lastCloudAlumniJsonRef.current = JSON.stringify(a);
    setIsAlumniDirty(false);
    setHasAlumniRemoteUpdate(false);
    setStatusMsg('');
  };

  const handleReloadFromCloud = () => {
    const latest = members.find((m) => m.id === selectedId);
    if (!latest) return;
    setDraft(JSON.parse(JSON.stringify(latest)) as MemberProfile);
    lastCloudMemberJsonRef.current = JSON.stringify(latest);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setPointInputDrafts({});
    setFeedback('Đã tải dữ liệu mới nhất từ Firestore.');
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
      const next = members.map((m) => (m.id === draft.id ? draft : m));
      const res = await onUpsertMember(draft, next);
      if (res.cloudSaved) {
        setIsDirty(false);
        setHasRemoteUpdate(false);
        setFeedback(
          res.message || 'Đã lưu đúng hồ sơ thành viên và đồng bộ thời gian thực lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
        return true;
      }
      if (res.localSaved) {
        setIsDirty(false);
      }
      setFeedback(
        res.message ||
          (res.localSaved
            ? 'Đã lưu thông tin thành viên.'
            : 'Lỗi lưu trữ: dung lượng localStorage đã đạt giới hạn.'),
        res.localSaved && !isFirebaseConfigured ? 'ok' : 'warn'
      );
      return res.localSaved;
    } finally {
      setCloudBusy(false);
    }
  };

  const handleAutoScoreAndRank = async () => {
    setCloudBusy(true);
    try {
      const merged = draft
        ? members.map((m) => (m.id === draft.id ? draft : m))
        : members;
      const ranked = rankAndScoreAllMembers(merged);
      const nextSelected =
        ranked.find((m) => m.id === selectedId) || ranked[0] || null;
      if (nextSelected) {
        setDraft(JSON.parse(JSON.stringify(nextSelected)) as MemberProfile);
      }
      const res = await onBatchUpdateMembers(ranked);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setPointInputDrafts({});
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã tính điểm, cập nhật 3 chỉ số Thẻ 3D, Slide 4 & xếp hạng #1–#${ranked.length} tự động cho toàn bộ thành viên.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã tính điểm & xếp hạng tự động cho ${ranked.length} thành viên.`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleApplyDefaultMinutesAll = async () => {
    setCloudBusy(true);
    try {
      const merged = draft
        ? members.map((m) => (m.id === draft.id ? draft : m))
        : members;
      const updated = merged.map((m) => ({
        ...m,
        daysTogether: DEFAULT_MEMBER_DAYS,
        minutesTogether: DEFAULT_MEMBER_MINUTES,
      }));
      const nextSelected =
        updated.find((m) => m.id === selectedId) || updated[0] || null;
      if (nextSelected) {
        setDraft(JSON.parse(JSON.stringify(nextSelected)) as MemberProfile);
      }
      const res = await onBatchUpdateMembers(updated);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã đặt mặc định ~ ${formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút cho toàn bộ ${updated.length} thành viên trên Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã đặt mặc định ~ ${formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút cho ${updated.length} thành viên.`,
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

  const handleResetAll = async () => {
    setCloudBusy(true);
    try {
      const res =
        activeTab === 'alumni'
          ? await onResetAlumniDefaults()
          : await onResetDefaults();
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            (activeTab === 'alumni'
              ? 'Đã khôi phục 6 cựu thành viên mẫu lên Firestore.'
              : 'Đã khôi phục dữ liệu mẫu lên Firestore.'),
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            (activeTab === 'alumni'
              ? 'Đã khôi phục 6 cựu thành viên mẫu ban đầu.'
              : 'Đã khôi phục dữ liệu mẫu ban đầu.'),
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
    actId: UnicornActivityId,
    patch: Partial<UnicornActivityEntry>
  ) => {
    if (!draft) return;
    const current = normalizeActivities(draft.activities);
    const nextActivities = current.map((entry) =>
      entry.id === actId ? { ...entry, ...patch } : entry
    );
    applyDraftChange(
      applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      })
    );
  };

  const handleAddCustomActivity = () => {
    if (!draft) return;
    const current = normalizeActivities(draft.activities);
    if (current.length >= MAX_TOTAL_ACTIVITIES) {
      setFeedback(
        `Đã đạt tối đa ${MAX_TOTAL_ACTIVITIES} hoạt động cho một thành viên.`,
        'warn'
      );
      return;
    }
    const created = createCustomActivityEntry('', 5_000);
    const nextActivities = [...current, created];
    applyDraftChange(
      applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      })
    );
  };

  const handleRemoveCustomActivity = (actId: string) => {
    if (!draft) return;
    const current = normalizeActivities(draft.activities);
    const nextActivities = current.filter((entry) => entry.id !== actId);
    setPointInputDrafts((prev) => {
      const copy = { ...prev };
      delete copy[actId];
      return copy;
    });
    applyDraftChange(
      applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      })
    );
  };

  const suggestedCustomTitles = useMemo(() => {
    const titles = new Set<string>();
    const collect = (acts?: UnicornActivityEntry[]) => {
      if (!Array.isArray(acts)) return;
      for (const act of acts) {
        if (act && isCustomActivityId(act.id) && act.title?.trim()) {
          titles.add(act.title.trim());
        }
      }
    };
    for (const m of members) collect(m.activities);
    if (draft) collect(draft.activities);
    return Array.from(titles).slice(0, 8);
  }, [members, draft]);

  const handleUploadActivityImage = async (
    actId: UnicornActivityId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingActivityId(actId);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 200, 0.78);
      if (compressed.length > 140_000) {
        setFeedback('Ảnh hoạt động quá lớn, vui lòng chọn ảnh khác nhẹ hơn.', 'warn');
        return;
      }
      const current = normalizeActivities(draft.activities);
      const nextActivities = current.map((entry) =>
        entry.id === actId ? { ...entry, imageUrl: compressed } : entry
      );
      const updated = applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      });
      setDraft(updated);
      const next = members.map((m) => (m.id === updated.id ? updated : m));
      const res = await onUpsertMember(updated, next);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      if (res.cloudSaved) {
        setFeedback(
          res.message || 'Đã lưu ảnh hoạt động và đồng bộ lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
      } else if (res.localSaved) {
        setFeedback(
          res.message || 'Đã cập nhật ảnh hoạt động cho Slide 4.',
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      } else {
        setFeedback('Ảnh đã nén nhưng vượt giới hạn lưu trữ trình duyệt.', 'warn');
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh hoạt động.',
        'warn'
      );
    } finally {
      setUploadingActivityId(null);
      const inputEl = activityFileInputRefs.current[actId];
      if (inputEl) inputEl.value = '';
    }
  };

  const handleRemoveActivityImage = (actId: UnicornActivityId) => {
    if (!draft) return;
    const current = normalizeActivities(draft.activities);
    const nextActivities = current.map((entry) => {
      if (entry.id !== actId) return entry;
      const { imageUrl: _removed, ...rest } = entry;
      return rest;
    });
    applyDraftChange(
      applyActivitySyncToMember({
        ...draft,
        activities: nextActivities,
      })
    );
  };

  const handleCopyShareLink = () => {
    if (!draft) return;
    const url = `${window.location.origin}/?member=${encodeURIComponent(draft.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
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
    const safePoints = clampActivityPoints(newEventPoints);
    const created: EventCatalogEntry = {
      key,
      isCustom: true,
      title: cleanTitle,
      description: 'Sự kiện thêm ngoài 8 hoạt động cố định',
      rolePlaceholder: 'Trưởng ban, Hậu cần, Media, Thành viên tham gia...',
      defaultRole: 'Thành viên tham gia',
      defaultPoints: safePoints,
      palette: getCustomActivityPalette(key),
      normalizedTitle: norm,
    };
    setExtraCustomEvents((prev) => [...prev, created]);
    selectEvent(created);
    setShowNewEventForm(false);
    setNewEventTitle('');
    setNewEventPoints(6500);
    setFeedback(
      `Đã tạo sự kiện "${cleanTitle}". Hãy chọn thành viên tham gia và bấm Lưu sự kiện.`
    );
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

  const handleAddSelectedToEvent = (targetIds: string[]) => {
    if (!selectedEvent || targetIds.length === 0) return;
    const defaultRole = eventDefaultRoleDraft.trim();
    const defaultPts = clampActivityPoints(eventDefaultPointsDraft);

    setEventPendingMap((prev) => {
      const next = { ...prev };
      for (const mId of targetIds) {
        const m = members.find((item) => item.id === mId);
        if (!m) continue;
        const base = getBaseEventEntry(m, selectedEvent);
        const existingState = prev[mId];
        next[mId] = {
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
      return next;
    });

    setEventSelectedToAdd((prev) => prev.filter((id) => !targetIds.includes(id)));
  };

  const handleApplyDefaultPointsToAllParticipants = () => {
    if (!selectedEvent) return;
    const pts = clampActivityPoints(eventDefaultPointsDraft);
    const roleFill = eventDefaultRoleDraft.trim();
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
        if (!curr.participated) continue;
        next[m.id] = {
          ...curr,
          points: pts,
          role: curr.role.trim() ? curr.role : roleFill,
        };
      }
      return next;
    });
    setFeedback(
      `Đã đặt ${formatScoreNumber(pts)}đ cho các thành viên trong danh sách (bấm Lưu sự kiện để đồng bộ).`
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

  const buildNextMembersForEventSave = (): {
    nextList: MemberProfile[];
    changedIds: string[];
    participantCount: number;
    renamedTitle?: string;
  } | null => {
    if (!selectedEvent) return null;
    const targetTitle = selectedEvent.isCustom
      ? eventCustomTitleDraft.trim().slice(0, 160) || selectedEvent.title
      : selectedEvent.title;
    const isRenamingCustom =
      selectedEvent.isCustom && targetTitle !== selectedEvent.title;

    const changedIds: string[] = [];
    let participantCount = 0;

    const nextList = members.map((m) => {
      const pending = eventPendingMap[m.id];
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

  const handleSaveEventChanges = async (): Promise<MemberProfile[] | null> => {
    if (!selectedEvent) return null;
    const built = buildNextMembersForEventSave();
    if (!built) return null;

    if (built.changedIds.length === 0) {
      setFeedback(`Sự kiện "${selectedEvent.title}" hiện chưa có thay đổi nào cần lưu.`);
      return built.nextList;
    }

    setCloudBusy(true);
    try {
      const res = await onBatchUpdateMembers(built.nextList, built.changedIds);

      if (draft && built.changedIds.includes(draft.id)) {
        const updatedCurrentDraft = built.nextList.find((m) => m.id === draft.id);
        if (updatedCurrentDraft) {
          setDraft(JSON.parse(JSON.stringify(updatedCurrentDraft)) as MemberProfile);
          lastCloudMemberJsonRef.current = JSON.stringify(updatedCurrentDraft);
          setIsDirty(false);
        }
      }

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
      if (res.cloudSaved) {
        setFeedback(
          res.message ||
            `Đã lưu sự kiện "${built.renamedTitle || selectedEvent.title}" (${built.participantCount} thành viên tham gia) và đồng bộ Firestore.`,
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message ||
            `Đã lưu sự kiện "${built.renamedTitle || selectedEvent.title}" cho ${built.changedIds.length} thành viên.`,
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
                ? `ADMIN · ${alumni.length} CỰU THÀNH VIÊN`
                : `ADMIN · ${members.length}/${MAX_MEMBERS} THÀNH VIÊN`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(activeTab === 'members' || activeTab === 'events') && (
              <button
                type="button"
                onClick={handleAutoScoreAndRank}
                disabled={cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#FDE68A] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FEF08A] disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Tính điểm &amp; Xếp hạng tự động</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetAll}
              disabled={cloudBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {activeTab === 'alumni' ? 'Khôi phục 6 mẫu' : 'Khôi phục mẫu'}
              </span>
            </button>

            {activeTab === 'alumni' ? (
              <button
                type="button"
                onClick={handleAddAlumni}
                disabled={alumni.length >= MAX_ALUMNI || cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm cựu thành viên</span>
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
            ) : (
              <button
                type="button"
                onClick={handleAddMember}
                disabled={members.length >= MAX_MEMBERS || cloudBusy}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm thành viên</span>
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
        {/* Left: Roster List with Members / Events / Alumni Tab Switcher */}
        <aside className="flex flex-col rounded-2xl border border-white/12 bg-black/45 p-4 lg:max-h-[calc(100dvh-130px)]">
          {/* Segmented 3-Tab Switcher */}
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-white/12 bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('members');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-1.5 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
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
                setActiveTab('events');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-1.5 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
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
                setActiveTab('alumni');
                setStatusMsg('');
              }}
              className={`h-9 rounded-lg px-1.5 text-[11.5px] font-extrabold transition-colors cursor-pointer truncate ${
                activeTab === 'alumni'
                  ? 'bg-[#D9F99D] text-[#141414] shadow-sm'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              }`}
            >
              Cựu TV ({alumni.length})
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={
                activeTab === 'alumni'
                  ? alumniSearch
                  : activeTab === 'events'
                    ? eventSearch
                    : search
              }
              onChange={(e) =>
                activeTab === 'alumni'
                  ? setAlumniSearch(e.target.value)
                  : activeTab === 'events'
                    ? setEventSearch(e.target.value)
                    : setSearch(e.target.value)
              }
              placeholder={
                activeTab === 'alumni'
                  ? 'Lọc cựu thành viên hoặc danh hiệu...'
                  : activeTab === 'events'
                    ? 'Tìm sự kiện (VD: Tiếng Anh, FU20...)'
                    : 'Lọc theo tên hoặc #hạng...'
              }
              className="h-10 w-full rounded-lg border border-white/12 bg-white/6 pl-9 pr-3 text-[13px] text-white placeholder:text-white/45 focus:border-[#FCA5A5] focus:outline-none"
            />
          </div>

          {activeTab === 'events' && showNewEventForm && (
            <form
              onSubmit={handleCreateCustomEvent}
              className="mb-3 space-y-2 rounded-xl border border-[#67E8F9]/35 bg-[#67E8F9]/8 p-3"
            >
              <div className="text-[11.5px] font-extrabold text-[#67E8F9]">
                Tạo sự kiện mới
              </div>
              <input
                type="text"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                placeholder="VD: Workshop Media, Teambuilding..."
                autoFocus
                className="h-9 w-full rounded-lg border border-white/15 bg-black/50 px-2.5 text-[12.5px] font-semibold text-white placeholder:text-white/40 focus:border-[#67E8F9] focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={newEventPoints}
                  onChange={(e) => setNewEventPoints(clampActivityPoints(e.target.value))}
                  aria-label="Điểm mặc định sự kiện mới"
                  className="h-8 w-24 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[12px] font-bold text-[#D9F99D] focus:border-[#67E8F9] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-8 flex-1 rounded-lg bg-[#67E8F9] text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
                >
                  Tạo &amp; Chọn TV
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewEventForm(false)}
                  className="h-8 rounded-lg border border-white/15 px-2 text-[11.5px] font-semibold text-white/70 hover:bg-white/10 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {activeTab === 'members' &&
            members.some(
              (m) => getMemberMinutes(m) !== DEFAULT_MEMBER_MINUTES
            ) && (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={handleApplyDefaultMinutesAll}
                className="mb-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#A5B4FC]/35 bg-[#A5B4FC]/12 px-3 text-[11.5px] font-bold text-[#C7D2FE] transition-colors hover:bg-[#A5B4FC]/20 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>
                  Đặt tất cả ~ {formatMemberNumber(DEFAULT_MEMBER_MINUTES)} phút
                </span>
              </button>
            )}

          {activeTab === 'members' ? (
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
                        ? 'bg-[#FCA5A5]/18 border border-[#FCA5A5]/45'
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
                        {m.rank > 0
                          ? `#${m.rank}/50 · ~ ${formatMemberNumber(getMemberMinutes(m))} phút`
                          : `Chưa xếp hạng · ~ ${formatMemberNumber(getMemberMinutes(m))} phút`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : activeTab === 'events' ? (
            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
              {filteredEventList.map((ev, idx) => {
                const active = ev.key === selectedEvent?.key;
                const count = countParticipantsForEvent(ev);
                const [c1, c2] = ev.palette;
                return (
                  <button
                    key={ev.key}
                    type="button"
                    onClick={() => selectEvent(ev)}
                    className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#67E8F9]/16 border border-[#67E8F9]/50'
                        : 'border border-transparent hover:bg-white/6'
                    }`}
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
                        <span className="text-white/40">·</span>
                        <span className="text-white/60 tabular-nums">
                          +{formatScoreNumber(ev.defaultPoints)}đ
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 max-h-[320px] lg:max-h-none">
              {filteredAlumniList.map((a) => {
                const active = a.id === selectedAlumniId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => selectAlumni(a)}
                    className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D9F99D]/16 border border-[#D9F99D]/45'
                        : 'border border-transparent hover:bg-white/6'
                    }`}
                  >
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-1 ring-white/20">
                      <MemberPortrait member={a} className="h-full w-full" roundedClass="rounded-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-bold text-white">
                        {getAlumniDisplayName(a)}
                      </div>
                      <div className="truncate text-[11.5px] text-white/60">
                        {a.cardTitle} · {formatAlumniNumber(a.daysTogether)} ngày · {a.customPhotos.length} ảnh
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Member or Alumni Editor */}
        {activeTab === 'members' && draft ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                  {draft.name}
                </h2>
                <p className="text-[12.5px] text-white/65">
                  ID: {draft.id} ·{' '}
                  {draft.rank > 0 ? `Hạng #${draft.rank}/50` : 'Chưa xếp hạng'}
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
                  <span>{cloudBusy ? 'Đang lưu...' : 'Lưu'}</span>
                </button>
              </div>
            </div>

            {hasRemoteUpdate && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#67E8F9]/40 bg-[#67E8F9]/12 px-4 py-2.5 text-[12.5px] font-semibold text-[#A5F3FC]">
                <span>
                  Thành viên này vừa có cập nhật mới từ máy Admin khác trên Firestore.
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

            {/* Portrait Upload + Auto-Compression */}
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
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[0.9fr_1.45fr_0.85fr]">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span className="block text-[11.5px] font-bold text-white/70">
                      Hạng (1–50)
                    </span>
                    {draft.rank > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          applyDraftChange({
                            ...draft,
                            rank: 0,
                            topPercent: UNRANKED_TOP_PERCENT,
                          })
                        }
                        className="text-[10.5px] font-bold text-[#FCA5A5] hover:text-white cursor-pointer"
                      >
                        Bỏ hạng
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={draft.rank > 0 ? String(draft.rank) : ''}
                    placeholder="Chưa xếp"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (raw === '') {
                        applyDraftChange({
                          ...draft,
                          rank: 0,
                          topPercent: UNRANKED_TOP_PERCENT,
                        });
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed)) {
                        const nextRank = Math.min(
                          50,
                          Math.max(1, Math.round(parsed))
                        );
                        applyDraftChange({
                          ...draft,
                          rank: nextRank,
                          topPercent:
                            draft.topPercent === UNRANKED_TOP_PERCENT
                              ? '1,0%'
                              : draft.topPercent,
                        });
                      }
                    }}
                    className="h-10 w-full rounded-lg border border-white/12 bg-white/6 px-3 text-[13.5px] font-semibold text-white placeholder:font-normal placeholder:text-white/40 focus:border-[#FCA5A5] focus:outline-none"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span className="block truncate text-[11.5px] font-bold text-white/70">
                      Phút (~ {formatMemberNumber(getMemberMinutes(draft))} phút)
                    </span>
                    {getMemberMinutes(draft) !== DEFAULT_MEMBER_MINUTES && (
                      <button
                        type="button"
                        onClick={() =>
                          applyDraftChange({
                            ...draft,
                            minutesTogether: DEFAULT_MEMBER_MINUTES,
                            daysTogether: DEFAULT_MEMBER_DAYS,
                          })
                        }
                        className="shrink-0 text-[10.5px] font-bold text-[#A5B4FC] hover:text-white cursor-pointer"
                      >
                        Mặc định
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={52704000}
                    value={
                      getMemberMinutes(draft) > 0
                        ? String(getMemberMinutes(draft))
                        : ''
                    }
                    placeholder="237600"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const nextMinutes =
                        raw === ''
                          ? 0
                          : Math.min(
                              52_704_000,
                              Math.max(0, Math.round(Number(raw) || 0))
                            );
                      applyDraftChange({
                        ...draft,
                        minutesTogether: nextMinutes,
                        daysTogether: Math.min(
                          3660,
                          Math.max(0, Math.round(nextMinutes / 1440))
                        ),
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-white/12 bg-white/6 px-3 text-[13.5px] font-semibold text-white placeholder:font-normal placeholder:text-white/40 focus:border-[#FCA5A5] focus:outline-none"
                  />
                </div>
                <FieldInput
                  label="Top %"
                  value={draft.topPercent}
                  onChange={(v) => applyDraftChange({ ...draft, topPercent: v })}
                />
              </div>
              <FieldInput
                label="Tiêu đề mở đầu (Slide 1)"
                value={draft.introHeadline}
                onChange={(v) => applyDraftChange({ ...draft, introHeadline: v })}
              />
              <FieldInput
                label="Điểm tổng kết (Slide 5)"
                value={draft.rankScore}
                onChange={(v) => applyDraftChange({ ...draft, rankScore: v })}
              />
            </div>

            {/* Personality Card */}
            <div className="space-y-3 border-t border-white/10 pt-5">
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

              {/* 3 Back-of-Card Unicorn Traits */}
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[12.5px] font-extrabold text-white">
                      3 thanh chỉ số mặt sau thẻ (1–100)
                    </div>
                    <p className="text-[11px] text-white/55">
                      Tùy chỉnh tên chỉ số và điểm số riêng cho từng thành viên Unicorn.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const current = draft.personality.backTraits || [];
                      const resetLabels = DEFAULT_BACK_TRAITS.map((def, i) => ({
                        label: def.label,
                        score: current[i]?.score ?? def.score,
                      }));
                      applyDraftChange({
                        ...draft,
                        personality: {
                          ...draft.personality,
                          backTraits: resetLabels,
                        },
                      });
                    }}
                    className="inline-flex h-7 items-center rounded-lg border border-white/15 px-2.5 text-[11px] font-bold text-[#A5B4FC] hover:bg-white/10 cursor-pointer"
                  >
                    Đặt nhãn Unicorn mẫu
                  </button>
                </div>

                <div className="space-y-2">
                  {DEFAULT_BACK_TRAITS.map((defTrait, idx) => {
                    const existing = draft.personality.backTraits?.[idx];
                    const labelVal = existing?.label ?? defTrait.label;
                    const scoreVal = existing?.score ?? defTrait.score;

                    const updateTrait = (nextLabel: string, nextScore: number) => {
                      const base = [0, 1, 2].map((i) => ({
                        label:
                          draft.personality.backTraits?.[i]?.label ??
                          DEFAULT_BACK_TRAITS[i].label,
                        score:
                          draft.personality.backTraits?.[i]?.score ??
                          DEFAULT_BACK_TRAITS[i].score,
                      }));
                      base[idx] = {
                        label: nextLabel,
                        score: nextScore,
                      };
                      applyDraftChange({
                        ...draft,
                        personality: {
                          ...draft.personality,
                          backTraits: base,
                        },
                      });
                    };

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-[24px_1fr_112px] sm:items-center"
                      >
                        <span className="text-[12px] font-extrabold tabular-nums text-[#A5B4FC]">
                          #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={labelVal}
                          onChange={(e) => updateTrait(e.target.value, scoreVal)}
                          placeholder={defTrait.label}
                          aria-label={`Tên chỉ số ${idx + 1}`}
                          className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] font-semibold text-white focus:border-[#A5B4FC] focus:outline-none"
                        />
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={scoreVal === 0 ? '' : scoreVal}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                updateTrait(labelVal, 0);
                                return;
                              }
                              const parsed = Number(raw);
                              if (Number.isFinite(parsed)) {
                                updateTrait(
                                  labelVal,
                                  Math.min(100, Math.max(0, Math.round(parsed)))
                                );
                              }
                            }}
                            onBlur={() => {
                              if (scoreVal < 1) {
                                updateTrait(labelVal, 1);
                              }
                            }}
                            aria-label={`Điểm chỉ số ${idx + 1} (1-100)`}
                            className="h-9 w-full rounded-lg border border-white/12 bg-black/40 pr-11 pl-3 text-[13px] font-extrabold tabular-nums text-[#FDE68A] focus:border-[#A5B4FC] focus:outline-none"
                          />
                          <span className="pointer-events-none absolute right-2.5 text-[11px] font-bold text-white/45">
                            /100
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Nhật ký Dự án & Hoạt động 2026 */}
            {(() => {
              const normalizedActs = normalizeActivities(draft.activities);
              const actById = new Map(normalizedActs.map((a) => [a.id, a]));
              const customActs = normalizedActs.filter((a) => isCustomActivityId(a.id));
              const calcPreview = calculateFromActivities(normalizedActs, draft);

              return (
                <div className="space-y-4 border-t border-white/10 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[14.5px] font-extrabold text-[#D9F99D]">
                        Nhật ký Dự án &amp; Hoạt động 2026
                      </h3>
                      <p className="mt-0.5 text-[11.5px] text-white/60">
                        Giữ nguyên 8 hoạt động cố định và bấm <strong className="text-white/85">+ Thêm hoạt động</strong> để bổ sung các sự kiện khác. Tổng điểm Slide 5 = {formatScoreNumber(UNICORN_BASE_SCORE)}đ (nền đồng hành) + Tổng điểm các hoạt động đã bật.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11.5px] font-bold text-white/85 tabular-nums">
                        Tham gia: {calcPreview.participatedCount}/{normalizedActs.length}
                      </span>
                      <span className="rounded-lg border border-[#D9F99D]/35 bg-[#D9F99D]/12 px-2.5 py-1 text-[11.5px] font-extrabold text-[#D9F99D] tabular-nums">
                        Điểm dự kiến: {calcPreview.formattedScore}
                      </span>
                      <button
                        type="button"
                        onClick={handleAddCustomActivity}
                        disabled={normalizedActs.length >= MAX_TOTAL_ACTIVITIES}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#D9F99D] px-2.5 text-[11.5px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Thêm hoạt động</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {UNICORN_ACTIVITIES.map((def, idx) => {
                      const entry = actById.get(def.id) ?? {
                        id: def.id,
                        participated: false,
                        role: '',
                        points: def.defaultPoints,
                      };
                      const points = getActivityPoints(entry);
                      const resolvedPointsValue =
                        typeof entry.points === 'number'
                          ? clampActivityPoints(entry.points)
                          : def.defaultPoints;
                      const pointsInputDisplay =
                        pointInputDrafts[def.id] !== undefined
                          ? pointInputDrafts[def.id]!
                          : String(resolvedPointsValue);
                      const isUploadingThis = uploadingActivityId === def.id;
                      const [c1, c2] = def.palette;

                      return (
                        <div
                          key={def.id}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            entry.participated
                              ? 'border-[#D9F99D]/35 bg-[#D9F99D]/[0.05]'
                              : 'border-white/10 bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[12px] font-extrabold tabular-nums text-[#D9F99D]">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="text-[13.5px] font-bold text-white">
                                  {def.title}
                                </span>
                                {def.badge && (
                                  <span className="rounded-md bg-[#FCA5A5]/18 px-2 py-0.5 text-[10.5px] font-extrabold text-[#FCA5A5]">
                                    {def.badge}
                                  </span>
                                )}
                                {entry.participated && (
                                  <span className="rounded-md bg-[#D9F99D]/18 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#D9F99D]">
                                    +{formatScoreNumber(points)}đ
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11.5px] text-white/55">
                                {def.description}
                              </p>
                            </div>

                            {/* Participated Toggle Switch */}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={entry.participated}
                              onClick={() => {
                                const nextParticipated = !entry.participated;
                                setPointInputDrafts((prev) => {
                                  const copy = { ...prev };
                                  delete copy[def.id];
                                  return copy;
                                });
                                updateActivityEntry(def.id, {
                                  participated: nextParticipated,
                                  ...(nextParticipated && typeof entry.points !== 'number'
                                    ? { points: def.defaultPoints }
                                    : {}),
                                });
                              }}
                              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-[11.5px] font-bold text-white/85 hover:bg-white/10 cursor-pointer"
                            >
                              <span>
                                {entry.participated ? 'Đã tham gia' : 'Chưa tham gia'}
                              </span>
                              <span
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                  entry.participated ? 'bg-[#D9F99D]' : 'bg-white/20'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#141414] transition-transform ${
                                    entry.participated ? 'translate-x-4.5' : 'translate-x-1'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>

                          {entry.participated && (
                            <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_230px]">
                                {/* 1. Ô nhập Vai trò / Role */}
                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-white/65">
                                    Vai trò / Role
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.role}
                                    onChange={(e) =>
                                      updateActivityEntry(def.id, {
                                        role: e.target.value,
                                      })
                                    }
                                    placeholder={`VD: ${def.rolePlaceholder}`}
                                    aria-label={`Vai trò trong ${def.title}`}
                                    className="h-9 w-full rounded-lg border border-white/12 bg-black/45 px-3 text-[12.5px] font-medium text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                                  />
                                </div>

                                {/* 2. Ô nhập Điểm sự kiện (số nguyên) + 3 nút gợi ý điền nhanh */}
                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-white/65">
                                    Điểm sự kiện (số nguyên)
                                  </label>
                                  <div className="relative flex items-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      step={1}
                                      inputMode="numeric"
                                      value={pointsInputDisplay}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (raw === '') {
                                          setPointInputDrafts((prev) => ({
                                            ...prev,
                                            [def.id]: '',
                                          }));
                                          updateActivityEntry(def.id, { points: 0 });
                                          return;
                                        }
                                        const parsed = Number(raw);
                                        if (Number.isFinite(parsed)) {
                                          const clamped = clampActivityPoints(parsed);
                                          setPointInputDrafts((prev) => ({
                                            ...prev,
                                            [def.id]: String(clamped),
                                          }));
                                          updateActivityEntry(def.id, { points: clamped });
                                        }
                                      }}
                                      onBlur={() => {
                                        setPointInputDrafts((prev) => {
                                          const copy = { ...prev };
                                          delete copy[def.id];
                                          return copy;
                                        });
                                      }}
                                      placeholder="Nhập số điểm..."
                                      aria-label={`Điểm sự kiện cho ${def.title}`}
                                      className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pr-8 pl-3 text-[13px] font-extrabold tabular-nums text-[#D9F99D] placeholder:font-normal placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                                    />
                                    <span className="pointer-events-none absolute right-2.5 text-[11px] font-bold text-white/45">
                                      đ
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    {ACTIVITY_POINT_PRESETS.map((preset) => {
                                      const activePreset = resolvedPointsValue === preset;
                                      return (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => {
                                            setPointInputDrafts((prev) => {
                                              const copy = { ...prev };
                                              delete copy[def.id];
                                              return copy;
                                            });
                                            updateActivityEntry(def.id, {
                                              points: preset,
                                            });
                                          }}
                                          className={`h-6 rounded-md px-2 text-[10.5px] font-extrabold tabular-nums transition-colors cursor-pointer ${
                                            activePreset
                                              ? 'bg-[#D9F99D] text-[#141414]'
                                              : 'border border-white/12 bg-white/6 text-white/75 hover:bg-white/14 hover:text-white'
                                          }`}
                                        >
                                          +{formatScoreNumber(preset)}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>

                              {/* Optional thumbnail image for Slide 4 */}
                              <div className="flex flex-wrap items-center gap-2.5">
                                <div
                                  className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md ring-1 ring-white/20"
                                  style={{
                                    background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
                                  }}
                                >
                                  {entry.imageUrl ? (
                                    <img
                                      src={entry.imageUrl}
                                      alt={def.slideTitle}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-[9.5px] font-extrabold text-white">
                                      {idx + 1}
                                    </span>
                                  )}
                                </div>

                                <input
                                  ref={(el) => {
                                    activityFileInputRefs.current[def.id] = el;
                                  }}
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) =>
                                    void handleUploadActivityImage(def.id, e)
                                  }
                                  className="hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    activityFileInputRefs.current[def.id]?.click()
                                  }
                                  disabled={isUploadingThis || cloudBusy}
                                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-2.5 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
                                >
                                  <ImagePlus className="h-3 w-3 text-[#D9F99D]" />
                                  <span>
                                    {isUploadingThis
                                      ? 'Đang nén...'
                                      : entry.imageUrl
                                        ? 'Đổi ảnh Slide 4'
                                        : 'Thêm ảnh Slide 4'}
                                  </span>
                                </button>

                                {entry.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveActivityImage(def.id)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-white/12 px-2 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                    <span>Xóa ảnh</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Custom added activities (09+) */}
                    {customActs.map((entry, cIdx) => {
                      const displayIndex = UNICORN_ACTIVITIES.length + cIdx + 1;
                      const points = getActivityPoints(entry);
                      const resolvedPointsValue =
                        typeof entry.points === 'number'
                          ? clampActivityPoints(entry.points)
                          : 5_000;
                      const pointsInputDisplay =
                        pointInputDrafts[entry.id] !== undefined
                          ? pointInputDrafts[entry.id]!
                          : String(resolvedPointsValue);
                      const isUploadingThis = uploadingActivityId === entry.id;
                      const [c1, c2] = getCustomActivityPalette(entry.id);

                      return (
                        <div
                          key={entry.id}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            entry.participated
                              ? 'border-[#67E8F9]/40 bg-[#67E8F9]/[0.05]'
                              : 'border-white/12 bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[12px] font-extrabold tabular-nums text-[#67E8F9]">
                                  {String(displayIndex).padStart(2, '0')}
                                </span>
                                <span className="rounded-md bg-[#67E8F9]/18 px-2 py-0.5 text-[10.5px] font-extrabold text-[#67E8F9]">
                                  Hoạt động thêm
                                </span>
                                {entry.participated && (
                                  <span className="rounded-md bg-[#D9F99D]/18 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#D9F99D]">
                                    +{formatScoreNumber(points)}đ
                                  </span>
                                )}
                              </div>

                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-white/65">
                                  Tên hoạt động / Sự kiện
                                </label>
                                <input
                                  type="text"
                                  value={entry.title || ''}
                                  onChange={(e) =>
                                    updateActivityEntry(entry.id, {
                                      title: e.target.value,
                                    })
                                  }
                                  placeholder="VD: Teambuilding Unicorn, Workshop Media, Chào Tân Sinh Viên..."
                                  aria-label={`Tên hoạt động thêm #${displayIndex}`}
                                  className="h-9 w-full rounded-lg border border-white/15 bg-black/45 px-3 text-[13px] font-bold text-white placeholder:font-normal placeholder:text-white/40 focus:border-[#67E8F9] focus:outline-none"
                                />
                                {!entry.title?.trim() && suggestedCustomTitles.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10.5px] font-semibold text-white/45">
                                      Đã tạo trước đó:
                                    </span>
                                    {suggestedCustomTitles.map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() =>
                                          updateActivityEntry(entry.id, { title: t })
                                        }
                                        className="rounded-md border border-white/12 bg-white/6 px-2 py-0.5 text-[10.5px] font-semibold text-white/80 hover:bg-white/14 hover:text-white cursor-pointer"
                                      >
                                        + {t}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={entry.participated}
                                onClick={() => {
                                  const nextParticipated = !entry.participated;
                                  setPointInputDrafts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[entry.id];
                                    return copy;
                                  });
                                  updateActivityEntry(entry.id, {
                                    participated: nextParticipated,
                                    ...(nextParticipated && typeof entry.points !== 'number'
                                      ? { points: 5_000 }
                                      : {}),
                                  });
                                }}
                                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-[11.5px] font-bold text-white/85 hover:bg-white/10 cursor-pointer"
                              >
                                <span>
                                  {entry.participated ? 'Đã tham gia' : 'Chưa tham gia'}
                                </span>
                                <span
                                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                    entry.participated ? 'bg-[#D9F99D]' : 'bg-white/20'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#141414] transition-transform ${
                                      entry.participated ? 'translate-x-4.5' : 'translate-x-1'
                                    }`}
                                  />
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRemoveCustomActivity(entry.id)}
                                title="Xóa hoạt động này"
                                aria-label={`Xóa hoạt động ${entry.title || displayIndex}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 text-[#F87171] hover:bg-[#F87171]/22 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {entry.participated && (
                            <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_230px]">
                                {/* 1. Ô nhập Vai trò / Role */}
                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-white/65">
                                    Vai trò / Role
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.role}
                                    onChange={(e) =>
                                      updateActivityEntry(entry.id, {
                                        role: e.target.value,
                                      })
                                    }
                                    placeholder="VD: Trưởng ban, Hậu cần, Media, Dancer..."
                                    aria-label={`Vai trò trong ${entry.title || 'hoạt động thêm'}`}
                                    className="h-9 w-full rounded-lg border border-white/12 bg-black/45 px-3 text-[12.5px] font-medium text-white placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                                  />
                                </div>

                                {/* 2. Ô nhập Điểm sự kiện (số nguyên) + 3 nút gợi ý điền nhanh */}
                                <div>
                                  <label className="mb-1 block text-[11px] font-bold text-white/65">
                                    Điểm sự kiện (số nguyên)
                                  </label>
                                  <div className="relative flex items-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      step={1}
                                      inputMode="numeric"
                                      value={pointsInputDisplay}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (raw === '') {
                                          setPointInputDrafts((prev) => ({
                                            ...prev,
                                            [entry.id]: '',
                                          }));
                                          updateActivityEntry(entry.id, { points: 0 });
                                          return;
                                        }
                                        const parsed = Number(raw);
                                        if (Number.isFinite(parsed)) {
                                          const clamped = clampActivityPoints(parsed);
                                          setPointInputDrafts((prev) => ({
                                            ...prev,
                                            [entry.id]: String(clamped),
                                          }));
                                          updateActivityEntry(entry.id, { points: clamped });
                                        }
                                      }}
                                      onBlur={() => {
                                        setPointInputDrafts((prev) => {
                                          const copy = { ...prev };
                                          delete copy[entry.id];
                                          return copy;
                                        });
                                      }}
                                      placeholder="Nhập số điểm..."
                                      aria-label={`Điểm sự kiện cho ${entry.title || 'hoạt động thêm'}`}
                                      className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pr-8 pl-3 text-[13px] font-extrabold tabular-nums text-[#D9F99D] placeholder:font-normal placeholder:text-white/40 focus:border-[#D9F99D] focus:outline-none"
                                    />
                                    <span className="pointer-events-none absolute right-2.5 text-[11px] font-bold text-white/45">
                                      đ
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    {ACTIVITY_POINT_PRESETS.map((preset) => {
                                      const activePreset = resolvedPointsValue === preset;
                                      return (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => {
                                            setPointInputDrafts((prev) => {
                                              const copy = { ...prev };
                                              delete copy[entry.id];
                                              return copy;
                                            });
                                            updateActivityEntry(entry.id, {
                                              points: preset,
                                            });
                                          }}
                                          className={`h-6 rounded-md px-2 text-[10.5px] font-extrabold tabular-nums transition-colors cursor-pointer ${
                                            activePreset
                                              ? 'bg-[#D9F99D] text-[#141414]'
                                              : 'border border-white/12 bg-white/6 text-white/75 hover:bg-white/14 hover:text-white'
                                          }`}
                                        >
                                          +{formatScoreNumber(preset)}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>

                              {/* Optional thumbnail image for Slide 4 */}
                              <div className="flex flex-wrap items-center gap-2.5">
                                <div
                                  className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md ring-1 ring-white/20"
                                  style={{
                                    background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
                                  }}
                                >
                                  {entry.imageUrl ? (
                                    <img
                                      src={entry.imageUrl}
                                      alt={entry.title || 'Hoạt động thêm'}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-[9.5px] font-extrabold text-white">
                                      {displayIndex}
                                    </span>
                                  )}
                                </div>

                                <input
                                  ref={(el) => {
                                    activityFileInputRefs.current[entry.id] = el;
                                  }}
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) =>
                                    void handleUploadActivityImage(entry.id, e)
                                  }
                                  className="hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    activityFileInputRefs.current[entry.id]?.click()
                                  }
                                  disabled={isUploadingThis || cloudBusy}
                                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-2.5 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
                                >
                                  <ImagePlus className="h-3 w-3 text-[#D9F99D]" />
                                  <span>
                                    {isUploadingThis
                                      ? 'Đang nén...'
                                      : entry.imageUrl
                                        ? 'Đổi ảnh Slide 4'
                                        : 'Thêm ảnh Slide 4'}
                                  </span>
                                </button>

                                {entry.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveActivityImage(entry.id)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-white/12 px-2 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                    <span>Xóa ảnh</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Add Custom Activity CTA Button */}
                    <button
                      type="button"
                      onClick={handleAddCustomActivity}
                      disabled={normalizedActs.length >= MAX_TOTAL_ACTIVITIES}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9F99D]/45 bg-[#D9F99D]/[0.04] px-4 py-3 text-[13px] font-extrabold text-[#D9F99D] transition-colors hover:border-[#D9F99D] hover:bg-[#D9F99D]/12 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        Thêm hoạt động mới ({customActs.length} đã thêm · tối đa {MAX_TOTAL_ACTIVITIES} hoạt động)
                      </span>
                    </button>
                  </div>

                  {/* Auto-synced Slide 4 Preview (all participated events) */}
                  {(() => {
                    const previewProjects = getAllParticipatedProjects(draft);
                    return (
                      <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-extrabold text-white/85">
                            Xem trước Slide 4 ({previewProjects.length} sự kiện hiển thị đầy đủ trên Wrapped)
                          </span>
                          <span className="text-[11px] text-white/50">
                            Hiện đủ mọi sự kiện đã tham gia
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {previewProjects.map((proj, i) => (
                            <div
                              key={proj.id || i}
                              className="flex items-center gap-2.5 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2"
                            >
                              <div
                                className="h-8 w-8 shrink-0 overflow-hidden rounded-md"
                                style={{
                                  background: `linear-gradient(135deg, ${proj.palette[0]} 0%, ${proj.palette[1]} 100%)`,
                                }}
                              >
                                {proj.imageUrl ? (
                                  <img
                                    src={proj.imageUrl}
                                    alt={proj.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center text-[10px] font-extrabold text-white">
                                    #{i + 1}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[12px] font-bold text-white">
                                  {proj.name}
                                </div>
                                <div className="truncate text-[11px] text-white/60">
                                  {proj.role} · {proj.impact}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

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
        ) : activeTab === 'events' && selectedEvent ? (
          (() => {
            const participantsWithState = members
              .map((m) => ({
                member: m,
                state: getEffectiveMemberEventState(m, selectedEvent),
              }))
              .filter((item) => item.state.participated)
              .sort((a, b) => a.member.name.localeCompare(b.member.name, 'vi'));

            const nonParticipants = members
              .filter((m) => !getEffectiveMemberEventState(m, selectedEvent).participated)
              .sort((a, b) => a.name.localeCompare(b.name, 'vi'));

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

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px]">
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

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-white/65">
                        Điểm sự kiện mặc định
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          step={1}
                          value={eventDefaultPointsDraft}
                          onChange={(e) =>
                            setEventDefaultPointsDraft(clampActivityPoints(e.target.value))
                          }
                          className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pr-8 pl-3 text-[13px] font-extrabold tabular-nums text-[#D9F99D] focus:border-[#67E8F9] focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[11px] font-bold text-white/45">
                          đ
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ACTIVITY_POINT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setEventDefaultPointsDraft(preset)}
                          className={`h-7 rounded-md px-2.5 text-[11px] font-extrabold tabular-nums transition-colors cursor-pointer ${
                            eventDefaultPointsDraft === preset
                              ? 'bg-[#D9F99D] text-[#141414]'
                              : 'border border-white/12 bg-white/6 text-white/75 hover:bg-white/14'
                          }`}
                        >
                          +{formatScoreNumber(preset)}đ
                        </button>
                      ))}
                      {participantsWithState.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApplyDefaultPointsToAllParticipants}
                          className="h-7 rounded-md border border-[#67E8F9]/35 bg-[#67E8F9]/10 px-2.5 text-[11px] font-bold text-[#67E8F9] hover:bg-[#67E8F9]/20 cursor-pointer"
                        >
                          Áp dụng {formatScoreNumber(eventDefaultPointsDraft)}đ cho cả danh sách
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
                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-2.5 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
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

                {/* Section 1: Danh sách thành viên đã tham gia sự kiện */}
                <div className="space-y-3">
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
                        ? `Chưa có thành viên nào tham gia "${selectedEvent.title}". Hãy chọn thành viên ở khung bên dưới để thêm vào.`
                        : 'Không tìm thấy thành viên phù hợp với từ khóa lọc.'}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {filteredParticipants.map(({ member: m, state }) => {
                        const isModified = Boolean(eventPendingMap[m.id]);
                        return (
                          <div
                            key={m.id}
                            className={`grid grid-cols-1 gap-2.5 rounded-xl border p-3 sm:grid-cols-[minmax(180px,1.2fr)_1fr_130px_auto] sm:items-center ${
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
                                  {m.rank > 0 ? `#${m.rank}/50` : 'Chưa xếp hạng'}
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

                            <div className="relative flex items-center">
                              <input
                                type="number"
                                min={0}
                                max={1000000}
                                value={state.points}
                                onChange={(e) =>
                                  updateMemberEventDraft(m, {
                                    points: clampActivityPoints(e.target.value),
                                  })
                                }
                                aria-label={`Điểm của ${m.name} trong ${selectedEvent.title}`}
                                className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pr-7 pl-2.5 text-[12.5px] font-extrabold tabular-nums text-[#D9F99D] focus:border-[#D9F99D] focus:outline-none"
                              />
                              <span className="pointer-events-none absolute right-2 text-[11px] font-bold text-white/45">
                                đ
                              </span>
                            </div>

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

                {/* Section 2: Thêm thành viên vào sự kiện */}
                <div className="space-y-3 border-t border-white/10 pt-5">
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
                          onClick={() => handleAddSelectedToEvent(eventSelectedToAdd)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Thêm {eventSelectedToAdd.length} thành viên đã chọn</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {nonParticipants.length > 0 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
                      <input
                        type="text"
                        value={eventAddSearch}
                        onChange={(e) => setEventAddSearch(e.target.value)}
                        placeholder="Tìm tên hoặc MSSV để thêm vào sự kiện..."
                        className="h-9 w-full rounded-lg border border-white/12 bg-white/6 pl-9 pr-3 text-[12.5px] text-white placeholder:text-white/45 focus:border-[#67E8F9] focus:outline-none"
                      />
                    </div>
                  )}

                  {filteredNonParticipants.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center text-[12.5px] text-white/55">
                      {nonParticipants.length === 0
                        ? 'Tất cả thành viên đã có mặt trong sự kiện này!'
                        : 'Không tìm thấy thành viên chưa tham gia nào khớp từ khóa.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-[320px] overflow-y-auto pr-1">
                      {filteredNonParticipants.map((m) => {
                        const checked = eventSelectedToAdd.includes(m.id);
                        return (
                          <div
                            key={m.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                              checked
                                ? 'border-[#67E8F9]/55 bg-[#67E8F9]/12'
                                : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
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
                                  {m.mssv || (m.rank > 0 ? `#${m.rank}/50` : 'Chưa xếp hạng')}
                                </div>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => handleAddSelectedToEvent([m.id])}
                              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#67E8F9]/40 bg-[#67E8F9]/12 px-2 text-[11px] font-extrabold text-[#67E8F9] hover:bg-[#67E8F9] hover:text-[#141414] cursor-pointer"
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
              </section>
            );
          })()
        ) : activeTab === 'alumni' && alumniDraft ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                  {getAlumniDisplayName(alumniDraft)}
                </h2>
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
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full ring-2 ring-white/25">
                <MemberPortrait member={alumniDraft} className="h-full w-full" roundedClass="rounded-full" />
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
                    Mỗi cựu thành viên có bộ ảnh kỷ niệm riêng biệt (không dùng chung bộ ảnh 50 thành viên 2026). Kéo thả hoặc bấm nút bên phải để thêm nhiều ảnh cùng lúc.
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
                    Chưa có ảnh kỷ niệm riêng cho {getAlumniDisplayName(alumniDraft)}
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
                      label={`Số phút đồng hành (~ ${formatAlumniNumber(alumniDraft.minutesTogether)} phút)`}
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
}> = ({ label, value, onChange, type = 'text' }) => (
  <label className="block">
    <span className="mb-1 block text-[11.5px] font-bold text-white/70">{label}</span>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-white/12 bg-white/6 px-3 text-[13.5px] font-semibold text-white focus:border-[#FCA5A5] focus:outline-none"
    />
  </label>
);
