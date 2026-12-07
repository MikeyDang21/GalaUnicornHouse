import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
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
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { ADMIN_PIN, MAX_MEMBERS, MemberProfile } from '../types';
import { MemberPortrait } from './MemberPortrait';
import { UnicornMark } from './UnicornMark';
import { compressPortraitFile } from '../utils/imageCompressor';
import {
  DEFAULT_BACK_TRAITS,
  MembersSyncStatus,
  createBlankMember,
} from '../data/members';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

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
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const [copiedLink, setCopiedLink] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadingProjIdx, setUploadingProjIdx] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectFileInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return unsubscribe;
  }, []);

  // Keep selection valid if members list changes from Firestore snapshot
  useEffect(() => {
    if (members.length === 0) return;
    const match = members.find((m) => m.id === selectedId);
    if (!match) {
      setSelectedId(members[0].id);
      setDraft(JSON.parse(JSON.stringify(members[0])) as MemberProfile);
    }
  }, [members, selectedId]);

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

  const selectMember = (m: MemberProfile) => {
    setSelectedId(m.id);
    setDraft(JSON.parse(JSON.stringify(m)) as MemberProfile);
    setStatusMsg('');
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
        setFeedback('Đã thêm thành viên mới và đồng bộ lên Firestore.');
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
        setFeedback('Đã lưu và đồng bộ thời gian thực lên Firestore.');
        return true;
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
        setFeedback('Đã khôi phục dữ liệu mẫu lên Firestore.');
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
        setFeedback('Đã đẩy toàn bộ danh sách thành viên lên Firestore.');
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

  const handleUploadProjectImage = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingProjIdx(idx);
    setStatusMsg('');
    try {
      const compressed = await compressPortraitFile(file, 200, 0.78);
      if (compressed.length > 140_000) {
        setFeedback('Ảnh dự án quá lớn, vui lòng chọn ảnh khác nhẹ hơn.', 'warn');
        return;
      }
      const updatedProjects = draft.projects.map((p, i) =>
        i === idx ? { ...p, imageUrl: compressed } : p
      );
      const updated = { ...draft, projects: updatedProjects };
      setDraft(updated);
      const next = members.map((m) => (m.id === updated.id ? updated : m));
      const res = await onUpsertMember(updated, next);
      if (res.cloudSaved) {
        setFeedback(`Đã lưu ảnh dự án #${idx + 1} và đồng bộ lên Firestore.`);
      } else if (res.localSaved) {
        setFeedback(
          res.message || `Đã cập nhật ảnh dự án #${idx + 1} (Slide 4).`,
          isFirebaseConfigured ? 'warn' : 'ok'
        );
      } else {
        setFeedback('Ảnh đã nén nhưng vượt giới hạn lưu trữ trình duyệt.', 'warn');
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh dự án.',
        'warn'
      );
    } finally {
      setUploadingProjIdx(null);
      const inputEl = projectFileInputRefs.current[idx];
      if (inputEl) inputEl.value = '';
    }
  };

  const handleRemoveProjectImage = (idx: number) => {
    if (!draft) return;
    const updatedProjects = draft.projects.map((p, i) => {
      if (i !== idx) return p;
      const { imageUrl: _removed, ...rest } = p;
      return rest;
    });
    setDraft({ ...draft, projects: updatedProjects });
  };

  const handleAddProject = () => {
    if (!draft || draft.projects.length >= 5) return;
    const palettes: [string, string][] = [
      ['#F87171', '#FBBF24'],
      ['#3B82F6', '#65A30D'],
      ['#A5B4FC', '#F87171'],
      ['#65A30D', '#E0F2FE'],
      ['#FBBF24', '#3B82F6'],
    ];
    const nextIdx = draft.projects.length;
    const newProject = {
      id: `p-${Date.now().toString(36)}-${nextIdx + 1}`,
      name: `Dự án #${nextIdx + 1}`,
      role: 'Thành viên cốt lõi',
      impact: 'Hoàn thành mục tiêu',
      palette: palettes[nextIdx % palettes.length],
    };
    setDraft({
      ...draft,
      projects: [...draft.projects, newProject],
    });
  };

  const handleRemoveProject = (idx: number) => {
    if (!draft || draft.projects.length <= 1) {
      setFeedback('Cần giữ lại ít nhất 1 dự án.', 'warn');
      return;
    }
    setDraft({
      ...draft,
      projects: draft.projects.filter((_, i) => i !== idx),
    });
  };

  const handleMoveProject = (idx: number, direction: -1 | 1) => {
    if (!draft) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= draft.projects.length) return;
    const copy = [...draft.projects];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setDraft({ ...draft, projects: copy });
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

          <div className="flex items-center gap-2.5">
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
            <div className="flex items-center gap-2 text-[12.5px]">
              <Cloud
                className={`h-4 w-4 shrink-0 ${
                  authUser ? 'text-[#D9F99D]' : 'text-white/55'
                }`}
              />
              {authUser ? (
                <span className="text-white/85">
                  Đồng bộ Firestore:{' '}
                  <strong className="text-[#D9F99D]">
                    {authUser.email || authUser.uid}
                  </strong>
                  {syncStatus === 'cloud-empty' && ' · Firestore hiện đang trống'}
                </span>
              ) : (
                <span className="text-white/70">
                  Đăng nhập tài khoản Google quản trị để lưu &amp; đồng bộ danh sách thành viên qua Firestore trên mọi thiết bị.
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
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                    <MemberPortrait member={m} className="h-full w-full" roundedClass="rounded-lg" />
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
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[12px] ring-1 ring-white/20">
                <MemberPortrait member={draft} className="h-full w-full" roundedClass="rounded-[12px]" />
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
                      onClick={() => setDraft({ ...draft, portraitUrl: '' })}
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
                onChange={(v) => setDraft({ ...draft, name: v })}
              />
              <FieldInput
                label="MSSV / Mã định danh (tránh trùng tên)"
                value={draft.mssv || ''}
                onChange={(v) => setDraft({ ...draft, mssv: v })}
              />
              <FieldInput
                label="Chức danh (Role)"
                value={draft.role}
                onChange={(v) => setDraft({ ...draft, role: v })}
              />
              <FieldInput
                label="Bộ phận (Department)"
                value={draft.department}
                onChange={(v) => setDraft({ ...draft, department: v })}
              />
              <div className="grid grid-cols-3 gap-2">
                <FieldInput
                  label="Hạng (1–50)"
                  type="number"
                  value={String(draft.rank)}
                  onChange={(v) =>
                    setDraft({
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
                    setDraft({
                      ...draft,
                      daysTogether: Math.max(1, Number(v) || 1),
                    })
                  }
                />
                <FieldInput
                  label="Top %"
                  value={draft.topPercent}
                  onChange={(v) => setDraft({ ...draft, topPercent: v })}
                />
              </div>
              <FieldInput
                label="Tiêu đề mở đầu (Slide 1)"
                value={draft.introHeadline}
                onChange={(v) => setDraft({ ...draft, introHeadline: v })}
              />
              <FieldInput
                label="Điểm tổng kết (Slide 5)"
                value={draft.rankScore}
                onChange={(v) => setDraft({ ...draft, rankScore: v })}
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
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, archetype: v },
                    })
                  }
                />
                <FieldInput
                  label="Mã thẻ (VD: UNI-03)"
                  value={draft.personality.code}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, code: v },
                    })
                  }
                />
                <FieldInput
                  label="Mô tả ngắn trên thẻ"
                  value={draft.personality.tagline}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      personality: { ...draft.personality, tagline: v },
                    })
                  }
                />
                <FieldInput
                  label="Câu nói dấu ấn 2026 (Mặt sau thẻ)"
                  value={draft.personality.quote}
                  onChange={(v) =>
                    setDraft({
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
                      setDraft({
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
                      setDraft({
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

            {/* Top 5 Projects */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-extrabold text-[#D9F99D]">
                    Top 5 dự án tham gia (Slide 4 &amp; Poster)
                  </h3>
                  <p className="text-[11.5px] text-white/55">
                    Thêm, sắp xếp thứ tự và tải ảnh riêng cho từng dự án trên Slide 4 ({draft.projects.length}/5).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddProject}
                  disabled={draft.projects.length >= 5 || cloudBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D9F99D] px-3 text-[12px] font-extrabold text-[#141414] hover:bg-[#ECFCCB] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Thêm dự án</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draft.projects.slice(0, 5).map((proj, idx) => {
                  const [c1, c2] = proj.palette;
                  const isUploadingThis = uploadingProjIdx === idx;
                  return (
                    <div
                      key={proj.id || idx}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-extrabold tabular-nums text-[13px] text-[#D9F99D]">
                            #{idx + 1}
                          </span>

                          {/* Project thumbnail preview */}
                          <div
                            className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
                            }}
                          >
                            {proj.imageUrl ? (
                              <img
                                src={proj.imageUrl}
                                alt={proj.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-[11px] font-extrabold text-white">
                                {proj.name.trim().slice(0, 2).toUpperCase() || 'PR'}
                              </span>
                            )}
                          </div>

                          <input
                            ref={(el) => {
                              projectFileInputRefs.current[idx] = el;
                            }}
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleUploadProjectImage(idx, e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => projectFileInputRefs.current[idx]?.click()}
                            disabled={isUploadingThis || cloudBusy}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[11.5px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer"
                          >
                            <ImagePlus className="h-3.5 w-3.5 text-[#D9F99D]" />
                            <span>
                              {isUploadingThis
                                ? 'Đang nén...'
                                : proj.imageUrl
                                  ? 'Đổi ảnh'
                                  : 'Thêm ảnh'}
                            </span>
                          </button>

                          {proj.imageUrl && (
                            <button
                              type="button"
                              onClick={() => handleRemoveProjectImage(idx)}
                              aria-label={`Xóa ảnh dự án #${idx + 1}`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 px-2 text-[11px] font-semibold text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                              <span>Xóa ảnh</span>
                            </button>
                          )}
                        </div>

                        {/* Reorder & Remove project */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveProject(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Di chuyển dự án #${idx + 1} lên`}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-white/75 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveProject(idx, 1)}
                            disabled={idx === draft.projects.length - 1}
                            aria-label={`Di chuyển dự án #${idx + 1} xuống`}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-white/75 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveProject(idx)}
                            disabled={draft.projects.length <= 1}
                            aria-label={`Xóa dự án #${idx + 1}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#F87171]/30 text-[#F87171] hover:bg-[#F87171]/15 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                        <input
                          type="text"
                          value={proj.name}
                          onChange={(e) => {
                            const updatedProjects = [...draft.projects];
                            updatedProjects[idx] = { ...proj, name: e.target.value };
                            setDraft({ ...draft, projects: updatedProjects });
                          }}
                          placeholder="Tên dự án"
                          className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] font-semibold text-white focus:border-[#D9F99D] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={proj.role}
                          onChange={(e) => {
                            const updatedProjects = [...draft.projects];
                            updatedProjects[idx] = { ...proj, role: e.target.value };
                            setDraft({ ...draft, projects: updatedProjects });
                          }}
                          placeholder="Vai trò"
                          className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] text-white/85 focus:border-[#D9F99D] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={proj.impact}
                          onChange={(e) => {
                            const updatedProjects = [...draft.projects];
                            updatedProjects[idx] = { ...proj, impact: e.target.value };
                            setDraft({ ...draft, projects: updatedProjects });
                          }}
                          placeholder="Kết quả"
                          className="h-9 rounded-lg border border-white/12 bg-black/40 px-3 text-[13px] text-white/85 focus:border-[#D9F99D] focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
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
