import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
  X,
} from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  ADMIN_PIN,
  MAX_MEMBERS,
  MemberProfile,
  UnicornActivityEntry,
  UnicornActivityId,
} from '../types';
import { MemberPortrait } from './MemberPortrait';
import { UnicornMark } from './UnicornMark';
import { compressPortraitFile } from '../utils/imageCompressor';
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
  getCustomActivityPalette,
  isCustomActivityId,
  normalizeActivities,
  rankAndScoreAllMembers,
} from '../utils/unicornScoring';
import {
  DEFAULT_BACK_TRAITS,
  MembersSyncStatus,
  createBlankMember,
} from '../data/members';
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
  onUpsertMember: (
    member: MemberProfile,
    nextList: MemberProfile[]
  ) => Promise<CloudWriteResult>;
  onBatchUpdateMembers: (nextList: MemberProfile[]) => Promise<CloudWriteResult>;
  onDeleteMember: (
    memberId: string,
    nextList: MemberProfile[]
  ) => Promise<CloudWriteResult>;
  onResetDefaults: () => Promise<CloudWriteResult>;
  onSyncAllToCloud: () => Promise<CloudWriteResult>;
  onPreviewMember: (member: MemberProfile) => void;
  onBackHome: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  members,
  syncStatus,
  onUpsertMember,
  onBatchUpdateMembers,
  onDeleteMember,
  onResetDefaults,
  onSyncAllToCloud,
  onPreviewMember,
  onBackHome,
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [authUser, setAuthUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  const [selectedId, setSelectedId] = useState<string>(members[0]?.id || '');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<MemberProfile | null>(members[0] || null);
  const [isDirty, setIsDirty] = useState(false);
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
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
  const activityFileInputRefs = useRef<
    Partial<Record<string, HTMLInputElement | null>>
  >({});

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return unsubscribe;
  }, []);

  // Keep selection valid & sync real-time updates from concurrent Admins via Firestore onSnapshot
  useEffect(() => {
    if (members.length === 0) return;
    const match = members.find((m) => m.id === selectedId);
    if (!match) {
      setSelectedId(members[0].id);
      setDraft(JSON.parse(JSON.stringify(members[0])) as MemberProfile);
      setIsDirty(false);
      setHasRemoteUpdate(false);
      setPointInputDrafts({});
      return;
    }

    if (draft && JSON.stringify(match) !== JSON.stringify(draft)) {
      if (!isDirty) {
        setDraft(JSON.parse(JSON.stringify(match)) as MemberProfile);
        setPointInputDrafts({});
        setHasRemoteUpdate(false);
      } else {
        setHasRemoteUpdate(true);
      }
    } else if (hasRemoteUpdate) {
      setHasRemoteUpdate(false);
    }
  }, [members, selectedId, isDirty, draft, hasRemoteUpdate]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => a.rank - b.rank);
    if (!q) return sorted;
    return sorted.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        String(m.rank).includes(q)
    );
  }, [members, search]);

  const setFeedback = (msg: string, tone: 'ok' | 'warn' = 'ok') => {
    setStatusMsg(msg);
    setStatusTone(tone);
  };

  const applyDraftChange = (nextDraft: MemberProfile) => {
    setDraft(nextDraft);
    setIsDirty(true);
    setHasRemoteUpdate(false);
  };

  const selectMember = (m: MemberProfile) => {
    setSelectedId(m.id);
    setDraft(JSON.parse(JSON.stringify(m)) as MemberProfile);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setPointInputDrafts({});
    setStatusMsg('');
  };

  const handleReloadFromCloud = () => {
    const latest = members.find((m) => m.id === selectedId);
    if (!latest) return;
    setDraft(JSON.parse(JSON.stringify(latest)) as MemberProfile);
    setIsDirty(false);
    setHasRemoteUpdate(false);
    setPointInputDrafts({});
    setFeedback('Đã tải dữ liệu mới nhất từ Firestore.');
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().toUpperCase() === ADMIN_PIN) {
      setUnlocked(true);
      setPinError('');
    } else {
      setPinError('Mã PIN không chính xác. Vui lòng thử lại.');
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setFeedback('Đã kết nối tài khoản Google Admin để đồng bộ Firestore.');
    } catch {
      setFeedback(
        'Đăng nhập Google chưa hoàn tất. Vui lòng cho phép popup và thử lại.',
        'warn'
      );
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
      const res = await onResetDefaults();
      if (res.cloudSaved) {
        setFeedback(
          res.message || 'Đã khôi phục dữ liệu mẫu lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(
          res.message || 'Đã khôi phục dữ liệu mẫu ban đầu.',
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
      const res = await onSyncAllToCloud();
      if (res.cloudSaved) {
        setFeedback(
          res.message || 'Đã đẩy toàn bộ danh sách thành viên lên Firestore.',
          res.message ? 'warn' : 'ok'
        );
      } else {
        setFeedback(res.message || 'Chưa thể đồng bộ lên Firestore.', 'warn');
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

  if (!unlocked) {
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
            Nhập mã PIN quản trị viên để chỉnh sửa hồ sơ và tải ảnh chân dung.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3.5">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Nhập mã PIN (UNICORN2026)"
              autoFocus
              className="h-12 w-full rounded-xl border border-white/15 bg-white/8 px-4 text-[14px] font-bold tracking-widest text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-white/40 focus:border-[#FCA5A5] focus:outline-none"
            />

            {pinError && (
              <p className="text-[12.5px] font-semibold text-[#F87171]">{pinError}</p>
            )}

            <button
              type="submit"
              className="h-12 w-full rounded-xl bg-[#FCA5A5] text-[14px] font-extrabold text-[#141414] transition-colors hover:bg-[#FECACA] cursor-pointer"
            >
              Mở khóa trang quản trị
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 min-h-[100dvh] w-full bg-[#141414]/88 backdrop-blur-md">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/12 bg-[#141414]/90 backdrop-blur-xl">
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
              ADMIN · {members.length}/{MAX_MEMBERS} THÀNH VIÊN
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoScoreAndRank}
              disabled={cloudBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#FDE68A] px-3.5 text-[12.5px] font-extrabold text-[#141414] hover:bg-[#FEF08A] disabled:opacity-45 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Tính điểm &amp; Xếp hạng tự động</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              disabled={cloudBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Khôi phục mẫu</span>
            </button>

            <button
              type="button"
              onClick={handleAddMember}
              disabled={members.length >= MAX_MEMBERS || cloudBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3.5 text-[13px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm thành viên</span>
            </button>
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
                  {syncStatus === 'cloud-empty' && ' · Firestore hiện đang trống'}
                </span>
              ) : (
                <span className="text-white/70">
                  Đăng nhập bằng tài khoản Google trong danh sách Admin để nhập liệu song song &amp; đồng bộ real-time qua Firestore.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {authUser && syncStatus === 'cloud-empty' && (
                <button
                  type="button"
                  onClick={handleSyncSeedToCloud}
                  disabled={cloudBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#67E8F9] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#A5F3FC] disabled:opacity-45 cursor-pointer"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Đẩy dữ liệu lên Firestore</span>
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
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-[320px_1fr]">
        {/* Left: Roster List */}
        <aside className="flex flex-col rounded-2xl border border-white/12 bg-black/45 p-4 lg:max-h-[calc(100dvh-130px)]">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc theo tên hoặc #hạng..."
              className="h-10 w-full rounded-lg border border-white/12 bg-white/6 pl-9 pr-3 text-[13px] text-white placeholder:text-white/45 focus:border-[#FCA5A5] focus:outline-none"
            />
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
                      #{m.rank}/50 · {m.daysTogether} ngày
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Member Editor */}
        {draft ? (
          <section className="rounded-2xl border border-white/12 bg-black/45 p-5 sm:p-6 space-y-6">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display-wrapped text-[22px] font-extrabold text-white">
                  {draft.name}
                </h2>
                <p className="text-[12.5px] text-white/65">
                  ID: {draft.id} · Hạng #{draft.rank}/50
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
              <div className="grid grid-cols-3 gap-2">
                <FieldInput
                  label="Hạng (1–50)"
                  type="number"
                  value={String(draft.rank)}
                  onChange={(v) =>
                    applyDraftChange({
                      ...draft,
                      rank: Math.min(50, Math.max(1, Number(v) || 1)),
                    })
                  }
                />
                <FieldInput
                  label="Ngày đồng hành"
                  type="number"
                  value={String(draft.daysTogether)}
                  onChange={(v) =>
                    applyDraftChange({
                      ...draft,
                      daysTogether: Math.max(1, Number(v) || 1),
                    })
                  }
                />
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

                  {/* Auto-synced Slide 4 Preview */}
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-extrabold text-white/85">
                        Xem trước Slide 4 ({draft.projects.length} cột mốc hiển thị tự động)
                      </span>
                      <span className="text-[11px] text-white/50">
                        Tự lấp đầy tối thiểu 3 cột mốc tích cực
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {draft.projects.slice(0, 5).map((proj, i) => (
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
